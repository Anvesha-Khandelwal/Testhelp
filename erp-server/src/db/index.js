const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data');
fs.mkdirSync(DB_PATH, { recursive: true });
const db = new Database(path.join(DB_PATH, 'school.db'));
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

module.exports = db;
