const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware');
const { wrap, accessibleClassIds } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const ids = accessibleClassIds(req.user);
  if (!ids.length) {
    return res.json({ stats: null, recent_tests: [], upcoming_tests: [], recent_activity: [], performance: { class_averages: [], test_averages: [], attendance_trend: [] } });
  }
  const ph = ids.map(() => '?').join(',');

  const stats = {
    active_students: db.prepare(`SELECT COUNT(DISTINCT s.id) c FROM students s
      JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
      WHERE s.status='active' AND e.class_id IN (${ph})`).get(...ids).c,
    total_classes: db.prepare(`SELECT COUNT(*) c FROM classes WHERE status='active' AND id IN (${ph})`).get(...ids).c,
    total_teachers: db.prepare('SELECT COUNT(*) c FROM users WHERE role=? AND is_active=1').get('teacher').c,
    total_tests: db.prepare(`SELECT COUNT(DISTINCT t.id) c FROM tests t JOIN test_classes tc ON tc.test_id = t.id
      WHERE tc.class_id IN (${ph})`).get(...ids).c,
    total_appearances: db.prepare(`SELECT COUNT(DISTINCT a.test_id || '-' || a.student_id) c FROM test_attendance a
      JOIN test_classes tc ON tc.test_id = a.test_id WHERE tc.class_id IN (${ph})`).get(...ids).c,
    overall_attendance: null,
    overall_avg_marks: null
  };
  const att = db.prepare(`SELECT SUM(CASE WHEN a.status!='absent' THEN 1 ELSE 0 END) p, COUNT(*) t
    FROM test_attendance a JOIN test_classes tc ON tc.test_id = a.test_id
    WHERE tc.class_id IN (${ph})`).get(...ids);
  if (att.t > 0) stats.overall_attendance = Math.round(att.p * 10000 / att.t) / 100;
  const avg = db.prepare(`SELECT AVG(m.marks_obtained * 100.0 / t.max_marks) a FROM test_marks m
    JOIN tests t ON t.id = m.test_id JOIN test_classes tc ON tc.test_id = t.id
    WHERE tc.class_id IN (${ph})`).get(...ids);
  if (avg.a !== null) stats.overall_avg_marks = Math.round(avg.a * 100) / 100;

  const recent_tests = db.prepare(`
    SELECT t.id, t.test_code, t.name, t.subject, t.test_date, t.max_marks, t.status,
      (SELECT GROUP_CONCAT(c.name, ', ') FROM test_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.test_id = t.id) AS classes,
      (SELECT COUNT(*) FROM test_attendance a WHERE a.test_id = t.id) AS appeared
    FROM tests t JOIN test_classes tc ON tc.test_id = t.id
    WHERE tc.class_id IN (${ph})
    GROUP BY t.id ORDER BY t.test_date DESC, t.id DESC LIMIT 5`).all(...ids);
  const upcoming_tests = db.prepare(`
    SELECT DISTINCT t.id, t.test_code, t.name, t.subject, t.test_date, t.max_marks,
      (SELECT GROUP_CONCAT(c.name, ', ') FROM test_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.test_id = t.id) AS classes
    FROM tests t JOIN test_classes tc ON tc.test_id = t.id
    WHERE tc.class_id IN (${ph}) AND t.status = 'scheduled' AND t.test_date >= date('now')
    ORDER BY t.test_date LIMIT 5`).all(...ids);

  const recent_activity = db.prepare(`
    SELECT l.action, l.entity_type, l.entity_id, l.details, l.created_at, u.full_name
    FROM audit_logs l LEFT JOIN users u ON u.id = l.user_id
    WHERE l.action LIKE 'student.%' OR l.action LIKE 'marks.%' OR l.action LIKE 'attendance.%'
    ORDER BY l.id DESC LIMIT 10`).all();

  const class_averages = db.prepare(`
    SELECT c.name || CASE WHEN c.section != '' THEN ' (' || c.section || ')' ELSE '' END AS class_name,
      ROUND(AVG(m.marks_obtained * 100.0 / t.max_marks), 2) AS avg_percentage
    FROM test_marks m
    JOIN tests t ON t.id = m.test_id
    JOIN test_classes tc ON tc.test_id = t.id
    JOIN classes c ON c.id = tc.class_id
    WHERE tc.class_id IN (${ph})
    GROUP BY tc.class_id ORDER BY c.name`).all(...ids);

  const test_averages = db.prepare(`
    SELECT t.name, t.test_date, ROUND(AVG(m.marks_obtained * 100.0 / t.max_marks), 2) AS avg_percentage
    FROM test_marks m JOIN tests t ON t.id = m.test_id
    JOIN test_classes tc ON tc.test_id = t.id
    WHERE tc.class_id IN (${ph})
    GROUP BY t.id ORDER BY t.test_date, t.id LIMIT 20`).all(...ids);

  const attendance_trend = db.prepare(`
    SELECT t.test_date, ROUND(SUM(CASE WHEN a.status != 'absent' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 2) AS pct
    FROM test_attendance a
    JOIN tests t ON t.id = a.test_id
    JOIN test_classes tc ON tc.test_id = t.id
    WHERE tc.class_id IN (${ph})
    GROUP BY t.id ORDER BY t.test_date, t.id LIMIT 20`).all(...ids);

  res.json({
    stats, recent_tests, upcoming_tests, recent_activity,
    performance: { class_averages, test_averages, attendance_trend }
  });
}));

module.exports = router;
