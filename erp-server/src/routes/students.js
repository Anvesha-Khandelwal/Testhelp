const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware');
const { audit, wrap, canAccessClass, accessibleClassIds } = require('../helpers');

const router = express.Router();
router.use(requireAuth);
const upload = multer({ limits: { fileSize: 5 * 1024 * 1024 } });

// ---- List students (paginated, filtered) ----
router.get('/', wrap(async (req, res) => {
  const { q = '', class_id = '', section = '', status = '', sort = 'name',
          page = '1', per_page = '50' } = req.query;
  const allowedIds = accessibleClassIds(req.user);
  if (!allowedIds.length) return res.json({ students: [], total: 0, page: 1, pages: 1 });

  const params = [];
  let where = ['1=1'];
  if (req.user.role !== 'admin') where.push('c.id IN (' + allowedIds.map(() => '?').join(',') + ')') && params.push(...allowedIds);
  if (class_id) { where.push('c.id = ?'); params.push(Number(class_id)); }
  if (section) { where.push('c.section = ?'); params.push(section); }
  if (status) { where.push('s.status = ?'); params.push(status); }
  if (q) {
    const like = `%${q}%`;
    where.push('(s.name LIKE ? OR s.admission_no LIKE ? OR CAST(s.id AS TEXT) LIKE ? OR s.guardian_name LIKE ?)');
    params.push(like, like, like, like);
  }
  const orderBy = { name: 's.name COLLATE NOCASE', admission: 's.admission_no', id: 's.id', recent: 's.id DESC' }[sort] || 's.name COLLATE NOCASE';

  const base = `FROM students s
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id
    WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(DISTINCT s.id) c ${base}`).get(...params).c;
  const perPage = Math.min(Math.max(Number(per_page) || 50, 1), 200);
  const pages = Math.max(1, Math.ceil(total / perPage));
  const pageNum = Math.min(Math.max(Number(page) || 1, 1), pages);
  const rows = db.prepare(`
    SELECT DISTINCT s.id, s.admission_no, s.name, s.guardian_name, s.guardian_phone,
      s.admission_date, s.status, c.id AS class_id, c.name AS class_name, c.section
    ${base} ORDER BY ${orderBy} LIMIT ? OFFSET ?`).all(...params, perPage, (pageNum - 1) * perPage);
  res.json({ students: rows, total, page: pageNum, pages });
}));

// ---- Create student (admin) ----
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.admission_no) return res.status(400).json({ error: 'Name and admission number are required' });
  if (b.class_id && !canAccessClass(req.user, Number(b.class_id))) return res.status(403).json({ error: 'Invalid class' });
  const cls = b.class_id ? db.prepare("SELECT id FROM classes WHERE id = ? AND status='active'").get(Number(b.class_id)) : null;
  const id = db.transaction(() => {
    const info = db.prepare(`INSERT INTO students (admission_no, name, guardian_name, guardian_phone, admission_date, status, current_class_id)
      VALUES (?,?,?,?,?,?,?)`)
      .run(String(b.admission_no).trim(), String(b.name).trim(), b.guardian_name || '', b.guardian_phone || '',
        b.admission_date || new Date().toISOString().slice(0, 10), b.status === 'inactive' ? 'inactive' : 'active', cls ? cls.id : null);
    const sid = info.lastInsertRowid;
    if (cls) db.prepare('INSERT INTO class_enrollments (student_id, class_id) VALUES (?,?)').run(sid, cls.id);
    return sid;
  })();
  audit(req.user.id, 'student.create', 'student', id, { admission_no: b.admission_no, name: b.name });
  res.json({ id });
}));

// ---- Get one student (with class access check) ----
router.get('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const s = db.prepare(`
    SELECT s.*, c.id AS class_id, c.name AS class_name, c.section,
      (SELECT name FROM classes WHERE id = s.current_class_id) AS current_class
    FROM students s
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id
    WHERE s.id = ?`).get(id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  if (s.class_id && !canAccessClass(req.user, s.class_id)) return res.status(403).json({ error: 'You do not have access to this student' });
  res.json({ student: s });
}));

// ---- Update student (admin) ----
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const s = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  const b = req.body || {};
  db.prepare(`UPDATE students SET name = COALESCE(?, name), admission_no = COALESCE(?, admission_no),
    guardian_name = COALESCE(?, guardian_name), guardian_phone = COALESCE(?, guardian_phone),
    admission_date = COALESCE(?, admission_date), status = COALESCE(?, status),
    updated_at = datetime('now') WHERE id = ?`)
    .run(b.name ?? null, b.admission_no ?? null, b.guardian_name ?? null, b.guardian_phone ?? null,
      b.admission_date ?? null, b.status ?? null, id);
  if (b.class_id !== undefined) {
    const newCls = b.class_id ? Number(b.class_id) : null;
    const current = db.prepare('SELECT id, class_id FROM class_enrollments WHERE student_id = ? AND ended_at IS NULL').get(id);
    if (newCls === null) {
      if (current) {
        db.transaction(() => {
          db.prepare("UPDATE class_enrollments SET ended_at = datetime('now') WHERE id = ?").run(current.id);
          db.prepare('UPDATE students SET current_class_id = NULL WHERE id = ?').run(id);
        })();
      }
    } else if (!current || current.class_id !== newCls) {
      db.transaction(() => {
        if (current) db.prepare("UPDATE class_enrollments SET ended_at = datetime('now') WHERE id = ?").run(current.id);
        db.prepare('INSERT INTO class_enrollments (student_id, class_id) VALUES (?,?)').run(id, newCls);
        db.prepare('UPDATE students SET current_class_id = ? WHERE id = ?').run(newCls, id);
      })();
    }
  }
  audit(req.user.id, 'student.update', 'student', id, { fields: Object.keys(b) });
  res.json({ ok: true });
}));

// ---- Deactivate / activate (admin) ----
router.patch('/:id/status', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status === 'active' ? 'active' : 'inactive';
  db.prepare("UPDATE students SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
  audit(req.user.id, 'student.status', 'student', id, { status });
  res.json({ ok: true });
}));

// ---- Bulk import (admin) — CSV or XLSX ----
router.post('/import', requireRole('admin'), upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File required' });
  let rows;
  try {
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  } catch (e) {
    return res.status(400).json({ error: 'Could not parse file. Use .xlsx or .csv with a header row.' });
  }
  const clean = k => String(k || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const pick = (r, names) => {
    for (const [key, v] of Object.entries(r)) if (names.includes(clean(key)) && v !== '') return v;
    return '';
  };
  const errors = [];
  const valid = [];
  const seenAdm = new Set();
  rows.forEach((r, i) => {
    const line = i + 2; // +1 header, +1 for 1-based
    const admission_no = String(pick(r, ['admissionno', 'admissionnumber', 'rollno', 'rollnumber', 'admission', 'roll'])).trim();
    const name = String(pick(r, ['name', 'studentname', 'fullname'])).trim();
    const class_name = String(pick(r, ['class', 'classname'])).trim();
    const section = String(pick(r, ['section', 'batch', 'sectionbatch'])).trim();
    const guardian_name = String(pick(r, ['guardianname', 'parentname', 'guardian', 'parent'])).trim();
    const guardian_phone = String(pick(r, ['guardianphone', 'parentphone', 'guardiancontact', 'parentcontact', 'phone', 'contact'])).trim();
    const admission_date = String(pick(r, ['admissiondate', 'dateofadmission'])).trim();
    if (!admission_no) { errors.push(`Row ${line}: admission/roll number missing`); return; }
    if (!name) { errors.push(`Row ${line}: name missing`); return; }
    if (seenAdm.has(admission_no)) { errors.push(`Row ${line}: duplicate admission number "${admission_no}" within file`); return; }
    seenAdm.add(admission_no);
    if (db.prepare('SELECT 1 FROM students WHERE admission_no = ?').get(admission_no)) {
      errors.push(`Row ${line}: admission number "${admission_no}" already exists in database`); return;
    }
    if (class_name) {
      const cls = db.prepare('SELECT id FROM classes WHERE name = ? AND section = ?').get(class_name, section);
      if (!cls) { errors.push(`Row ${line}: class "${class_name}${section ? ' / ' + section : ''}" not found`); return; }
      valid.push({ admission_no, name, class_id: cls.id, guardian_name, guardian_phone,
        admission_date: /^\d{4}-\d{2}-\d{2}/.test(admission_date) ? admission_date.slice(0, 10) : new Date().toISOString().slice(0, 10) });
    } else {
      valid.push({ admission_no, name, class_id: null, guardian_name, guardian_phone,
        admission_date: /^\d{4}-\d{2}-\d{2}/.test(admission_date) ? admission_date.slice(0, 10) : new Date().toISOString().slice(0, 10) });
    }
  });
  if (errors.length) return res.status(422).json({ error: 'Validation failed. No rows were imported.', errors: errors.slice(0, 100), valid_count: valid.length, error_count: errors.length });

  const insert = db.transaction((list) => {
    for (const v of list) {
      const info = db.prepare(`INSERT INTO students (admission_no, name, guardian_name, guardian_phone, admission_date, status, current_class_id)
        VALUES (?,?,?,?,?,'active',?)`).run(v.admission_no, v.name, v.guardian_name, v.guardian_phone, v.admission_date, v.class_id);
      if (v.class_id) db.prepare('INSERT INTO class_enrollments (student_id, class_id) VALUES (?,?)').run(info.lastInsertRowid, v.class_id);
    }
  });
  insert(valid);
  audit(req.user.id, 'student.import', 'student', null, { imported: valid.length });
  res.json({ imported: valid.length });
}));

// ---- Student profile: test history, marks, attendance, stats ----
router.get('/:id/performance', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const s = db.prepare(`SELECT s.*, c.name AS class_name, c.section FROM students s
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id WHERE s.id = ?`).get(id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  if (s.current_class_id && !canAccessClass(req.user, s.current_class_id)) return res.status(403).json({ error: 'No access to this student' });

  const tests = db.prepare(`
    SELECT t.id, t.test_code, t.name AS test_name, t.subject, t.test_date, t.max_marks, t.pass_marks,
      a.status AS attendance, m.marks_obtained,
      CASE WHEN m.marks_obtained IS NULL THEN NULL
        ELSE ROUND(m.marks_obtained * 100.0 / t.max_marks, 2) END AS percentage
    FROM test_attendance a
    JOIN tests t ON t.id = a.test_id
    LEFT JOIN test_marks m ON m.test_id = a.test_id AND m.student_id = a.student_id
    WHERE a.student_id = ?
    ORDER BY t.test_date, t.id`).all(id);

  const scored = tests.filter(t => t.attendance !== 'absent' && t.marks_obtained !== null);
  const percentages = scored.map(t => t.percentage);
  const subjectWise = {};
  scored.forEach(t => {
    (subjectWise[t.subject] = subjectWise[t.subject] || []).push(t.percentage);
  });
  const subjects = Object.entries(subjectWise).map(([subject, list]) => ({
    subject, attempts: list.length, avg_percentage: Math.round(list.reduce((a, b) => a + b, 0) / list.length * 100) / 100
  })).sort((a, b) => a.subject.localeCompare(b.subject));

  const present = tests.filter(t => t.attendance !== 'absent').length;
  res.json({
    student: s,
    tests,
    stats: {
      total_tests: tests.length,
      tests_present: present,
      attendance_percentage: tests.length ? Math.round(present * 1000 / tests.length) / 10 : null,
      avg_percentage: percentages.length ? Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length * 100) / 100 : null,
      highest_percentage: percentages.length ? Math.max(...percentages) : null,
      lowest_percentage: percentages.length ? Math.min(...percentages) : null
    },
    subject_wise: subjects
  });
}));

module.exports = router;
