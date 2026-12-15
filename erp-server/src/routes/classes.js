const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware');
const { audit, wrap, canAccessClass, accessibleClassIds, agg } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

// List classes visible to current user (admin: all; teacher: assigned)
router.get('/', wrap(async (req, res) => {
  const ids = await accessibleClassIds(req.user);
  if (!ids.length) return res.json({ classes: [] });
  const ph = ids.map(() => '?').join(',');
  const rows = await db.all(`
    SELECT c.*,
      (SELECT COUNT(*) FROM class_enrollments e JOIN students s ON s.id = e.student_id
        WHERE e.class_id = c.id AND e.ended_at IS NULL AND s.status = 'active') AS student_count,
      (SELECT COUNT(*) FROM tests t JOIN test_classes tc ON tc.test_id = t.id WHERE tc.class_id = c.id) AS test_count,
      (SELECT ${agg('u.full_name', ', ')} FROM teacher_class_assignments a JOIN users u ON u.id = a.teacher_id
        WHERE a.class_id = c.id) AS teachers
    FROM classes c WHERE c.id IN (${ph}) ORDER BY c.name, c.section`, ...ids);
  res.json({ classes: rows });
}));

// Create class (admin only)
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const { name, section, academic_year, notes, status } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Class name required' });
  const info = await db.run(
    'INSERT INTO classes (name, section, academic_year, notes, status) VALUES (?,?,?,?,?)',
    String(name).trim(), (section || '').trim(), (academic_year || '').trim(), notes || '', status === 'archived' ? 'archived' : 'active'
  );
  audit(req.user.id, 'class.create', 'class', info.lastInsertRowid, { name, section });
  res.json({ id: info.lastInsertRowid });
}));

// Update class (admin only)
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const c = await db.get('SELECT * FROM classes WHERE id = ?', id);
  if (!c) return res.status(404).json({ error: 'Class not found' });
  const b = req.body || {};
  await db.run(`UPDATE classes SET name = COALESCE(?, name), section = COALESCE(?, section),
    academic_year = COALESCE(?, academic_year), notes = COALESCE(?, notes),
    status = COALESCE(?, status), updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    b.name ?? null, b.section ?? null, b.academic_year ?? null, b.notes ?? null,
    b.status ?? null, id);
  audit(req.user.id, 'class.update', 'class', id, { fields: Object.keys(b) });
  res.json({ ok: true });
}));

// Delete or archive class (admin only). Deletion blocked if tests exist for it.
router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const c = await db.get('SELECT * FROM classes WHERE id = ?', id);
  if (!c) return res.status(404).json({ error: 'Class not found' });
  const testCount = Number((await db.get('SELECT COUNT(*) AS c FROM test_classes WHERE class_id = ?', id)).c);
  const enrollCount = Number((await db.get('SELECT COUNT(*) AS c FROM class_enrollments WHERE class_id = ?', id)).c);
  if (testCount > 0 || enrollCount > 0) {
    // Archive instead of delete
    await db.run("UPDATE classes SET status = 'archived', updated_at = CURRENT_TIMESTAMP WHERE id = ?", id);
    audit(req.user.id, 'class.archive', 'class', id, { reason: 'has dependent records' });
    return res.json({ ok: true, archived: true });
  }
  await db.run('DELETE FROM classes WHERE id = ?', id);
  await db.run('DELETE FROM teacher_class_assignments WHERE class_id = ?', id);
  audit(req.user.id, 'class.delete', 'class', id, { name: c.name });
  res.json({ ok: true, deleted: true });
}));

// Teachers assigned to a class
router.get('/:id/teachers', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!await canAccessClass(req.user, id)) return res.status(403).json({ error: 'No access to this class' });
  const rows = await db.all(`
    SELECT u.id, u.username, u.full_name FROM teacher_class_assignments a JOIN users u ON u.id = a.teacher_id
    WHERE a.class_id = ?`, id);
  res.json({ teachers: rows });
}));

// Set the full list of teachers for a class (admin)
router.put('/:id/teachers', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await db.get('SELECT 1 AS ok FROM classes WHERE id = ?', id))) return res.status(404).json({ error: 'Class not found' });
  const teacherIds = Array.isArray(req.body?.teacher_ids) ? req.body.teacher_ids.map(Number) : [];
  await db.tx(async (tx) => {
    await tx.run('DELETE FROM teacher_class_assignments WHERE class_id = ?', id);
    const insSql = db.isPg
      ? 'INSERT INTO teacher_class_assignments (teacher_id, class_id) VALUES (?,?) ON CONFLICT DO NOTHING'
      : 'INSERT OR IGNORE INTO teacher_class_assignments (teacher_id, class_id) VALUES (?,?)';
    for (const tid of teacherIds) {
      await tx.run(insSql, tid, id);
    }
  });
  audit(req.user.id, 'class.assign_teachers', 'class', id, { teacher_ids: teacherIds });
  res.json({ ok: true });
}));

// Students of a class (current enrollment), with search/filter
router.get('/:id/students', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!await canAccessClass(req.user, id)) return res.status(403).json({ error: 'You do not have access to this class' });
  const { q = '', status = '' } = req.query;
  const like = `%${q}%`;
  const rows = await db.all(`
    SELECT s.* FROM students s JOIN class_enrollments e ON e.student_id = s.id
    WHERE e.class_id = ? AND e.ended_at IS NULL
      AND (? = '' OR LOWER(s.name) LIKE LOWER(?) OR LOWER(s.admission_no) LIKE LOWER(?) OR CAST(s.id AS TEXT) LIKE ?)
      AND (? = '' OR s.status = ?)
    ORDER BY s.name`, id, q, like, like, like, status, status);
  res.json({ students: rows });
}));

// Transfer student to another class (admin), preserving history
router.post('/transfer', requireRole('admin'), wrap(async (req, res) => {
  const { student_id, to_class_id } = req.body || {};
  const student = await db.get('SELECT * FROM students WHERE id = ?', Number(student_id));
  if (!student) return res.status(404).json({ error: 'Student not found' });
  const target = await db.get("SELECT * FROM classes WHERE id = ? AND status = 'active'", Number(to_class_id));
  if (!target) return res.status(404).json({ error: 'Target class not found or archived' });
  const current = await db.get('SELECT id, class_id FROM class_enrollments WHERE student_id = ? AND ended_at IS NULL', student.id);
  if (current && current.class_id === target.id) return res.status(400).json({ error: 'Student is already in that class' });
  await db.tx(async (tx) => {
    if (current) await tx.run('UPDATE class_enrollments SET ended_at = CURRENT_TIMESTAMP WHERE id = ?', current.id);
    await tx.run('INSERT INTO class_enrollments (student_id, class_id) VALUES (?,?)', student.id, target.id);
    await tx.run('UPDATE students SET current_class_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', target.id, student.id);
  });
  audit(req.user.id, 'student.transfer', 'student', student.id, { from: current?.class_id, to: target.id });
  res.json({ ok: true });
}));

module.exports = router;
