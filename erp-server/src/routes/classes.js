const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware');
const { audit, wrap, canAccessClass, accessibleClassIds } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

// List classes visible to current user (admin: all; teacher: assigned)
router.get('/', wrap(async (req, res) => {
  const ids = accessibleClassIds(req.user);
  if (!ids.length) return res.json({ classes: [] });
  const ph = ids.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM class_enrollments e JOIN students s ON s.id = e.student_id
        WHERE e.class_id = c.id AND e.ended_at IS NULL AND s.status = 'active') AS student_count,
      (SELECT COUNT(*) FROM tests t JOIN test_classes tc ON tc.test_id = t.id WHERE tc.class_id = c.id) AS test_count,
      (SELECT GROUP_CONCAT(u.full_name, ', ') FROM teacher_class_assignments a JOIN users u ON u.id = a.teacher_id
        WHERE a.class_id = c.id) AS teachers
    FROM classes c WHERE c.id IN (${ph}) ORDER BY c.name, c.section`).all(...ids);
  res.json({ classes: rows });
}));

// Create class (admin only)
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const { name, section, academic_year, notes, status } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Class name required' });
  const info = db.prepare(
    'INSERT INTO classes (name, section, academic_year, notes, status) VALUES (?,?,?,?,?)')
    .run(String(name).trim(), (section || '').trim(), (academic_year || '').trim(), notes || '', status === 'archived' ? 'archived' : 'active');
  audit(req.user.id, 'class.create', 'class', info.lastInsertRowid, { name, section });
  res.json({ id: info.lastInsertRowid });
}));

// Update class (admin only)
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const c = db.prepare('SELECT * FROM classes WHERE id = ?').get(id);
  if (!c) return res.status(404).json({ error: 'Class not found' });
  const b = req.body || {};
  db.prepare(`UPDATE classes SET name = COALESCE(?, name), section = COALESCE(?, section),
    academic_year = COALESCE(?, academic_year), notes = COALESCE(?, notes),
    status = COALESCE(?, status), updated_at = datetime('now') WHERE id = ?`)
    .run(b.name ?? null, b.section ?? null, b.academic_year ?? null, b.notes ?? null,
      b.status ?? null, id);
  audit(req.user.id, 'class.update', 'class', id, { fields: Object.keys(b) });
  res.json({ ok: true });
}));

// Delete or archive class (admin only). Deletion blocked if tests exist for it.
router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const c = db.prepare('SELECT * FROM classes WHERE id = ?').get(id);
  if (!c) return res.status(404).json({ error: 'Class not found' });
  const testCount = db.prepare('SELECT COUNT(*) c FROM test_classes WHERE class_id = ?').get(id).c;
  const enrollCount = db.prepare('SELECT COUNT(*) c FROM class_enrollments WHERE class_id = ?').get(id).c;
  if (testCount > 0 || enrollCount > 0) {
    // Archive instead of delete
    db.prepare("UPDATE classes SET status = 'archived', updated_at = datetime('now') WHERE id = ?").run(id);
    audit(req.user.id, 'class.archive', 'class', id, { reason: 'has dependent records' });
    return res.json({ ok: true, archived: true });
  }
  db.prepare('DELETE FROM classes WHERE id = ?').run(id);
  db.prepare('DELETE FROM teacher_class_assignments WHERE class_id = ?').run(id);
  audit(req.user.id, 'class.delete', 'class', id, { name: c.name });
  res.json({ ok: true, deleted: true });
}));

// Teachers assigned to a class
router.get('/:id/teachers', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!canAccessClass(req.user, id)) return res.status(403).json({ error: 'No access to this class' });
  const rows = db.prepare(`
    SELECT u.id, u.username, u.full_name FROM teacher_class_assignments a JOIN users u ON u.id = a.teacher_id
    WHERE a.class_id = ?`).all(id);
  res.json({ teachers: rows });
}));

// Set the full list of teachers for a class (admin)
router.put('/:id/teachers', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT 1 FROM classes WHERE id = ?').get(id)) return res.status(404).json({ error: 'Class not found' });
  const teacherIds = Array.isArray(req.body?.teacher_ids) ? req.body.teacher_ids.map(Number) : [];
  db.transaction(() => {
    db.prepare('DELETE FROM teacher_class_assignments WHERE class_id = ?').run(id);
    const ins = db.prepare('INSERT OR IGNORE INTO teacher_class_assignments (teacher_id, class_id) VALUES (?,?)');
    teacherIds.forEach(tid => ins.run(tid, id));
  })();
  audit(req.user.id, 'class.assign_teachers', 'class', id, { teacher_ids: teacherIds });
  res.json({ ok: true });
}));

// Students of a class (current enrollment), with search/filter
router.get('/:id/students', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!canAccessClass(req.user, id)) return res.status(403).json({ error: 'You do not have access to this class' });
  const { q = '', status = '' } = req.query;
  const like = `%${q}%`;
  const rows = db.prepare(`
    SELECT s.* FROM students s JOIN class_enrollments e ON e.student_id = s.id
    WHERE e.class_id = ? AND e.ended_at IS NULL
      AND (? = '' OR s.name LIKE ? OR s.admission_no LIKE ? OR CAST(s.id AS TEXT) LIKE ?)
      AND (? = '' OR s.status = ?)
    ORDER BY s.name`).all(id, like, like, like, like, status, status);
  res.json({ students: rows });
}));

// Transfer student to another class (admin), preserving history
router.post('/transfer', requireRole('admin'), wrap(async (req, res) => {
  const { student_id, to_class_id } = req.body || {};
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(Number(student_id));
  if (!student) return res.status(404).json({ error: 'Student not found' });
  const target = db.prepare("SELECT * FROM classes WHERE id = ? AND status = 'active'").get(Number(to_class_id));
  if (!target) return res.status(404).json({ error: 'Target class not found or archived' });
  const current = db.prepare('SELECT id, class_id FROM class_enrollments WHERE student_id = ? AND ended_at IS NULL').get(student.id);
  if (current && current.class_id === target.id) return res.status(400).json({ error: 'Student is already in that class' });
  const tx = db.transaction(() => {
    if (current) db.prepare("UPDATE class_enrollments SET ended_at = datetime('now') WHERE id = ?").run(current.id);
    db.prepare('INSERT INTO class_enrollments (student_id, class_id) VALUES (?,?)').run(student.id, target.id);
    db.prepare("UPDATE students SET current_class_id = ?, updated_at = datetime('now') WHERE id = ?").run(target.id, student.id);
  });
  tx();
  audit(req.user.id, 'student.transfer', 'student', student.id, { from: current?.class_id, to: target.id });
  res.json({ ok: true });
}));

module.exports = router;
