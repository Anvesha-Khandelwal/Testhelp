const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const multer = require('multer');
const db = require('../db');
const backupManager = require('../db/backupManager');
const { requireAuth, requireRole } = require('../middleware');
const { audit, wrap } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, os.tmpdir()),
    filename: (req, file, cb) => cb(null, `clc-restore-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${path.extname(file.originalname || '')}`)
  }),
  limits: { fileSize: 100 * 1024 * 1024 }
});

// Database & backup status, table counts, and snapshot list
router.get('/info', requireRole('admin'), wrap(async (req, res) => {
  if (db.isPg || !db.sqlite) return res.status(400).json({ error: 'Local SQLite snapshots are only available in local SQLite mode' });
  res.json(backupManager.getDatabaseStats(db.sqlite));
}));

// Create an immediate backup snapshot + sync mirror DB
router.post('/create', requireRole('admin'), wrap(async (req, res) => {
  if (db.isPg || !db.sqlite) return res.status(400).json({ error: 'Local SQLite snapshots are only available in local SQLite mode' });
  const snap = await backupManager.createSnapshot(db.sqlite, 'manual');
  audit(req.user.id, 'backup.create', 'system', null, { file: snap.name, size_bytes: snap.size_bytes });
  res.json({ ok: true, snapshot: snap, stats: backupManager.getDatabaseStats(db.sqlite) });
}));

// Download a full JSON backup of all academic data (no password hashes).
router.get('/download', requireRole('admin'), wrap(async (req, res) => {
  const tables = [
    'organizations', 'users', 'classes', 'teacher_class_assignments', 'students',
    'class_enrollments', 'tests', 'test_classes', 'test_attendance', 'test_marks',
    'question_papers', 'test_questions', 'audit_logs'
  ];
  const includeFiles = req.query.include_files === '1';
  const backup = { exported_at: new Date().toISOString(), schema_version: 2, data: {} };
  for (const t of tables) {
    const rows = await db.all(`SELECT * FROM ${t}`);
    if (t === 'users') {
      rows.forEach(r => delete r.password_hash);
    }
    if (t === 'question_papers' && !includeFiles) {
      rows.forEach(r => { delete r.file_data; });
    }
    backup.data[t] = rows;
  }
  audit(req.user.id, 'backup.download', 'system', null, { format: 'json', include_files: includeFiles });
  const file = `backup-${new Date().toISOString().slice(0, 10)}.json`;
  res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
  res.setHeader('Content-Type', 'application/json');
  res.send(JSON.stringify(backup, null, 2));
}));

// Download a complete, consistent SQLite binary (.db) backup including all files & data
router.get('/download-db', requireRole('admin'), wrap(async (req, res) => {
  const tmpFile = path.join(os.tmpdir(), `career-line-backup-${Date.now()}.db`);
  await db.backup(tmpFile);
  audit(req.user.id, 'backup.download', 'system', null, { format: 'sqlite' });
  const fileName = `career-line-backup-${new Date().toISOString().slice(0, 10)}.db`;
  res.download(tmpFile, fileName, () => {
    try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch {}
  });
}));

// Download a specific server-side snapshot
router.get('/snapshot/:name', requireRole('admin'), wrap(async (req, res) => {
  const name = path.basename(String(req.params.name || ''));
  if (!name.endsWith('.db')) return res.status(400).json({ error: 'Invalid snapshot name' });
  const full = path.join(backupManager.SNAPSHOT_DIR, name);
  if (!fs.existsSync(full)) return res.status(404).json({ error: 'Snapshot not found' });
  res.download(full, name);
}));

// Delete a specific snapshot
router.delete('/snapshot/:name', requireRole('admin'), wrap(async (req, res) => {
  const name = path.basename(String(req.params.name || ''));
  if (!name.endsWith('.db')) return res.status(400).json({ error: 'Invalid snapshot name' });
  const full = path.join(backupManager.SNAPSHOT_DIR, name);
  if (!fs.existsSync(full)) return res.status(404).json({ error: 'Snapshot not found' });
  fs.unlinkSync(full);
  audit(req.user.id, 'backup.delete_snapshot', 'system', null, { file: name });
  res.json({ ok: true });
}));

// Restore from mirror DB or a server-side snapshot
router.post('/restore-snapshot', requireRole('admin'), wrap(async (req, res) => {
  const target = String(req.body?.name || '');
  let sourcePath;
  if (target === 'mirror') {
    sourcePath = backupManager.MIRROR_DB;
  } else {
    const safeName = path.basename(target);
    if (!safeName.endsWith('.db')) return res.status(400).json({ error: 'Invalid snapshot name' });
    sourcePath = path.join(backupManager.SNAPSHOT_DIR, safeName);
  }
  if (!fs.existsSync(sourcePath)) return res.status(404).json({ error: 'Backup file not found' });

  if (db.isPg || !db.sqlite) return res.status(400).json({ error: 'Snapshot restore is only available in local SQLite mode' });
  await backupManager.restoreFromDbFile(db.sqlite, sourcePath);
  audit(req.user.id, 'backup.restore', 'system', null, { source: target });
  res.json({ ok: true, stats: backupManager.getDatabaseStats(db.sqlite) });
}));

// Upload & restore from a .db or .json backup file
router.post('/restore', requireRole('admin'), upload.single('file'), wrap(async (req, res) => {
  if (db.isPg || !db.sqlite) return res.status(400).json({ error: 'Restore is only available in local SQLite mode' });
  if (!req.file) return res.status(400).json({ error: 'Backup file required (.db or .json)' });
  const tmpPath = req.file.path;
  const origName = (req.file.originalname || '').toLowerCase();
  try {
    if (origName.endsWith('.json')) {
      const raw = fs.readFileSync(tmpPath, 'utf8');
      const parsed = JSON.parse(raw);
      await backupManager.restoreFromJson(db.sqlite, parsed);
      audit(req.user.id, 'backup.restore', 'system', null, { format: 'json', file: req.file.originalname });
    } else if (origName.endsWith('.db') || origName.endsWith('.sqlite') || origName.endsWith('.sqlite3')) {
      await backupManager.restoreFromDbFile(db.sqlite, tmpPath);
      audit(req.user.id, 'backup.restore', 'system', null, { format: 'sqlite', file: req.file.originalname });
    } else {
      return res.status(400).json({ error: 'Unsupported backup file format. Upload a .db or .json backup.' });
    }
    res.json({ ok: true, stats: backupManager.getDatabaseStats(db.sqlite) });
  } catch (e) {
    return res.status(400).json({ error: 'Restore failed: ' + e.message });
  } finally {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
  }
}));

module.exports = router;
