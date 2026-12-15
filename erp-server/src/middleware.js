const db = require('./db');

// ---- Auth & RBAC middleware ----
async function requireAuth(req, res, next) {
  try {
    if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
    req.user = await db.get(
      'SELECT id, username, full_name, role, is_active, can_create_tests, can_export, can_edit_marks FROM users WHERE id = ?',
      req.session.userId
    );
    if (!req.user || !req.user.is_active) {
      req.session.destroy(() => {});
      return res.status(401).json({ error: 'Account disabled' });
    }
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role' });
    }
    next();
  };
}

function requirePerm(perm) {
  return (req, res, next) => {
    if (req.user?.role === 'admin' || req.user?.[perm]) return next();
    return res.status(403).json({ error: 'Forbidden: permission not granted' });
  };
}

module.exports = { requireAuth, requireRole, requirePerm };
