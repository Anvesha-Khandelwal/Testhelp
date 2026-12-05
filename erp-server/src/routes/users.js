const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware');
const { audit, wrap } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

// List users (admin: all; teacher: none -> 403)
router.get('/', requireRole('admin'), wrap(async (req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.username, u.full_name, u.role, u.email, u.phone, u.is_active,
           u.can_create_tests, u.can_export, u.can_edit_marks, u.created_at,
           (SELECT COUNT(*) FROM teacher_class_assignments a WHERE a.teacher_id = u.id) AS assigned_classes
    FROM users u ORDER BY u.role, u.full_name`).all();
  res.json({ users });
}));

// Create user (admin only)
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const { username, password, full_name, role, email, phone,
          can_create_tests, can_export, can_edit_marks } = req.body || {};
  if (!username || !password || !full_name) return res.status(400).json({ error: 'username, password, full_name required' });
  if (String(password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (!['admin', 'teacher'].includes(role)) return res.status(400).json({ error: 'role must be admin or teacher' });
  const hash = bcrypt.hashSync(String(password), 10);
  const info = db.prepare(`INSERT INTO users (username, password_hash, full_name, role, email, phone, can_create_tests, can_export, can_edit_marks)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(
    String(username).trim(), hash, String(full_name).trim(), role, email || '', phone || '',
    can_create_tests ? 1 : 0, role === 'admin' ? 1 : (can_export ? 1 : 0), role === 'admin' ? 1 : (can_edit_marks ? 1 : 0));
  audit(req.user.id, 'user.create', 'user', info.lastInsertRowid, { username, role });
  res.json({ id: info.lastInsertRowid });
}));

// Update user (admin only)
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  const b = req.body || {};
  const admins = db.prepare("SELECT COUNT(*) c FROM users WHERE role='admin' AND is_active=1").get().c;
  if (u.role === 'admin' && b.is_active === false && admins <= 1 && u.id === req.user.id) {
    return res.status(400).json({ error: 'Cannot deactivate the last active admin' });
  }
  if (b.password) {
    if (String(b.password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(String(b.password), 10), id);
  }
  db.prepare(`UPDATE users SET full_name = COALESCE(?, full_name), email = COALESCE(?, email), phone = COALESCE(?, phone),
    is_active = COALESCE(?, is_active),
    can_create_tests = COALESCE(?, can_create_tests),
    can_export = COALESCE(?, can_export),
    can_edit_marks = COALESCE(?, can_edit_marks),
    updated_at = datetime('now')
    WHERE id = ?`)
    .run(b.full_name ?? null, b.email ?? null, b.phone ?? null,
      b.is_active === undefined ? null : (b.is_active ? 1 : 0),
      b.can_create_tests === undefined ? null : (b.can_create_tests ? 1 : 0),
      b.can_export === undefined ? null : (b.can_export ? 1 : 0),
      b.can_edit_marks === undefined ? null : (b.can_edit_marks ? 1 : 0),
      id);
  audit(req.user.id, 'user.update', 'user', id, { fields: Object.keys(b).filter(k => k !== 'password') });
  res.json({ ok: true });
}));

// Assign / unassign classes to a teacher
router.post('/:id/classes', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const teacher = db.prepare("SELECT id FROM users WHERE id = ? AND role='teacher'").get(id);
  if (!teacher) return res.status(404).json({ error: 'Teacher not found' });
  const classIds = Array.isArray(req.body?.class_ids) ? req.body.class_ids.map(Number) : [];
  const upsert = db.prepare('INSERT OR IGNORE INTO teacher_class_assignments (teacher_id, class_id) VALUES (?,?)');
  const del = db.prepare('DELETE FROM teacher_class_assignments WHERE teacher_id = ? AND class_id NOT IN (' + (classIds.length ? classIds.map(() => '?').join(',') : '-1') + ')');
  db.transaction(() => {
    classIds.forEach(cid => upsert.run(id, cid));
    del.run(id, ...classIds);
  })();
  audit(req.user.id, 'user.assign_classes', 'user', id, { class_ids: classIds });
  res.json({ ok: true });
}));

router.get('/:id/classes', requireRole('admin'), wrap(async (req, res) => {
  const rows = db.prepare('SELECT class_id FROM teacher_class_assignments WHERE teacher_id = ?').all(Number(req.params.id));
  res.json({ class_ids: rows.map(r => r.class_id) });
}));

// Audit log (admin only)
router.get('/audit/logs', requireRole('admin'), wrap(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const rows = db.prepare(`
    SELECT l.*, u.username FROM audit_logs l LEFT JOIN users u ON u.id = l.user_id
    ORDER BY l.id DESC LIMIT ?`).all(limit);
  res.json({ logs: rows });
}));

module.exports = router;
