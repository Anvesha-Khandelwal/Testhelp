const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const backupManager = require('./backupManager');

fs.mkdirSync(backupManager.DB_PATH, { recursive: true });
backupManager.recoverIfNeeded();

const db = new Database(backupManager.PRIMARY_DB);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Apply schema (idempotent)
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// Bootstrap: organization + default admin (admin / password from env or default)
function bootstrap() {
  const org = db.prepare('SELECT id FROM organizations LIMIT 1').get();
  if (!org) {
    db.prepare('INSERT INTO organizations (name) VALUES (?)').run('My Educational Organization');
  }
  const admin = db.prepare("SELECT id FROM users WHERE role='admin' LIMIT 1").get();
  if (!admin) {
    const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'Admin@123', 10);
    db.prepare(
      "INSERT INTO users (username, password_hash, full_name, role) VALUES (?,?,?,?)"
    ).run('admin', hash, 'Administrator', 'admin');
    console.log('[bootstrap] Default admin created: username "admin" / password "Admin@123" (change after first login)');
  }
}
bootstrap();

// Keep backup mirror database immediately in sync on boot and periodically
backupManager.syncMirror(db).catch(() => {});
const periodicTimer = setInterval(() => {
  backupManager.createSnapshot(db, 'auto').catch(() => {});
}, 6 * 60 * 60 * 1000);
periodicTimer.unref();

module.exports = db;
