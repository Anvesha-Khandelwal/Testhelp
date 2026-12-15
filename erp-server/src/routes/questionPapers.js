const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const multer = require('multer');
const XLSX = require('xlsx');
const db = require('../db');
const { requireAuth, requirePerm } = require('../middleware');
const { audit, wrap, canAccessClass, accessibleClassIds } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // 15 MB per question paper
});

// ---- Text normalization & similarity helpers ----
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'of', 'in', 'to', 'for',
  'on', 'at', 'by', 'with', 'from', 'and', 'or', 'as', 'that', 'this', 'it', 'its', 'what',
  'which', 'who', 'whom', 'whose', 'when', 'where', 'why', 'how', 'do', 'does', 'did', 'into'
]);

function stripQuestionPrefix(line) {
  return String(line || '')
    .trim()
    .replace(/^(?:q(?:uestion)?\.?\s*\d+|\d+[.)\]]|\([a-z0-9]+\)|[a-z][.)\]])\s*/i, '')
    .trim();
}

function normalizeText(text) {
  return stripQuestionPrefix(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s+\-*/=^]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(normText) {
  const words = normText.split(/\s+/).filter(Boolean);
  const filtered = words.filter(w => w.length > 1 && !STOP_WORDS.has(w));
  return new Set(filtered.length >= 2 ? filtered : words);
}

function trigrams(s) {
  const clean = s.replace(/\s+/g, ' ');
  const set = new Set();
  if (clean.length < 3) {
    if (clean) set.add(clean);
    return set;
  }
  for (let i = 0; i <= clean.length - 3; i++) {
    set.add(clean.slice(i, i + 3));
  }
  return set;
}

function jaccardSet(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function computeSimilarity(normA, tokensA, normB, tokensB) {
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  const minLen = Math.min(normA.length, normB.length);
  if (minLen >= 12 && (normA.includes(normB) || normB.includes(normA))) {
    return Math.max(0.85, minLen / Math.max(normA.length, normB.length));
  }
  const tokJac = jaccardSet(tokensA, tokensB);
  let tokOverlap = 0;
  const minTok = Math.min(tokensA.size, tokensB.size);
  if (minTok > 0) {
    let inter = 0;
    for (const t of tokensA) if (tokensB.has(t)) inter++;
    tokOverlap = inter / minTok;
  }
  const triJac = jaccardSet(trigrams(normA), trigrams(normB));
  // Weighted blend favoring token identity while catching minor phrasing/spelling edits
  return Math.min(0.99, Math.max(tokJac * 0.65 + triJac * 0.35, tokOverlap * 0.55 + tokJac * 0.45));
}

function parseQuestionsFromText(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const questions = [];
  const qStartRe = /^(?:q(?:uestion)?\.?\s*(\d+[a-z]?)|(\d+)[.)\]]\s+)(.*)$/i;
  let current = null;

  const flush = () => {
    if (current && current.question_text.trim().length >= 5) {
      questions.push({
        question_no: current.question_no,
        question_text: current.question_text.trim()
      });
    }
    current = null;
  };

  const hasNumberedPattern = lines.some(l => qStartRe.test(l.trim()));

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (!hasNumberedPattern) flush();
      continue;
    }
    const m = line.match(qStartRe);
    if (m) {
      flush();
      const qNo = 'Q' + (m[1] || m[2]);
      const rest = (m[3] || '').trim();
      current = { question_no: qNo, question_text: rest };
    } else if (hasNumberedPattern && current) {
      // Skip common header/section separator lines if very short all-caps
      if (/^(section|part)\s+[a-z0-9]+$/i.test(line)) {
        flush();
        continue;
      }
      current.question_text += (current.question_text ? ' ' : '') + line;
    } else {
      flush();
      if (line.length >= 6 && !/^(page\s+\d+|total\s+marks|time\s*:|max\.?\s*marks)/i.test(line)) {
        questions.push({
          question_no: `Q${questions.length + 1}`,
          question_text: stripQuestionPrefix(line) || line
        });
      }
    }
  }
  flush();
  return questions.slice(0, 200);
}

function extractPdfText(buffer) {
  const raw = buffer.toString('latin1');
  const chunks = [];

  const collectTextOperators = str => {
    // Extract literal strings (...) before Tj / ' / " or inside [...] TJ
    const btBlocks = str.match(/BT[\s\S]*?ET/g) || [str];
    for (const blk of btBlocks) {
      const litMatches = blk.match(/\((?:\\.|[^\\()])*\)/g) || [];
      let line = '';
      for (const m of litMatches) {
        const inner = m.slice(1, -1)
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\n')
          .replace(/\\t/g, ' ')
          .replace(/\\\(/g, '(')
          .replace(/\\\)/g, ')')
          .replace(/\\\\/g, '\\')
          .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
        // Keep printable ASCII/Latin text
        const cleaned = inner.replace(/[^\x20-\x7E\n]/g, '');
        if (cleaned) line += cleaned;
      }
      if (line.trim()) chunks.push(line.trim());
    }
  };

  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRe.exec(raw)) !== null) {
    const streamBytes = Buffer.from(match[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(streamBytes).toString('latin1');
      collectTextOperators(inflated);
    } catch {
      collectTextOperators(match[1]);
    }
  }
  if (!chunks.length) collectTextOperators(raw);
  const text = chunks.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const alphaCount = (text.match(/[a-zA-Z0-9]/g) || []).length;
  return alphaCount >= 20 ? text : '';
}

function extractTextFromBuffer(buffer, originalName = '', mimeType = '') {
  const ext = path.extname(originalName).toLowerCase();
  if (['.txt', '.md', '.csv'].includes(ext) || mimeType.startsWith('text/')) {
    return buffer.toString('utf8').trim();
  }
  if (['.xlsx', '.xls'].includes(ext)) {
    const wb = XLSX.read(buffer, { type: 'buffer' });
    const lines = [];
    for (const sheetName of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
      for (const r of rows) {
        const line = r.map(c => String(c || '').trim()).filter(Boolean).join(' ');
        if (line) lines.push(line);
      }
    }
    return lines.join('\n');
  }
  if (['.docx', '.doc', '.rtf', '.odt'].includes(ext)) {
    const tmp = path.join(os.tmpdir(), `qp-extract-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    fs.writeFileSync(tmp, buffer);
    try {
      if (fs.existsSync('/usr/bin/textutil')) {
        return execFileSync('/usr/bin/textutil', ['-convert', 'txt', '-stdout', tmp], { timeout: 10000, maxBuffer: 5 * 1024 * 1024 }).toString('utf8').trim();
      }
      if (ext === '.docx' && fs.existsSync('/usr/bin/unzip')) {
        const xml = execFileSync('/usr/bin/unzip', ['-p', tmp, 'word/document.xml'], { timeout: 10000, maxBuffer: 5 * 1024 * 1024 }).toString('utf8');
        return xml
          .replace(/<\/w:p>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
          .replace(/[ \t]+/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      }
    } catch {
      return '';
    } finally {
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
    }
  }
  if (ext === '.pdf' || mimeType === 'application/pdf') {
    return extractPdfText(buffer);
  }
  return '';
}

async function findRepeatsForQuestions(questions, { subject = '', exclude_test_id = null, exclude_paper_id = null, user }) {
  const allowed = await accessibleClassIds(user);
  const params = [];
  const where = ['1=1'];
  if (user.role !== 'admin') {
    if (allowed.length) {
      where.push(`(q.class_id IS NULL OR q.class_id IN (${allowed.map(() => '?').join(',')}) OR q.created_by = ?)`);
      params.push(...allowed, user.id);
    } else {
      where.push('q.created_by = ?');
      params.push(user.id);
    }
  }
  if (exclude_test_id) {
    where.push('(q.test_id IS NULL OR q.test_id != ?)');
    params.push(Number(exclude_test_id));
  }
  if (exclude_paper_id) {
    where.push('(q.paper_id IS NULL OR q.paper_id != ?)');
    params.push(Number(exclude_paper_id));
  }

  const existing = await db.all(`
    SELECT q.id, q.paper_id, q.test_id, q.subject, q.class_id, q.question_no, q.question_text,
      q.normalized_text, q.topic, q.marks, q.difficulty, q.asked_date,
      t.name AS test_name, t.test_code, t.test_date,
      p.title AS paper_title, p.paper_date,
      c.name AS class_name, c.section
    FROM test_questions q
    LEFT JOIN tests t ON t.id = q.test_id
    LEFT JOIN question_papers p ON p.id = q.paper_id
    LEFT JOIN classes c ON c.id = q.class_id
    WHERE ${where.join(' AND ')}
    ORDER BY q.asked_date DESC, q.id DESC
  `, ...params);

  const preppedExisting = existing.map(row => ({
    ...row,
    _norm: row.normalized_text || normalizeText(row.question_text),
    _tokens: tokenize(row.normalized_text || normalizeText(row.question_text)),
    _sameSubject: subject ? row.subject.trim().toLowerCase() === subject.trim().toLowerCase() : true
  }));

  const results = questions.map((item, idx) => {
    const qText = typeof item === 'string' ? item : String(item.question_text || '');
    const qNo = (typeof item === 'object' && item.question_no) ? item.question_no : `Q${idx + 1}`;
    const norm = normalizeText(qText);
    const toks = tokenize(norm);
    const matches = [];

    if (norm.length >= 4) {
      for (const ex of preppedExisting) {
        let sim = computeSimilarity(norm, toks, ex._norm, ex._tokens);
        // Slightly prioritize same-subject matches, but still catch cross-subject if very high
        const threshold = ex._sameSubject ? 0.45 : 0.72;
        if (sim >= threshold) {
          matches.push({
            question_id: ex.id,
            question_no: ex.question_no,
            question_text: ex.question_text,
            subject: ex.subject,
            same_subject: ex._sameSubject,
            asked_date: ex.test_date || ex.paper_date || ex.asked_date,
            test_id: ex.test_id,
            test_name: ex.test_name,
            test_code: ex.test_code,
            paper_id: ex.paper_id,
            paper_title: ex.paper_title,
            class_name: ex.class_name ? `${ex.class_name}${ex.section ? ` (${ex.section})` : ''}` : null,
            similarity: Math.round(sim * 100),
          });
        }
      }
    }

    matches.sort((a, b) => b.similarity - a.similarity || String(b.asked_date).localeCompare(String(a.asked_date)));
    const topMatches = matches.slice(0, 5);
    const maxSim = topMatches.length ? topMatches[0].similarity : 0;
    const status = maxSim >= 90 ? 'exact' : maxSim >= 45 ? 'similar' : 'new';

    return {
      question_no: qNo,
      question_text: qText.trim(),
      topic: typeof item === 'object' ? (item.topic || '') : '',
      marks: typeof item === 'object' && item.marks != null ? item.marks : null,
      difficulty: typeof item === 'object' ? (item.difficulty || 'medium') : 'medium',
      status,
      max_similarity: maxSim,
      matches: topMatches
    };
  });

  const summary = {
    total: results.length,
    exact_repeats: results.filter(r => r.status === 'exact').length,
    similar_repeats: results.filter(r => r.status === 'similar').length,
    fresh: results.filter(r => r.status === 'new').length
  };

  return { results, summary };
}

// ---- List question papers ----
router.get('/', wrap(async (req, res) => {
  const { q = '', subject = '', class_id = '', test_id = '' } = req.query;
  const allowed = await accessibleClassIds(req.user);
  const where = ['1=1'];
  const params = [];

  if (req.user.role !== 'admin') {
    if (allowed.length) {
      where.push(`(p.class_id IN (${allowed.map(() => '?').join(',')}) OR p.uploaded_by = ? OR EXISTS (SELECT 1 FROM test_classes tc WHERE tc.test_id = p.test_id AND tc.class_id IN (${allowed.map(() => '?').join(',')})))`);
      params.push(...allowed, req.user.id, ...allowed);
    } else {
      where.push('p.uploaded_by = ?');
      params.push(req.user.id);
    }
  }
  if (subject) { where.push('LOWER(p.subject) = LOWER(?)'); params.push(subject.trim()); }
  if (class_id) { where.push('p.class_id = ?'); params.push(Number(class_id)); }
  if (test_id) { where.push('p.test_id = ?'); params.push(Number(test_id)); }
  if (q) {
    const like = `%${q}%`;
    where.push('(LOWER(p.title) LIKE LOWER(?) OR LOWER(p.subject) LIKE LOWER(?) OR LOWER(p.file_name) LIKE LOWER(?) OR LOWER(p.extracted_text) LIKE LOWER(?))');
    params.push(like, like, like, like);
  }

  const rows = await db.all(`
    SELECT p.id, p.test_id, p.title, p.subject, p.class_id, p.paper_date, p.file_name, p.mime_type,
      p.file_size, CASE WHEN p.file_data IS NOT NULL THEN 1 ELSE 0 END AS has_file,
      p.notes, p.uploaded_by, p.created_at,
      t.name AS test_name, t.test_code, t.test_date,
      c.name AS class_name, c.section,
      u.full_name AS uploader_name,
      (SELECT COUNT(*) FROM test_questions tq WHERE tq.paper_id = p.id) AS question_count
    FROM question_papers p
    LEFT JOIN tests t ON t.id = p.test_id
    LEFT JOIN classes c ON c.id = p.class_id
    LEFT JOIN users u ON u.id = p.uploaded_by
    WHERE ${where.join(' AND ')}
    ORDER BY p.paper_date DESC, p.id DESC
    LIMIT 200
  `, ...params);

  res.json({ papers: rows });
}));

// ---- Browse previous questions (to keep in mind what already came in last test) ----
router.get('/questions', wrap(async (req, res) => {
  const { subject = '', class_id = '', q = '', exclude_test_id = '', limit = '150' } = req.query;
  const allowed = await accessibleClassIds(req.user);
  const where = ['1=1'];
  const params = [];

  if (req.user.role !== 'admin') {
    if (allowed.length) {
      where.push(`(tq.class_id IS NULL OR tq.class_id IN (${allowed.map(() => '?').join(',')}) OR tq.created_by = ?)`);
      params.push(...allowed, req.user.id);
    } else {
      where.push('tq.created_by = ?');
      params.push(req.user.id);
    }
  }
  if (subject) { where.push('LOWER(tq.subject) LIKE LOWER(?)'); params.push(`%${subject.trim()}%`); }
  if (class_id) { where.push('tq.class_id = ?'); params.push(Number(class_id)); }
  if (exclude_test_id) { where.push('(tq.test_id IS NULL OR tq.test_id != ?)'); params.push(Number(exclude_test_id)); }
  if (q) {
    const like = `%${q}%`;
    where.push('(tq.question_text LIKE ? OR tq.topic LIKE ? OR t.name LIKE ? OR p.title LIKE ?)');
    params.push(like, like, like, like);
  }

  const lim = Math.min(Math.max(Number(limit) || 150, 1), 300);
  const questions = await db.all(`
    SELECT tq.id, tq.paper_id, tq.test_id, tq.subject, tq.class_id, tq.question_no,
      tq.question_text, tq.topic, tq.marks, tq.difficulty, tq.asked_date,
      t.name AS test_name, t.test_code, t.test_date,
      p.title AS paper_title, p.paper_date,
      c.name AS class_name, c.section
    FROM test_questions tq
    LEFT JOIN tests t ON t.id = tq.test_id
    LEFT JOIN question_papers p ON p.id = tq.paper_id
    LEFT JOIN classes c ON c.id = tq.class_id
    WHERE ${where.join(' AND ')}
    ORDER BY COALESCE(t.test_date, p.paper_date, tq.asked_date) DESC, tq.id DESC
    LIMIT ?
  `, ...params, lim);

  // Also summarize most recent papers/tests for quick "Last Test" context
  const recentTests = await db.all(`
    SELECT COALESCE(t.id, p.id) AS ref_id,
      CASE WHEN t.id IS NOT NULL THEN 'test' ELSE 'paper' END AS kind,
      COALESCE(t.name, p.title) AS title,
      t.test_code,
      COALESCE(t.subject, p.subject) AS subject,
      COALESCE(t.test_date, p.paper_date) AS date,
      COUNT(tq.id) AS question_count
    FROM test_questions tq
    LEFT JOIN tests t ON t.id = tq.test_id
    LEFT JOIN question_papers p ON p.id = tq.paper_id
    WHERE ${where.join(' AND ')}
    GROUP BY t.id, t.name, t.test_code, t.subject, t.test_date, p.id, p.title, p.subject, p.paper_date
    ORDER BY date DESC
    LIMIT 6
  `, ...params);

  res.json({ questions, recent_sources: recentTests });
}));

// ---- Parse uploaded file / raw text and check for repeats against previous tests ----
router.post('/parse-and-check', upload.single('file'), wrap(async (req, res) => {
  const b = req.body || {};
  let extractedText = String(b.raw_text || '').trim();
  let fileParsed = false;

  if (req.file) {
    const textFromFile = extractTextFromBuffer(req.file.buffer, req.file.originalname, req.file.mimetype);
    if (textFromFile) {
      extractedText = textFromFile;
      fileParsed = true;
    }
  }

  let questions = [];
  if (b.questions) {
    try {
      const parsed = typeof b.questions === 'string' ? JSON.parse(b.questions) : b.questions;
      if (Array.isArray(parsed)) questions = parsed;
    } catch {}
  }
  if (!questions.length && extractedText) {
    questions = parseQuestionsFromText(extractedText);
  }

  const check = await findRepeatsForQuestions(questions, {
    subject: b.subject || '',
    exclude_test_id: b.exclude_test_id || null,
    exclude_paper_id: b.exclude_paper_id || null,
    user: req.user
  });

  res.json({
    extracted_text: extractedText,
    file_parsed: fileParsed,
    file_name: req.file?.originalname || null,
    ...check
  });
}));

// ---- Upload / create a question paper (with optional file + parsed questions) ----
router.post('/', requirePerm('can_create_tests'), upload.single('file'), wrap(async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || req.file?.originalname?.replace(/\.[^.]+$/, '') || '').trim();
  const subject = String(b.subject || '').trim();
  if (!title || !subject) return res.status(400).json({ error: 'Title and subject are required' });

  const testId = b.test_id ? Number(b.test_id) : null;
  let classId = b.class_id ? Number(b.class_id) : null;
  if (classId && !(await canAccessClass(req.user, classId))) {
    return res.status(403).json({ error: 'No access to selected class' });
  }
  if (testId) {
    const t = await db.get('SELECT * FROM tests WHERE id = ?', testId);
    if (!t) return res.status(404).json({ error: 'Linked test not found' });
    const tc = await db.all('SELECT class_id FROM test_classes WHERE test_id = ?', testId);
    let hasAccess = false;
    for (const r of tc) {
      if (await canAccessClass(req.user, r.class_id)) { hasAccess = true; break; }
    }
    if (!hasAccess) {
      return res.status(403).json({ error: 'No access to linked test' });
    }
    if (!classId && tc.length === 1) classId = tc[0].class_id;
  }

  let extractedText = String(b.extracted_text || '').trim();
  if (req.file && !extractedText) {
    extractedText = extractTextFromBuffer(req.file.buffer, req.file.originalname, req.file.mimetype);
  }

  let questions = [];
  if (b.questions) {
    try {
      const parsed = typeof b.questions === 'string' ? JSON.parse(b.questions) : b.questions;
      if (Array.isArray(parsed)) questions = parsed;
    } catch {}
  }
  if (!questions.length && extractedText) {
    questions = parseQuestionsFromText(extractedText);
  }

  const paperDate = b.paper_date || new Date().toISOString().slice(0, 10);
  const repeatCheck = await findRepeatsForQuestions(questions, {
    subject,
    exclude_test_id: testId,
    user: req.user
  });

  const paperId = await db.tx(async (tx) => {
    const info = await tx.run(`
      INSERT INTO question_papers (test_id, title, subject, class_id, paper_date, file_name, mime_type, file_size, file_data, extracted_text, notes, uploaded_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    `,
      testId,
      title,
      subject,
      classId,
      paperDate,
      req.file?.originalname || '',
      req.file?.mimetype || '',
      req.file?.size || 0,
      req.file ? req.file.buffer : null,
      extractedText,
      b.notes || '',
      req.user.id
    );
    const pid = info.lastInsertRowid;
    const insQSql = `
      INSERT INTO test_questions (paper_id, test_id, subject, class_id, question_no, question_text, normalized_text, topic, marks, difficulty, asked_date, created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    `;
    for (let idx = 0; idx < questions.length; idx++) {
      const q = questions[idx];
      const qText = typeof q === 'string' ? q.trim() : String(q.question_text || '').trim();
      if (!qText) continue;
      const qNo = (typeof q === 'object' && q.question_no) ? String(q.question_no).trim() : `Q${idx + 1}`;
      const diff = (typeof q === 'object' && ['easy', 'medium', 'hard'].includes(q.difficulty)) ? q.difficulty : 'medium';
      const marks = (typeof q === 'object' && q.marks !== '' && q.marks != null && !isNaN(Number(q.marks))) ? Number(q.marks) : null;
      const topic = (typeof q === 'object' && q.topic) ? String(q.topic).trim() : '';
      await tx.run(insQSql, pid, testId, subject, classId, qNo, qText, normalizeText(qText), topic, marks, diff, paperDate, req.user.id);
    }
    return pid;
  });

  audit(req.user.id, 'question_paper.create', 'question_paper', paperId, {
    title, subject, test_id: testId, questions: questions.length, has_file: !!req.file
  });

  res.json({
    id: paperId,
    repeat_check: repeatCheck
  });
}));

// ---- Get single question paper + questions + repeat check ----
router.get('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const paper = await db.get(`
    SELECT p.id, p.test_id, p.title, p.subject, p.class_id, p.paper_date, p.file_name, p.mime_type,
      p.file_size, CASE WHEN p.file_data IS NOT NULL THEN 1 ELSE 0 END AS has_file,
      p.extracted_text, p.notes, p.uploaded_by, p.created_at,
      t.name AS test_name, t.test_code, t.test_date,
      c.name AS class_name, c.section,
      u.full_name AS uploader_name
    FROM question_papers p
    LEFT JOIN tests t ON t.id = p.test_id
    LEFT JOIN classes c ON c.id = p.class_id
    LEFT JOIN users u ON u.id = p.uploaded_by
    WHERE p.id = ?
  `, id);
  if (!paper) return res.status(404).json({ error: 'Question paper not found' });
  if (req.user.role !== 'admin' && paper.class_id && !(await canAccessClass(req.user, paper.class_id)) && paper.uploaded_by !== req.user.id) {
    return res.status(403).json({ error: 'No access to this question paper' });
  }
  const questions = await db.all('SELECT * FROM test_questions WHERE paper_id = ? ORDER BY id', id);
  const repeatCheck = await findRepeatsForQuestions(questions, {
    subject: paper.subject,
    exclude_test_id: paper.test_id,
    exclude_paper_id: paper.id,
    user: req.user
  });
  res.json({ paper, questions, repeat_check: repeatCheck });
}));

// ---- Stream / download uploaded question paper file ----
router.get('/:id/file', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const paper = await db.get('SELECT id, class_id, uploaded_by, file_name, mime_type, file_data FROM question_papers WHERE id = ?', id);
  if (!paper || !paper.file_data) return res.status(404).json({ error: 'File not found' });
  if (req.user.role !== 'admin' && paper.class_id && !(await canAccessClass(req.user, paper.class_id)) && paper.uploaded_by !== req.user.id) {
    return res.status(403).json({ error: 'No access to this file' });
  }
  const download = req.query.download === '1';
  const safeName = (paper.file_name || `question-paper-${id}`).replace(/["\r\n]/g, '');
  res.setHeader('Content-Type', paper.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${safeName}"`);
  res.send(paper.file_data);
}));

// ---- Save/update questions for an existing paper ----
router.post('/:id/questions', requirePerm('can_create_tests'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const paper = await db.get('SELECT * FROM question_papers WHERE id = ?', id);
  if (!paper) return res.status(404).json({ error: 'Question paper not found' });
  if (req.user.role !== 'admin' && paper.class_id && !(await canAccessClass(req.user, paper.class_id)) && paper.uploaded_by !== req.user.id) {
    return res.status(403).json({ error: 'No access to this question paper' });
  }
  const questions = Array.isArray(req.body?.questions) ? req.body.questions : parseQuestionsFromText(req.body?.raw_text || '');
  await db.tx(async (tx) => {
    await tx.run('DELETE FROM test_questions WHERE paper_id = ?', id);
    if (req.body?.raw_text !== undefined) {
      await tx.run('UPDATE question_papers SET extracted_text = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        String(req.body.raw_text || ''), id);
    }
    const insQSql = `
      INSERT INTO test_questions (paper_id, test_id, subject, class_id, question_no, question_text, normalized_text, topic, marks, difficulty, asked_date, created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    `;
    for (let idx = 0; idx < questions.length; idx++) {
      const q = questions[idx];
      const qText = typeof q === 'string' ? q.trim() : String(q.question_text || '').trim();
      if (!qText) continue;
      const qNo = (typeof q === 'object' && q.question_no) ? String(q.question_no).trim() : `Q${idx + 1}`;
      const diff = (typeof q === 'object' && ['easy', 'medium', 'hard'].includes(q.difficulty)) ? q.difficulty : 'medium';
      const marks = (typeof q === 'object' && q.marks !== '' && q.marks != null && !isNaN(Number(q.marks))) ? Number(q.marks) : null;
      const topic = (typeof q === 'object' && q.topic) ? String(q.topic).trim() : '';
      await tx.run(insQSql, id, paper.test_id, paper.subject, paper.class_id, qNo, qText, normalizeText(qText), topic, marks, diff, paper.paper_date, req.user.id);
    }
  });
  audit(req.user.id, 'question_paper.update_questions', 'question_paper', id, { count: questions.length });
  res.json({ ok: true, count: questions.length });
}));

// ---- Delete a question paper ----
router.delete('/:id', requirePerm('can_create_tests'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const paper = await db.get('SELECT id, title, class_id, uploaded_by FROM question_papers WHERE id = ?', id);
  if (!paper) return res.status(404).json({ error: 'Question paper not found' });
  if (req.user.role !== 'admin' && paper.uploaded_by !== req.user.id) {
    return res.status(403).json({ error: 'Only admin or uploader can delete this question paper' });
  }
  await db.run('DELETE FROM question_papers WHERE id = ?', id);
  audit(req.user.id, 'question_paper.delete', 'question_paper', id, { title: paper.title });
  res.json({ ok: true });
}));

module.exports = router;
