const express = require('express');
const db = require('../db');
const { requireAuth, requirePerm } = require('../middleware');
const { wrap, canAccessClass, accessibleClassIds } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

// All export/reports data endpoints require export permission
router.use(requirePerm('can_export'));

// A. Students export data (respects same filters as list)
router.get('/students', wrap(async (req, res) => {
  const { q = '', class_id = '', section = '', status = '' } = req.query;
  const allowed = await accessibleClassIds(req.user);
  if (!allowed.length) return res.json({ rows: [] });
  const where = ['1=1'];
  const p = [];
  if (req.user.role !== 'admin') { where.push('c.id IN (' + allowed.map(() => '?').join(',') + ')'); p.push(...allowed); }
  if (class_id) { where.push('c.id = ?'); p.push(Number(class_id)); }
  if (section) { where.push('c.section = ?'); p.push(section); }
  if (status) { where.push('s.status = ?'); p.push(status); }
  if (q) { const like = `%${q}%`; where.push('(LOWER(s.name) LIKE LOWER(?) OR LOWER(s.admission_no) LIKE LOWER(?) OR CAST(s.id AS TEXT) LIKE ?)'); p.push(like, like, like); }
  const rows = await db.all(`
    SELECT s.id, s.admission_no, s.name, c.name AS class, c.section, s.guardian_name, s.guardian_phone,
      s.admission_date, s.status
    FROM students s
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id
    WHERE ${where.join(' AND ')} ORDER BY s.name`, ...p);
  res.json({ rows });
}));

// B. Attendance report for one test
router.get('/test/:id/attendance', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = await db.get('SELECT * FROM tests WHERE id = ?', id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  const clsIds = (await db.all('SELECT class_id FROM test_classes WHERE test_id = ?', id)).map(r => r.class_id);
  const _accessOk = await (async()=>{for(const _c of clsIds){if(await canAccessClass(req.user,_c))return true;}return false;})(); if (!_accessOk) return res.status(403).json({ error: 'No access' });
  const rows = await db.all(`
    SELECT s.id, s.admission_no, s.name, c.name AS class, c.section, a.status
    FROM test_attendance a
    JOIN students s ON s.id = a.student_id
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id
    WHERE a.test_id = ? ORDER BY s.name`, id);
  res.json({ test: t, rows });
}));

// C. Full results report for one test (same computation as /tests/:id/results)
router.get('/test/:id/results', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = await db.get('SELECT * FROM tests WHERE id = ?', id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  const clsIds = (await db.all('SELECT class_id FROM test_classes WHERE test_id = ?', id)).map(r => r.class_id);
  const _accessOk = await (async()=>{for(const _c of clsIds){if(await canAccessClass(req.user,_c))return true;}return false;})(); if (!_accessOk) return res.status(403).json({ error: 'No access' });
  const pctExpr = db.isPg ? 'ROUND((m.marks_obtained * 100.0 / ?)::numeric, 2)' : 'ROUND(m.marks_obtained * 100.0 / ?, 2)';
  const rows = await db.all(`
    SELECT s.id AS student_id, s.admission_no, s.name, c.name AS class, c.section,
      a.status AS attendance, m.marks_obtained,
      CASE WHEN m.marks_obtained IS NULL THEN NULL
        ELSE ${pctExpr} END AS percentage
    FROM test_attendance a
    JOIN students s ON s.id = a.student_id
    LEFT JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    LEFT JOIN classes c ON c.id = e.class_id
    LEFT JOIN test_marks m ON m.test_id = a.test_id AND m.student_id = a.student_id
    WHERE a.test_id = ? ORDER BY c.name, s.name`, t.max_marks, id);
  rows.forEach(r => { if (r.percentage !== null) r.percentage = Number(r.percentage); });
  const scored = rows.filter(r => r.marks_obtained !== null).sort((a, b) => b.marks_obtained - a.marks_obtained);
  let rank = 0, prev = null;
  scored.forEach((r, i) => {
    if (prev === null || r.marks_obtained < prev) { rank = i + 1; prev = r.marks_obtained; }
    r.rank = rank;
    r.result = r.marks_obtained >= t.pass_marks ? 'Pass' : 'Fail';
  });
  res.json({ test: t, rows });
}));

// D. Class performance summary (per class, over all tests)
router.get('/class-performance', wrap(async (req, res) => {
  const allowed = await accessibleClassIds(req.user);
  if (!allowed.length) return res.json({ rows: [] });
  const ph = allowed.map(() => '?').join(',');
  const round2 = expr => db.isPg ? `ROUND((${expr})::numeric, 2)` : `ROUND(${expr}, 2)`;
  const rows = await db.all(`
    SELECT c.id, c.name || CASE WHEN c.section != '' THEN ' (' || c.section || ')' ELSE '' END AS class_name,
      (SELECT COUNT(*) FROM class_enrollments e JOIN students s ON s.id = e.student_id
        WHERE e.class_id = c.id AND e.ended_at IS NULL AND s.status = 'active') AS total_students,
      (SELECT COUNT(DISTINCT a.student_id) FROM test_attendance a JOIN test_classes tc ON tc.test_id = a.test_id
        WHERE tc.class_id = c.id AND a.status != 'absent') AS students_present,
      (SELECT COUNT(DISTINCT a.student_id) FROM test_attendance a JOIN test_classes tc ON tc.test_id = a.test_id
        WHERE tc.class_id = c.id AND a.status = 'absent') AS students_absent,
      (SELECT ${round2('AVG(m.marks_obtained * 100.0 / t.max_marks)')} FROM test_marks m
        JOIN tests t ON t.id = m.test_id JOIN test_classes tc ON tc.test_id = t.id WHERE tc.class_id = c.id) AS avg_percentage,
      (SELECT ${round2('MAX(m.marks_obtained * 100.0 / t.max_marks)')} FROM test_marks m
        JOIN tests t ON t.id = m.test_id JOIN test_classes tc ON tc.test_id = t.id WHERE tc.class_id = c.id) AS highest_percentage,
      (SELECT ${round2('MIN(m.marks_obtained * 100.0 / t.max_marks)')} FROM test_marks m
        JOIN tests t ON t.id = m.test_id JOIN test_classes tc ON tc.test_id = t.id WHERE tc.class_id = c.id) AS lowest_percentage,
      (SELECT ${round2('SUM(CASE WHEN m.marks_obtained >= t.pass_marks THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0)')}
        FROM test_marks m JOIN tests t ON t.id = m.test_id JOIN test_classes tc ON tc.test_id = t.id WHERE tc.class_id = c.id) AS pass_percentage
    FROM classes c WHERE c.id IN (${ph}) AND c.status = 'active' ORDER BY c.name, c.section`, ...allowed);
  res.json({ rows });
}));

// E. Individual student performance (re-export of /students/:id/performance)
router.get('/student/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const s = await db.get('SELECT * FROM students WHERE id = ?', id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  const cur = await db.get('SELECT class_id FROM class_enrollments WHERE student_id = ? AND ended_at IS NULL', id);
  if (cur && !await canAccessClass(req.user, cur.class_id)) return res.status(403).json({ error: 'No access' });
  const pctExpr = db.isPg
    ? 'ROUND((COALESCE(m.marks_obtained, 0) * 100.0 / t.max_marks)::numeric, 2)'
    : 'ROUND(COALESCE(m.marks_obtained, 0) * 100.0 / t.max_marks, 2)';
  const tests = await db.all(`
    SELECT t.test_code, t.name AS test_name, t.subject, t.test_date, t.max_marks, t.pass_marks,
      a.status AS attendance, m.marks_obtained,
      ${pctExpr} AS percentage
    FROM test_attendance a JOIN tests t ON t.id = a.test_id
    LEFT JOIN test_marks m ON m.test_id = a.test_id AND m.student_id = a.student_id
    WHERE a.student_id = ? ORDER BY t.test_date, t.id`, id);
  tests.forEach(t => { if (t.percentage !== null) t.percentage = Number(t.percentage); });
  const scored = tests.filter(t => t.attendance !== 'absent' && t.marks_obtained !== null);
  res.json({ student: s, tests, avg_percentage: scored.length
    ? Math.round(scored.reduce((a, b) => a + b.percentage, 0) / scored.length * 100) / 100 : null });
}));

module.exports = router;
