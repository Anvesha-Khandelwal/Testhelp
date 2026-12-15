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
  const allowedIds = await accessibleClassIds(req.user);
  if (!allowedIds.length) return res.json({ students: [], total: 0, page: 1, pages: 1 });

  const params = [];
  let where = ['1=1'];
  if (req.user.role !== 'admin') where.push('c.id IN (' + allowedIds.map(() => '?').join(',') + ')') && params.push(...allowedIds);
  if (class_id) { where.push('c.id = ?'); params.push(Number(class_id)); }
  if (section) { where.push('c.section = ?'); params.push(section); }
  if (status) { where.push('s.status = ?'); params.push(status); }
  if (q) {
    const like = `%${q}%`;
    where.push('(LOWER(s.name) LIKE LOWER(?) OR LOWER(s.admission_no) LIKE LOWER(?) OR CAST(s.id AS TEXT) LIKE ? OR LOWER(s.guardian_name) LIKE LOWER(?))');
    params.push(like, like, like, like);
  }
  const orderBy = { name: 'LOWER(s.name)', admission: 's.admission_no', id: 's.id', recent: 's.id DESC' }[sort] || 'LOWER(s.name)';

  const base = `FROM students s
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id
    WHERE ${where.join(' AND ')}`;
  const total = Number((await db.get(`SELECT COUNT(DISTINCT s.id) AS c ${base}`, ...params)).c);
  const perPage = Math.min(Math.max(Number(per_page) || 50, 1), 200);
  const pages = Math.max(1, Math.ceil(total / perPage));
  const pageNum = Math.min(Math.max(Number(page) || 1, 1), pages);
  const rows = await db.all(`
    SELECT DISTINCT s.id, s.admission_no, s.name, s.guardian_name, s.guardian_phone,
      s.admission_date, s.status, c.id AS class_id, c.name AS class_name, c.section
    ${base} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, ...params, perPage, (pageNum - 1) * perPage);
  res.json({ students: rows, total, page: pageNum, pages });
}));

// ---- Create student (admin) ----
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.admission_no) return res.status(400).json({ error: 'Name and admission number are required' });
  if (b.class_id && !await canAccessClass(req.user, Number(b.class_id))) return res.status(403).json({ error: 'Invalid class' });
  const cls = b.class_id ? await db.get("SELECT id FROM classes WHERE id = ? AND status='active'", Number(b.class_id)) : null;
  const id = await db.tx(async (tx) => {
    const info = await tx.run(`INSERT INTO students (admission_no, name, guardian_name, guardian_phone, admission_date, status, current_class_id)
      VALUES (?,?,?,?,?,?,?)`,
      String(b.admission_no).trim(), String(b.name).trim(), b.guardian_name || '', b.guardian_phone || '',
      b.admission_date || new Date().toISOString().slice(0, 10), b.status === 'inactive' ? 'inactive' : 'active', cls ? cls.id : null);
    const sid = info.lastInsertRowid;
    if (cls) await tx.run('INSERT INTO class_enrollments (student_id, class_id) VALUES (?,?)', sid, cls.id);
    return sid;
  });
  audit(req.user.id, 'student.create', 'student', id, { admission_no: b.admission_no, name: b.name });
  res.json({ id });
}));

// ---- Get one student (with class access check) ----
router.get('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const s = await db.get(`
    SELECT s.*, c.id AS class_id, c.name AS class_name, c.section,
      (SELECT name FROM classes WHERE id = s.current_class_id) AS current_class
    FROM students s
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id
    WHERE s.id = ?`, id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  if (s.class_id && !await canAccessClass(req.user, s.class_id)) return res.status(403).json({ error: 'You do not have access to this student' });
  res.json({ student: s });
}));

// ---- Update student (admin) ----
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const s = await db.get('SELECT * FROM students WHERE id = ?', id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  const b = req.body || {};
  await db.run(`UPDATE students SET name = COALESCE(?, name), admission_no = COALESCE(?, admission_no),
    guardian_name = COALESCE(?, guardian_name), guardian_phone = COALESCE(?, guardian_phone),
    admission_date = COALESCE(?, admission_date), status = COALESCE(?, status),
    updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    b.name ?? null, b.admission_no ?? null, b.guardian_name ?? null, b.guardian_phone ?? null,
    b.admission_date ?? null, b.status ?? null, id);
  if (b.class_id !== undefined) {
    const newCls = b.class_id ? Number(b.class_id) : null;
    const current = await db.get('SELECT id, class_id FROM class_enrollments WHERE student_id = ? AND ended_at IS NULL', id);
    if (newCls === null) {
      if (current) {
        await db.tx(async (tx) => {
          await tx.run('UPDATE class_enrollments SET ended_at = CURRENT_TIMESTAMP WHERE id = ?', current.id);
          await tx.run('UPDATE students SET current_class_id = NULL WHERE id = ?', id);
        });
      }
    } else if (!current || current.class_id !== newCls) {
      await db.tx(async (tx) => {
        if (current) await tx.run('UPDATE class_enrollments SET ended_at = CURRENT_TIMESTAMP WHERE id = ?', current.id);
        await tx.run('INSERT INTO class_enrollments (student_id, class_id) VALUES (?,?)', id, newCls);
        await tx.run('UPDATE students SET current_class_id = ? WHERE id = ?', newCls, id);
      });
    }
  }
  audit(req.user.id, 'student.update', 'student', id, { fields: Object.keys(b) });
  res.json({ ok: true });
}));

// ---- Deactivate / activate (admin) ----
router.patch('/:id/status', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status === 'active' ? 'active' : 'inactive';
  await db.run('UPDATE students SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', status, id);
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
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const line = i + 2; // +1 header, +1 for 1-based
    const admission_no = String(pick(r, ['admissionno', 'admissionnumber', 'rollno', 'rollnumber', 'admission', 'roll'])).trim();
    const name = String(pick(r, ['name', 'studentname', 'fullname'])).trim();
    const class_name = String(pick(r, ['class', 'classname'])).trim();
    const section = String(pick(r, ['section', 'batch', 'sectionbatch'])).trim();
    const guardian_name = String(pick(r, ['guardianname', 'parentname', 'guardian', 'parent'])).trim();
    const guardian_phone = String(pick(r, ['guardianphone', 'parentphone', 'guardiancontact', 'parentcontact', 'phone', 'contact'])).trim();
    const admission_date = String(pick(r, ['admissiondate', 'dateofadmission'])).trim();
    if (!admission_no) { errors.push(`Row ${line}: admission/roll number missing`); continue; }
    if (!name) { errors.push(`Row ${line}: name missing`); continue; }
    if (seenAdm.has(admission_no)) { errors.push(`Row ${line}: duplicate admission number "${admission_no}" within file`); continue; }
    seenAdm.add(admission_no);
    if (await db.get('SELECT 1 AS ok FROM students WHERE admission_no = ?', admission_no)) {
      errors.push(`Row ${line}: admission number "${admission_no}" already exists in database`); continue;
    }
    if (class_name) {
      const cls = await db.get('SELECT id FROM classes WHERE name = ? AND section = ?', class_name, section);
      if (!cls) { errors.push(`Row ${line}: class "${class_name}${section ? ' / ' + section : ''}" not found`); continue; }
      valid.push({ admission_no, name, class_id: cls.id, guardian_name, guardian_phone,
        admission_date: /^\d{4}-\d{2}-\d{2}/.test(admission_date) ? admission_date.slice(0, 10) : new Date().toISOString().slice(0, 10) });
    } else {
      valid.push({ admission_no, name, class_id: null, guardian_name, guardian_phone,
        admission_date: /^\d{4}-\d{2}-\d{2}/.test(admission_date) ? admission_date.slice(0, 10) : new Date().toISOString().slice(0, 10) });
    }
  }
  if (errors.length) return res.status(422).json({ error: 'Validation failed. No rows were imported.', errors: errors.slice(0, 100), valid_count: valid.length, error_count: errors.length });

  await db.tx(async (tx) => {
    for (const v of valid) {
      const info = await tx.run(`INSERT INTO students (admission_no, name, guardian_name, guardian_phone, admission_date, status, current_class_id)
        VALUES (?,?,?,?,?,'active',?)`, v.admission_no, v.name, v.guardian_name, v.guardian_phone, v.admission_date, v.class_id);
      if (v.class_id) await tx.run('INSERT INTO class_enrollments (student_id, class_id) VALUES (?,?)', info.lastInsertRowid, v.class_id);
    }
  });
  audit(req.user.id, 'student.import', 'student', null, { imported: valid.length });
  res.json({ imported: valid.length });
}));

// ---- Student profile: test history, marks, attendance, stats ----
router.get('/:id/performance', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const s = await db.get(`SELECT s.*, c.name AS class_name, c.section FROM students s
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id WHERE s.id = ?`, id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  if (s.current_class_id && !await canAccessClass(req.user, s.current_class_id)) return res.status(403).json({ error: 'No access to this student' });

  const pctExpr = db.isPg
    ? 'ROUND((m.marks_obtained * 100.0 / t.max_marks)::numeric, 2)'
    : 'ROUND(m.marks_obtained * 100.0 / t.max_marks, 2)';
  const tests = await db.all(`
    SELECT t.id, t.test_code, t.name AS test_name, t.subject, t.test_date, t.max_marks, t.pass_marks,
      a.status AS attendance, m.marks_obtained,
      CASE WHEN m.marks_obtained IS NULL THEN NULL
        ELSE ${pctExpr} END AS percentage
    FROM test_attendance a
    JOIN tests t ON t.id = a.test_id
    LEFT JOIN test_marks m ON m.test_id = a.test_id AND m.student_id = a.student_id
    WHERE a.student_id = ?
    ORDER BY t.test_date, t.id`, id);
  tests.forEach(t => { if (t.percentage !== null) t.percentage = Number(t.percentage); });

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
