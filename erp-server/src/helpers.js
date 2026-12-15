const db = require('./db');

function audit(userId, action, entityType, entityId, details) {
  db.run(
    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?,?,?,?,?)',
    userId || null,
    action,
    entityType || '',
    entityId || null,
    details ? JSON.stringify(details) : ''
  ).catch(e => console.error('audit failed', e.message));
}

// Classes a teacher may access. Admins see all.
async function accessibleClassIds(user) {
  if (user.role === 'admin') {
    const rows = await db.all('SELECT id FROM classes');
    return rows.map(r => r.id);
  }
  const rows = await db.all(
    'SELECT class_id FROM teacher_class_assignments WHERE teacher_id = ?',
    user.id
  );
  return rows.map(r => r.class_id);
}

async function canAccessClass(user, classId) {
  if (user.role === 'admin') return true;
  const row = await db.get(
    'SELECT 1 AS ok FROM teacher_class_assignments WHERE teacher_id = ? AND class_id = ?',
    user.id,
    classId
  );
  return Boolean(row);
}

async function nextTestCode() {
  const row = await db.get(
    "SELECT test_code FROM tests WHERE test_code LIKE 'T-%' ORDER BY CAST(SUBSTR(test_code,3) AS INTEGER) DESC LIMIT 1"
  );
  const n = row ? parseInt(row.test_code.slice(2), 10) + 1 : 1;
  return 'T-' + String(n).padStart(4, '0');
}

// Cross-DB string aggregation helper (SQLite GROUP_CONCAT vs PostgreSQL STRING_AGG)
function agg(expr, sep = ', ') {
  return db.isPg
    ? `STRING_AGG((${expr})::text, '${sep}')`
    : `GROUP_CONCAT(${expr}, '${sep}')`;
}

const wrap = fn => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(async e => {
    console.error(e);
    const msg = String(e.message || '');
    if (msg.includes('UNIQUE constraint failed') || e.code === '23505') {
      return res.status(409).json({ error: 'Duplicate record: ' + msg });
    }
    if (msg.startsWith('MARKS_FOR_ABSENT')) {
      const sid = msg.split(' ')[1];
      const s = await db.get('SELECT name FROM students WHERE id = ?', sid).catch(() => null);
      return res.status(400).json({
        error: `Marks cannot be entered for absent student ${s ? s.name : sid}. Ask an authorized user to record a score explicitly.`
      });
    }
    if (msg.startsWith('INVALID_MARKS')) {
      return res.status(400).json({ error: 'Invalid marks: ' + msg.slice('INVALID_MARKS:'.length) });
    }
    if (msg.includes('marks exceed test maximum')) {
      return res.status(400).json({ error: msg });
    }
    if (!res.headersSent) {
      res.status(500).json({ error: 'Server error' });
    }
  });
};

module.exports = { audit, accessibleClassIds, canAccessClass, nextTestCode, agg, wrap, db };
