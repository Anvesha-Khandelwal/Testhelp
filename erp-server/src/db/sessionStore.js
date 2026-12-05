// Minimal synchronous SQLite session store for express-session, extends EventEmitter
const { EventEmitter } = require('events');
const session = require('express-session');
const Store = session.Store;

// Use the shared school.db instance; sessions table is in schema.sql
const db = require('./index');

class SQLiteSessionStore extends Store {
  constructor(options) {
    super(options);
    // expire sessions every hour
    setInterval(() => {
      try { db.prepare('DELETE FROM sessions WHERE expired IS NOT NULL AND expired <= ?').run(Date.now()); } catch {}
    }, 3600 * 1000).unref();
    this.emit('connect');
  }

  get(sid, callback) {
    try {
      const row = db.prepare('SELECT sess FROM sessions WHERE sid = ? AND (expired IS NULL OR expired > ?)').get(sid, Date.now());
      callback(null, row ? JSON.parse(row.sess) : null);
    } catch (e) { callback(e); }
  }

  set(sid, session, callback) {
    try {
      const ttl = session.cookie?.maxAge ?? 12 * 3600 * 1000;
      db.prepare('INSERT INTO sessions (sid, sess, expired) VALUES (?,?,?) ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expired = excluded.expired')
        .run(sid, JSON.stringify(session), Date.now() + ttl);
      callback(null);
    } catch (e) { callback(e); }
  }

  destroy(sid, callback) {
    try {
      db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      callback && callback(null);
    } catch (e) { callback && callback(e); }
  }

  touch(sid, session, callback) {
    try {
      const ttl = session.cookie?.maxAge ?? 12 * 3600 * 1000;
      db.prepare('UPDATE sessions SET expired = ? WHERE sid = ?').run(Date.now() + ttl, sid);
      callback && callback(null);
    } catch (e) { callback && callback(e); }
  }
}

module.exports = SQLiteSessionStore;
