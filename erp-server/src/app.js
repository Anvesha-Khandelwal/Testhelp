const express = require('express');
const session = require('express-session');
const SQLiteStore = require('./db/sessionStore');

const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const path = require('path');
const { wrap, audit } = require('./helpers');
const db = require('./db');
const backupManager = require('./db/backupManager');
const { requireAuth } = require('./middleware');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Auto-sync the backup mirror database shortly after any successful data-mutating request
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.path.startsWith('/auth/')) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        backupManager.scheduleMirrorSync(db);
      }
    });
  }
  next();
});

const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-only-secret-change-in-production';

app.use(session({
  store: new SQLiteStore(),
  name: 'sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true' ? true : 'auto',
    maxAge: 1000 * 60 * 60 * 12 // 12h
  }
}));

// ---- Route modules ----

// ---- Auth routes ----
app.post('/api/auth/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username).trim());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }
  if (!user.is_active) return res.status(403).json({ error: 'Account is deactivated' });
  req.session.userId = user.id;
  audit(user.id, 'login', 'user', user.id, { username: user.username });
  res.json({ user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role, can_create_tests: !!user.can_create_tests, can_export: !!user.can_export, can_edit_marks: !!user.can_edit_marks } });
}));

app.post('/api/auth/logout', (req, res) => {
  if (req.session?.userId) audit(req.session.userId, 'logout', 'user', req.session.userId);
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const u = req.user;
  res.json({ user: { id: u.id, username: u.username, full_name: u.full_name, role: u.role, can_create_tests: !!u.can_create_tests, can_export: !!u.can_export, can_edit_marks: !!u.can_edit_marks } });
});

app.post('/api/auth/change-password', requireAuth, wrap(async (req, res) => {
  const { current, next } = req.body || {};
  if (!current || !next || String(next).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(String(current), user.password_hash)) return res.status(401).json({ error: 'Current password is incorrect' });
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?")
    .run(bcrypt.hashSync(String(next), 10), user.id);
  audit(user.id, 'password.change', 'user', user.id);
  res.json({ ok: true });
}));

// ---- Route modules ----
app.use('/api/users', require('./routes/users'));
app.use('/api/classes', require('./routes/classes'));
app.use('/api/students', require('./routes/students'));
app.use('/api/tests', require('./routes/tests'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/org', require('./routes/org'));
app.use('/api/backup', require('./routes/backup'));
app.use('/api/question-papers', require('./routes/questionPapers'));

// Serve built frontend (single-server deployment)
const distPath = path.join(__dirname, '../../erp-client/dist');
if (require('fs').existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(distPath, 'index.html')));
}

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

module.exports = { app };
