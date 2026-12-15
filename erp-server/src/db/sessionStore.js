const session = require('express-session');
const Store = session.Store;
const db = require('./index');

class AppSessionStore extends Store {
  constructor(options) {
    super(options);
    // Prune expired sessions every hour
    setInterval(() => {
      db.run('DELETE FROM sessions WHERE expired IS NOT NULL AND expired <= ?', Date.now()).catch(() => {});
    }, 3600 * 1000).unref();
    this.emit('connect');
  }

  get(sid, callback) {
    db.get('SELECT sess FROM sessions WHERE sid = ? AND (expired IS NULL OR expired > ?)', sid, Date.now())
      .then(row => callback(null, row ? JSON.parse(row.sess) : null))
      .catch(e => callback(e));
  }

  set(sid, sess, callback) {
    const ttl = sess.cookie?.maxAge ?? 12 * 3600 * 1000;
    db.run(
      'INSERT INTO sessions (sid, sess, expired) VALUES (?,?,?) ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expired = excluded.expired',
      sid, JSON.stringify(sess), Date.now() + ttl
    )
      .then(() => callback(null))
      .catch(e => callback(e));
  }

  destroy(sid, callback) {
    db.run('DELETE FROM sessions WHERE sid = ?', sid)
      .then(() => callback && callback(null))
      .catch(e => callback && callback(e));
  }

  touch(sid, sess, callback) {
    const ttl = sess.cookie?.maxAge ?? 12 * 3600 * 1000;
    db.run('UPDATE sessions SET expired = ? WHERE sid = ?', Date.now() + ttl, sid)
      .then(() => callback && callback(null))
      .catch(e => callback && callback(e));
  }
}

module.exports = AppSessionStore;
