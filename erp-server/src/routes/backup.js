const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware');
const { audit, wrap } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

// Download a full JSON backup of all academic data (no password hashes).
router.get('/download', requireRole('admin'), wrap(async (req, res) => {
  const tables = ['organizations', 'users', 'classes', 'teacher_class_assignments', 'students',
    'class_enrollments', 'tests', 'test_classes', 'test_attendance', 'test_marks', 'audit_logs'];
  const backup = { exported_at: new Date().toISOString(), schema_version: 1, data: {} };
  for (const t of tables) {
    const rows = db.prepare(`SELECT * FROM ${t}`).all();
    if (t === 'users') {
      rows.forEach(r => delete r.password_hash);
    }
    backup.data[t] = rows;
  }
  audit(req.user.id, 'backup.download', 'system', null, {});
  const file = `backup-${new Date().toISOString().slice(0, 10)}.json`;
  res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
  res.setHeader('Content-Type', 'application/json');
  res.send(JSON.stringify(backup, null, 2));
}));

// Database file path for ops (not exposed)
router.get('/info', requireRole('admin'), wrap(async (req, res) => {
  const dbPath = path.join(__dirname, '../../data/school.db');
  res.json({ size_bytes: fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0 });
}));

module.exports = router;
