const express = require('express');
const session = require('express-session');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const path = require('path');

const AppSessionStore = require('./db/sessionStore');
const { wrap, audit } = require('./helpers');
const db = require('./db');
const { requireAuth } = require('./middleware');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// CORS configuration (supports Capacitor WebView + Render/web origins)
const extraOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://localhost:4000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4000',
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'ionic://localhost',
  ...extraOrigins,
]);

app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    if (ALLOWED_ORIGINS.has(origin) || /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)) {
      return cb(null, true);
    }
    if (extraOrigins.includes('*')) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));

app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Auto-sync the SQLite backup mirror shortly after any successful data-mutating request (local SQLite mode only)
if (!db.isPg && db.backupManager && db.sqlite) {
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.path.startsWith('/auth/')) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
          db.backupManager.scheduleMirrorSync(db.sqlite);
        }
      });
    }
    next();
  });
}

const isProd = process.env.NODE_ENV === 'production';
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-only-secret-change-in-production';
if (isProd && SESSION_SECRET === 'dev-only-secret-change-in-production') {
  console.warn('[security] WARNING: SESSION_SECRET is not set in production! Set a strong random SESSION_SECRET env var.');
}

const useSecureCookie = process.env.COOKIE_SECURE === 'true' || isProd;

app.use(session({
  store: new AppSessionStore(),
  name: 'sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: useSecureCookie ? 'none' : 'lax',
    secure: useSecureCookie ? true : 'auto',
    maxAge: 1000 * 60 * 60 * 12 // 12h
  }
}));

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});
app.use('/api', apiLimiter);

// Health-check endpoint (for Render & mobile cold-start detection)
app.get('/api/health', async (req, res) => {
  try {
    await db.ping();
    res.json({
      ok: true,
      service: 'career-line-coaching',
      db: db.isPg ? 'postgresql' : 'sqlite',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[health] DB ping failed:', err.message);
    res.status(503).json({ ok: false, error: 'Database unavailable' });
  }
});

// ---- Auth routes ----
app.post('/api/auth/login', authLimiter, wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const user = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', String(username).trim());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }
  if (!user.is_active) return res.status(403).json({ error: 'Account is deactivated' });
  req.session.userId = user.id;
  audit(user.id, 'login', 'user', user.id, { username: user.username });
  res.json({
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      can_create_tests: !!user.can_create_tests,
      can_export: !!user.can_export,
      can_edit_marks: !!user.can_edit_marks
    }
  });
}));

app.post('/api/auth/logout', (req, res) => {
  if (req.session?.userId) audit(req.session.userId, 'logout', 'user', req.session.userId);
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const u = req.user;
  res.json({
    user: {
      id: u.id,
      username: u.username,
      full_name: u.full_name,
      role: u.role,
      can_create_tests: !!u.can_create_tests,
      can_export: !!u.can_export,
      can_edit_marks: !!u.can_edit_marks
    }
  });
});

app.post('/api/auth/change-password', authLimiter, requireAuth, wrap(async (req, res) => {
  const { current, next } = req.body || {};
  if (!current || !next || String(next).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  const user = await db.get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!bcrypt.compareSync(String(current), user.password_hash)) return res.status(401).json({ error: 'Current password is incorrect' });
  await db.run(
    'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    bcrypt.hashSync(String(next), 10),
    user.id
  );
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
  if (!res.headersSent) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = { app };
