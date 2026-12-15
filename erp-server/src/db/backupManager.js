const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data');
const PRIMARY_DB = path.join(DB_PATH, 'school.db');
const MIRROR_DB = path.join(DB_PATH, 'school.backup.db');
const SNAPSHOT_DIR = path.join(DB_PATH, 'backups');
const MAX_SNAPSHOTS = 25;

// Tables in dependency-safe order for restore
const APP_TABLES = [
  'organizations',
  'users',
  'classes',
  'teacher_class_assignments',
  'students',
  'class_enrollments',
  'tests',
  'test_classes',
  'test_attendance',
  'test_marks',
  'question_papers',
  'test_questions',
  'audit_logs',
];

let backupInProgress = false;
let pendingMirrorTimer = null;
let lastSyncAt = null;
let lastSyncError = null;

function ensureDirs() {
  fs.mkdirSync(DB_PATH, { recursive: true });
  fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
}

function checkSqliteFile(filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).size < 4096) return { ok: false, error: 'Missing or empty file' };
  let testDb;
  try {
    testDb = new Database(filePath, { readonly: true, fileMustExist: true });
    const res = testDb.pragma('integrity_check', { simple: true });
    if (res !== 'ok') return { ok: false, error: `Integrity check failed: ${res}` };
    const tables = testDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
    for (const req of ['users', 'classes', 'students', 'tests']) {
      if (!tables.includes(req)) return { ok: false, error: `Missing required table: ${req}` };
    }
    return { ok: true, tables };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    try { testDb?.close(); } catch {}
  }
}

/**
 * Auto-recover primary school.db from school.backup.db if primary is missing or corrupt.
 */
function recoverIfNeeded() {
  ensureDirs();
  const primaryExists = fs.existsSync(PRIMARY_DB) && fs.statSync(PRIMARY_DB).size >= 4096;
  if (!primaryExists) {
    if (fs.existsSync(MIRROR_DB)) {
      const chk = checkSqliteFile(MIRROR_DB);
      if (chk.ok) {
        fs.copyFileSync(MIRROR_DB, PRIMARY_DB);
        console.log('[backup] Primary DB missing — auto-recovered from school.backup.db');
        return true;
      }
    }
    return false;
  }
  const primaryCheck = checkSqliteFile(PRIMARY_DB);
  if (!primaryCheck.ok && fs.existsSync(MIRROR_DB)) {
    const mirrorCheck = checkSqliteFile(MIRROR_DB);
    if (mirrorCheck.ok) {
      const corruptCopy = path.join(DB_PATH, `school.corrupt-${Date.now()}.db`);
      fs.renameSync(PRIMARY_DB, corruptCopy);
      for (const ext of ['-wal', '-shm']) {
        if (fs.existsSync(PRIMARY_DB + ext)) fs.unlinkSync(PRIMARY_DB + ext);
      }
      fs.copyFileSync(MIRROR_DB, PRIMARY_DB);
      console.warn(`[backup] Primary DB was corrupt (${primaryCheck.error}) — restored from school.backup.db (old file saved as ${path.basename(corruptCopy)})`);
      return true;
    }
  }
  return false;
}

async function syncMirror(db) {
  if (!db || backupInProgress) return false;
  ensureDirs();
  backupInProgress = true;
  const tmpPath = MIRROR_DB + '.tmp';
  try {
    await db.backup(tmpPath);
    fs.renameSync(tmpPath, MIRROR_DB);
    lastSyncAt = new Date().toISOString();
    lastSyncError = null;
    return true;
  } catch (e) {
    lastSyncError = e.message;
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    console.error('[backup] Mirror sync failed:', e.message);
    return false;
  } finally {
    backupInProgress = false;
  }
}

function scheduleMirrorSync(db, delayMs = 2500) {
  if (pendingMirrorTimer) clearTimeout(pendingMirrorTimer);
  pendingMirrorTimer = setTimeout(() => {
    pendingMirrorTimer = null;
    syncMirror(db).catch(() => {});
  }, delayMs);
}

function pruneSnapshots() {
  ensureDirs();
  const files = fs.readdirSync(SNAPSHOT_DIR)
    .filter(f => f.endsWith('.db'))
    .map(f => ({ name: f, mtime: fs.statSync(path.join(SNAPSHOT_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  for (const f of files.slice(MAX_SNAPSHOTS)) {
    try { fs.unlinkSync(path.join(SNAPSHOT_DIR, f.name)); } catch {}
  }
}

async function createSnapshot(db, reason = 'manual') {
  ensureDirs();
  await syncMirror(db);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeReason = String(reason).replace(/[^a-z0-9_-]/gi, '').slice(0, 20) || 'manual';
  const fileName = `school-${stamp}-${safeReason}.db`;
  const dest = path.join(SNAPSHOT_DIR, fileName);
  await db.backup(dest);
  pruneSnapshots();
  return { name: fileName, path: dest, size_bytes: fs.statSync(dest).size, created_at: new Date().toISOString() };
}

function listSnapshots() {
  ensureDirs();
  return fs.readdirSync(SNAPSHOT_DIR)
    .filter(f => f.endsWith('.db'))
    .map(f => {
      const full = path.join(SNAPSHOT_DIR, f);
      const st = fs.statSync(full);
      return {
        name: f,
        size_bytes: st.size,
        created_at: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function getDatabaseStats(db) {
  ensureDirs();
  const counts = {};
  for (const t of APP_TABLES) {
    try {
      counts[t] = db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;
    } catch {
      counts[t] = 0;
    }
  }
  const primarySize = fs.existsSync(PRIMARY_DB) ? fs.statSync(PRIMARY_DB).size : 0;
  const walSize = fs.existsSync(PRIMARY_DB + '-wal') ? fs.statSync(PRIMARY_DB + '-wal').size : 0;
  const mirrorExists = fs.existsSync(MIRROR_DB);
  const mirrorStat = mirrorExists ? fs.statSync(MIRROR_DB) : null;
  let integrity = 'unknown';
  try {
    integrity = db.pragma('quick_check', { simple: true });
  } catch (e) {
    integrity = e.message;
  }
  return {
    size_bytes: primarySize + walSize,
    primary_file_bytes: primarySize,
    wal_bytes: walSize,
    integrity,
    mirror: {
      exists: mirrorExists,
      size_bytes: mirrorStat ? mirrorStat.size : 0,
      updated_at: mirrorStat ? mirrorStat.mtime.toISOString() : null,
      last_sync_at: lastSyncAt || (mirrorStat ? mirrorStat.mtime.toISOString() : null),
      last_error: lastSyncError,
    },
    counts,
    snapshots: listSnapshots(),
  };
}

async function restoreFromDbFile(db, sourceDbPath) {
  const chk = checkSqliteFile(sourceDbPath);
  if (!chk.ok) throw new Error(chk.error);

  // Save a safety snapshot of current DB before overwriting
  await createSnapshot(db, 'pre-restore');

  const srcTables = new Set(chk.tables);
  const escaped = sourceDbPath.replace(/'/g, "''");

  db.pragma('foreign_keys = OFF');
  try {
    db.exec(`ATTACH DATABASE '${escaped}' AS restore_src`);
    try {
      db.transaction(() => {
        // Clear in reverse dependency order
        for (const t of [...APP_TABLES].reverse()) {
          if (srcTables.has(t)) db.exec(`DELETE FROM main.${t}`);
        }
        // Copy rows using intersecting columns so older backups restore cleanly into newer schemas
        for (const t of APP_TABLES) {
          if (!srcTables.has(t)) continue;
          const mainCols = db.prepare(`PRAGMA main.table_info(${t})`).all().map(c => c.name);
          const srcCols = new Set(db.prepare(`PRAGMA restore_src.table_info(${t})`).all().map(c => c.name));
          const common = mainCols.filter(c => srcCols.has(c));
          if (!common.length) continue;
          const colList = common.map(c => `"${c}"`).join(', ');
          db.exec(`INSERT INTO main.${t} (${colList}) SELECT ${colList} FROM restore_src.${t}`);
        }
        // Reset sqlite_sequence safely
        if (srcTables.has('sqlite_sequence')) {
          db.exec('DELETE FROM main.sqlite_sequence');
          db.exec('INSERT INTO main.sqlite_sequence (name, seq) SELECT name, seq FROM restore_src.sqlite_sequence');
        }
      })();
    } finally {
      db.exec('DETACH DATABASE restore_src');
    }
  } finally {
    db.pragma('foreign_keys = ON');
  }
  await syncMirror(db);
}

async function restoreFromJson(db, payload) {
  if (!payload || typeof payload !== 'object' || !payload.data || typeof payload.data !== 'object') {
    throw new Error('Invalid JSON backup structure');
  }
  const data = payload.data;
  if (!Array.isArray(data.classes) || !Array.isArray(data.students) || !Array.isArray(data.tests)) {
    throw new Error('JSON backup is missing required academic tables (classes, students, tests)');
  }

  await createSnapshot(db, 'pre-restore');

  // Preserve current user password hashes if JSON backup omitted password_hash
  const existingHashes = {};
  db.prepare('SELECT id, username, password_hash FROM users').all().forEach(u => {
    existingHashes[u.id] = u.password_hash;
    existingHashes['u:' + u.username.toLowerCase()] = u.password_hash;
  });

  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      for (const t of [...APP_TABLES].reverse()) {
        if (Array.isArray(data[t])) db.exec(`DELETE FROM ${t}`);
      }
      for (const t of APP_TABLES) {
        const rows = data[t];
        if (!Array.isArray(rows) || !rows.length) continue;
        const tableCols = new Set(db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name));
        for (const rawRow of rows) {
          const row = { ...rawRow };
          if (t === 'users' && !row.password_hash) {
            row.password_hash = existingHashes[row.id] || existingHashes['u:' + String(row.username || '').toLowerCase()] || '$2b$10$InvalidRestoredPasswordHashPlaceholderrrrrrrrrrrrrr';
          }
          const keys = Object.keys(row).filter(k => tableCols.has(k));
          if (!keys.length) continue;
          const cols = keys.map(k => `"${k}"`).join(', ');
          const ph = keys.map(() => '?').join(', ');
          const vals = keys.map(k => {
            const v = row[k];
            if (v && typeof v === 'object' && v.type === 'Buffer' && Array.isArray(v.data)) return Buffer.from(v.data);
            return v;
          });
          db.prepare(`INSERT OR REPLACE INTO ${t} (${cols}) VALUES (${ph})`).run(...vals);
        }
      }
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
  await syncMirror(db);
}

module.exports = {
  DB_PATH,
  PRIMARY_DB,
  MIRROR_DB,
  SNAPSHOT_DIR,
  recoverIfNeeded,
  syncMirror,
  scheduleMirrorSync,
  createSnapshot,
  listSnapshots,
  getDatabaseStats,
  restoreFromDbFile,
  restoreFromJson,
  checkSqliteFile,
};
