const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware');
const { wrap, accessibleClassIds, agg } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const ids = await accessibleClassIds(req.user);
  if (!ids.length) {
    return res.json({ stats: null, recent_tests: [], upcoming_tests: [], recent_activity: [], performance: { class_averages: [], test_averages: [], attendance_trend: [] } });
  }
  const ph = ids.map(() => '?').join(',');
  const todayExpr = db.isPg ? "TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD')" : "date('now')";

  const [
    activeStudentsRow,
    totalClassesRow,
    totalTeachersRow,
    totalTestsRow,
    totalAppearancesRow,
    att,
    avg,
    recent_tests,
    upcoming_tests,
    recent_activity,
    class_averages,
    test_averages,
    attendance_trend
  ] = await Promise.all([
    db.get(`SELECT COUNT(DISTINCT s.id) AS c FROM students s
      JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
      WHERE s.status='active' AND e.class_id IN (${ph})`, ...ids),
    db.get(`SELECT COUNT(*) AS c FROM classes WHERE status='active' AND id IN (${ph})`, ...ids),
    db.get('SELECT COUNT(*) AS c FROM users WHERE role=? AND is_active=1', 'teacher'),
    db.get(`SELECT COUNT(DISTINCT t.id) AS c FROM tests t JOIN test_classes tc ON tc.test_id = t.id
      WHERE tc.class_id IN (${ph})`, ...ids),
    db.get(`SELECT COUNT(DISTINCT (a.test_id || '-' || a.student_id)) AS c FROM test_attendance a
      JOIN test_classes tc ON tc.test_id = a.test_id WHERE tc.class_id IN (${ph})`, ...ids),
    db.get(`SELECT SUM(CASE WHEN a.status!='absent' THEN 1 ELSE 0 END) AS p, COUNT(*) AS t
      FROM test_attendance a JOIN test_classes tc ON tc.test_id = a.test_id
      WHERE tc.class_id IN (${ph})`, ...ids),
    db.get(`SELECT AVG(m.marks_obtained * 100.0 / t.max_marks) AS a FROM test_marks m
      JOIN tests t ON t.id = m.test_id JOIN test_classes tc ON tc.test_id = t.id
      WHERE tc.class_id IN (${ph})`, ...ids),
    db.all(`
      SELECT t.id, t.test_code, t.name, t.subject, t.test_date, t.max_marks, t.status,
        (SELECT ${agg('c.name', ', ')} FROM test_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.test_id = t.id) AS classes,
        (SELECT COUNT(*) FROM test_attendance a WHERE a.test_id = t.id) AS appeared
      FROM tests t JOIN test_classes tc ON tc.test_id = t.id
      WHERE tc.class_id IN (${ph})
      GROUP BY t.id ORDER BY t.test_date DESC, t.id DESC LIMIT 5`, ...ids),
    db.all(`
      SELECT DISTINCT t.id, t.test_code, t.name, t.subject, t.test_date, t.max_marks,
        (SELECT ${agg('c.name', ', ')} FROM test_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.test_id = t.id) AS classes
      FROM tests t JOIN test_classes tc ON tc.test_id = t.id
      WHERE tc.class_id IN (${ph}) AND t.status = 'scheduled' AND t.test_date >= ${todayExpr}
      ORDER BY t.test_date LIMIT 5`, ...ids),
    db.all(`
      SELECT l.action, l.entity_type, l.entity_id, l.details, l.created_at, u.full_name
      FROM audit_logs l LEFT JOIN users u ON u.id = l.user_id
      WHERE l.action LIKE 'student.%' OR l.action LIKE 'marks.%' OR l.action LIKE 'attendance.%'
      ORDER BY l.id DESC LIMIT 10`),
    db.all(`
      SELECT c.name || CASE WHEN c.section != '' THEN ' (' || c.section || ')' ELSE '' END AS class_name,
        ROUND((AVG(m.marks_obtained * 100.0 / t.max_marks))::numeric, 2) AS avg_percentage
      FROM test_marks m
      JOIN tests t ON t.id = m.test_id
      JOIN test_classes tc ON tc.test_id = t.id
      JOIN classes c ON c.id = tc.class_id
      WHERE tc.class_id IN (${ph})
      GROUP BY tc.class_id, c.name, c.section ORDER BY c.name`.replace(/::numeric/g, db.isPg ? '::numeric' : ''), ...ids),
    db.all(`
      SELECT t.name, t.test_date, ROUND((AVG(m.marks_obtained * 100.0 / t.max_marks))::numeric, 2) AS avg_percentage
      FROM test_marks m JOIN tests t ON t.id = m.test_id
      JOIN test_classes tc ON tc.test_id = t.id
      WHERE tc.class_id IN (${ph})
      GROUP BY t.id, t.name, t.test_date ORDER BY t.test_date, t.id LIMIT 20`.replace(/::numeric/g, db.isPg ? '::numeric' : ''), ...ids),
    db.all(`
      SELECT t.test_date, ROUND((SUM(CASE WHEN a.status != 'absent' THEN 1 ELSE 0 END) * 100.0 / COUNT(*))::numeric, 2) AS pct
      FROM test_attendance a
      JOIN tests t ON t.id = a.test_id
      JOIN test_classes tc ON tc.test_id = t.id
      WHERE tc.class_id IN (${ph})
      GROUP BY t.id, t.test_date ORDER BY t.test_date, t.id LIMIT 20`.replace(/::numeric/g, db.isPg ? '::numeric' : ''), ...ids),
  ]);

  const attTotal = Number(att?.t || 0);
  const attPresent = Number(att?.p || 0);
  const stats = {
    active_students: Number(activeStudentsRow.c),
    total_classes: Number(totalClassesRow.c),
    total_teachers: Number(totalTeachersRow.c),
    total_tests: Number(totalTestsRow.c),
    total_appearances: Number(totalAppearancesRow.c),
    overall_attendance: attTotal > 0 ? Math.round(attPresent * 10000 / attTotal) / 100 : null,
    overall_avg_marks: avg?.a !== null && avg?.a !== undefined ? Math.round(Number(avg.a) * 100) / 100 : null
  };

  res.json({
    stats,
    recent_tests,
    upcoming_tests,
    recent_activity,
    performance: {
      class_averages: class_averages.map(r => ({ ...r, avg_percentage: Number(r.avg_percentage) })),
      test_averages: test_averages.map(r => ({ ...r, avg_percentage: Number(r.avg_percentage) })),
      attendance_trend: attendance_trend.map(r => ({ ...r, pct: Number(r.pct) })),
    }
  });
}));

module.exports = router;
