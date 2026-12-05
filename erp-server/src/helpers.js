const db = require('./db');

function audit(userId, action, entityType, entityId, details) {
  try {
    db.prepare(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?,?,?,?,?)'
    ).run(userId || null, action, entityType || '', entityId || null,
      details ? JSON.stringify(details) : '');
  } catch (e) { console.error('audit failed', e.message); }
}

// Classes a teacher may access. Admins see all.
function accessibleClassIds(user) {
  if (user.role === 'admin') {
    return db.prepare('SELECT id FROM classes').all().map(r => r.id);
  }
  return db.prepare(
    'SELECT class_id FROM teacher_class_assignments WHERE teacher_id = ?'
  ).all(user.id).map(r => r.class_id);
}

function canAccessClass(user, classId) {
  if (user.role === 'admin') return true;
  return !!db.prepare(
    'SELECT 1 FROM teacher_class_assignments WHERE teacher_id = ? AND class_id = ?'
  ).get(user.id, classId);
}

function nextTestCode() {
  const row = db.prepare(
    "SELECT test_code FROM tests WHERE test_code LIKE 'T-%' ORDER BY CAST(SUBSTR(test_code,3) AS INTEGER) DESC LIMIT 1"
  ).get();
  const n = row ? parseInt(row.test_code.slice(2), 10) + 1 : 1;
  return 'T-' + String(n).padStart(4, '0');
}

const wrap = fn => (req, res) => {
  Promise.resolve(fn(req, res)).catch(e => {
    console.error(e);
    if (String(e.message).includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'Duplicate record: ' + e.message });
    }
    if (String(e.message).startsWith('MARKS_FOR_ABSENT')) {
      const sid = String(e.message).split(' ')[1];
      const s = db.prepare('SELECT name FROM students WHERE id = ?').get(sid);
      return res.status(400).json({ error: `Marks cannot be entered for absent student ${s ? s.name : sid}. Ask an authorized user to record a score explicitly.` });
    }
    if (String(e.message).startsWith('INVALID_MARKS')) {
      return res.status(400).json({ error: 'Invalid marks: ' + e.message.slice('INVALID_MARKS:'.length) });
    }
    if (String(e.message).includes('marks exceed test maximum')) {
      return res.status(400).json({ error: e.message });
    }
    res.status(500).json({ error: 'Server error' });
  });
};

module.exports = { audit, accessibleClassIds, canAccessClass, nextTestCode, wrap, db };
