const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DATABASE_URL = process.env.DATABASE_URL || '';
const isPg = Boolean(DATABASE_URL && DATABASE_URL.trim().length > 0);

// Convert SQLite-style '?' placeholders to PostgreSQL '$1, $2, ...' outside string literals
function toPgParams(sql) {
  let out = '';
  let idx = 0;
  let inQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inQuote = !inQuote;
      out += ch;
    } else if (ch === '?' && !inQuote) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

// Tables without an 'id' column (composite PK or text PK)
const NO_ID_TABLES = new Set(['test_classes', 'sessions']);

function maybeAddReturningId(sql) {
  const trimmed = sql.trim().replace(/;+$/, '');
  if (!/^INSERT\s+INTO\s+/i.test(trimmed)) return trimmed;
  if (/\bRETURNING\b/i.test(trimmed)) return trimmed;
  const m = trimmed.match(/^INSERT\s+INTO\s+([a-zA-Z_][a-zA-Z0-9_]*)/i);
  if (!m || NO_ID_TABLES.has(m[1].toLowerCase())) return trimmed;
  // ON CONFLICT DO NOTHING may return 0 rows, which is fine with RETURNING id
  return `${trimmed} RETURNING id`;
}

let adapter;

if (isPg) {
  const { Pool } = require('pg');
  const isLocal = DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1');
  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  });

  pool.on('error', (err) => {
    console.error('[pg] Unexpected pool error:', err.message);
  });

  function makeExecutor(client) {
    return {
      isPg: true,
      async get(sql, ...params) {
        const res = await client.query(toPgParams(sql), params);
        return res.rows[0] || undefined;
      },
      async all(sql, ...params) {
        const res = await client.query(toPgParams(sql), params);
        return res.rows;
      },
      async run(sql, ...params) {
        const finalSql = maybeAddReturningId(toPgParams(sql));
        const res = await client.query(finalSql, params);
        return {
          changes: res.rowCount || 0,
          lastInsertRowid: res.rows?.[0]?.id ?? null,
        };
      },
      async exec(sql) {
        await client.query(sql);
      },
    };
  }

  const rootExec = makeExecutor(pool);

  adapter = {
    isPg: true,
    pool,
    ...rootExec,
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(makeExecutor(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try { await client.query('ROLLBACK'); } catch {}
        throw err;
      } finally {
        client.release();
      }
    },
    async init() {
      const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.pg.sql'), 'utf8');
      await pool.query(schemaSql);
      await bootstrap(adapter);
      console.log('[db] Connected to PostgreSQL');
    },
    async ping() {
      await pool.query('SELECT 1');
    },
    async close() {
      await pool.end();
    },
  };
} else {
  const Database = require('better-sqlite3');
  const backupManager = require('./backupManager');

  fs.mkdirSync(backupManager.DB_PATH, { recursive: true });
  backupManager.recoverIfNeeded();

  const sqliteDb = new Database(backupManager.PRIMARY_DB);
  sqliteDb.pragma('journal_mode = WAL');
  sqliteDb.pragma('foreign_keys = ON');
  sqliteDb.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

  const sqliteExec = {
    isPg: false,
    async get(sql, ...params) {
      return sqliteDb.prepare(sql).get(...params);
    },
    async all(sql, ...params) {
      return sqliteDb.prepare(sql).all(...params);
    },
    async run(sql, ...params) {
      const info = sqliteDb.prepare(sql).run(...params);
      return { changes: info.changes, lastInsertRowid: info.lastInsertRowid };
    },
    async exec(sql) {
      sqliteDb.exec(sql);
    },
  };

  adapter = {
    isPg: false,
    sqlite: sqliteDb,
    backupManager,
    ...sqliteExec,
    async tx(fn) {
      sqliteDb.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(sqliteExec);
        sqliteDb.exec('COMMIT');
        return result;
      } catch (err) {
        try { sqliteDb.exec('ROLLBACK'); } catch {}
        throw err;
      }
    },
    async init() {
      await bootstrap(adapter);
      backupManager.syncMirror(sqliteDb).catch(() => {});
      const periodicTimer = setInterval(() => {
        backupManager.createSnapshot(sqliteDb, 'auto').catch(() => {});
      }, 6 * 60 * 60 * 1000);
      periodicTimer.unref();
      console.log('[db] Connected to SQLite:', backupManager.PRIMARY_DB);
    },
    async ping() {
      sqliteDb.prepare('SELECT 1').get();
    },
    async close() {
      try { await backupManager.syncMirror(sqliteDb); } catch {}
      sqliteDb.close();
    },
  };
}

async function bootstrap(db) {
  const org = await db.get('SELECT id FROM organizations LIMIT 1');
  if (!org) {
    await db.run('INSERT INTO organizations (name) VALUES (?)', 'Career Line Coaching');
  }
  const admin = await db.get("SELECT id FROM users WHERE role='admin' LIMIT 1");
  if (!admin) {
    const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'Admin@123', 10);
    await db.run(
      'INSERT INTO users (username, password_hash, full_name, role) VALUES (?,?,?,?)',
      'admin', hash, 'Administrator', 'admin'
    );
    console.log('[bootstrap] Default admin created: username "admin" (change password after first login)');
  }
}

module.exports = adapter;
