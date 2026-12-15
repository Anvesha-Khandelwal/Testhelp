const express = require('express');
const db = require('../db');
const { requireAuth, requireRole, requirePerm } = require('../middleware');
const { audit, wrap, canAccessClass, accessibleClassIds, nextTestCode } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

// ---- List tests visible to user ----
router.get('/', wrap(async (req, res) => {
  const { q = '', class_id = '', subject = '', status = '', date = '', page = '1', per_page = '50' } = req.query;
  const allowed = accessibleClassIds(req.user);
  if (!allowed.length) return res.json({ tests: [], total: 0, page: 1, pages: 1 });
  const params = [];
  const where = ['1=1'];
  where.push('tc.class_id IN (' + allowed.map(() => '?').join(',') + ')');
  params.push(...allowed);
  if (class_id) { where.push('tc.class_id = ?'); params.push(Number(class_id)); }
  if (subject) { where.push('t.subject = ?'); params.push(subject); }
  if (status) { where.push('t.status = ?'); params.push(status); }
  if (date) { where.push('t.test_date = ?'); params.push(date); }
  if (q) { const like = `%${q}%`; where.push('(t.name LIKE ? OR t.test_code LIKE ? OR t.subject LIKE ?)'); params.push(like, like, like); }

  const base = `FROM tests t JOIN test_classes tc ON tc.test_id = t.id WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(DISTINCT t.id) c ${base}`).get(...params).c;
  const perPage = Math.min(Math.max(Number(per_page) || 50, 1), 200);
  const pages = Math.max(1, Math.ceil(total / perPage));
  const pageNum = Math.min(Math.max(Number(page) || 1, 1), pages);
  const rows = db.prepare(`
    SELECT DISTINCT t.*,
      (SELECT GROUP_CONCAT(c2.name || CASE WHEN c2.section != '' THEN ' (' || c2.section || ')' ELSE '' END, ', ')
        FROM test_classes tc2 JOIN classes c2 ON c2.id = tc2.class_id WHERE tc2.test_id = t.id) AS classes,
      (SELECT GROUP_CONCAT(tc2.class_id) FROM test_classes tc2 WHERE tc2.test_id = t.id) AS class_id_list
    ${base} ORDER BY t.test_date DESC, t.id DESC LIMIT ? OFFSET ?`).all(...params, perPage, (pageNum - 1) * perPage);
  // appearance counts
  const ids = rows.map(r => r.id);
  let counts = {};
  if (ids.length) {
    const ph = ids.map(() => '?').join(',');
    db.prepare(`SELECT test_id, COUNT(*) c FROM test_attendance WHERE test_id IN (${ph}) GROUP BY test_id`)
      .all(...ids).forEach(r => counts[r.test_id] = r.c);
    const pres = {};
    db.prepare(`SELECT test_id, SUM(CASE WHEN status='present' THEN 1 ELSE 0 END) p FROM test_attendance WHERE test_id IN (${ph}) GROUP BY test_id`)
      .all(...ids).forEach(r => pres[r.test_id] = r.p);
    const papers = {};
    db.prepare(`SELECT test_id, COUNT(*) c FROM question_papers WHERE test_id IN (${ph}) GROUP BY test_id`)
      .all(...ids).forEach(r => papers[r.test_id] = r.c);
    rows.forEach(r => { r.appeared = counts[r.id] || 0; r.present = pres[r.id] || 0; r.paper_count = papers[r.id] || 0; });
  }
  res.json({ tests: rows, total, page: pageNum, pages });
}));

// ---- Create test (admin, or teacher with permission) ----
router.post('/', requirePerm('can_create_tests'), wrap(async (req, res) => {
  const b = req.body || {};
  const classIds = Array.isArray(b.class_ids) ? [...new Set(b.class_ids.map(Number))] : [];
  if (!b.name || !b.subject || !b.test_date || !b.max_marks) {
    return res.status(400).json({ error: 'Name, subject, date and maximum marks are required' });
  }
  if (!classIds.length) return res.status(400).json({ error: 'Select at least one class' });
  for (const cid of classIds) {
    if (!canAccessClass(req.user, cid)) return res.status(403).json({ error: 'No access to one of the selected classes' });
  }
  const max = Number(b.max_marks), pass = Number(b.pass_marks ?? 0);
  if (!(max > 0)) return res.status(400).json({ error: 'Maximum marks must be positive' });
  if (!(pass >= 0 && pass <= max)) return res.status(400).json({ error: 'Passing marks must be between 0 and maximum marks' });

  // duplicate check: same name+date+classes
  const dup = db.prepare(`SELECT t.id, t.name FROM tests t
    WHERE t.name = ? AND t.test_date = ? AND t.subject = ?
    AND EXISTS (SELECT 1 FROM test_classes tc WHERE tc.test_id = t.id AND tc.class_id IN (${classIds.map(() => '?').join(',')}))
    LIMIT 1`).get(String(b.name).trim(), b.test_date, b.subject, ...classIds);
  if (dup) return res.status(409).json({ error: `A test with this name, date and subject already exists for one of these classes (code ${db.prepare('SELECT test_code FROM tests WHERE id=?').get(dup.id).test_code})` });

  const testId = db.transaction(() => {
    const info = db.prepare(`INSERT INTO tests (test_code, name, subject, test_date, max_marks, pass_marks, description, status, created_by)
      VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(nextTestCode(), String(b.name).trim(), String(b.subject).trim(), b.test_date, max, pass,
        b.description || '', 'scheduled', req.user.id);
    const ins = db.prepare('INSERT INTO test_classes (test_id, class_id) VALUES (?,?)');
    classIds.forEach(cid => ins.run(info.lastInsertRowid, cid));
    return info.lastInsertRowid;
  })();
  audit(req.user.id, 'test.create', 'test', testId, { name: b.name, class_ids: classIds });
  res.json({ id: testId });
}));

// ---- Get one test ----
router.get('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = db.prepare('SELECT * FROM tests WHERE id = ?').get(id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  const cls = db.prepare(`SELECT c.id, c.name, c.section FROM test_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.test_id = ?`).all(id);
  if (!cls.some(c => canAccessClass(req.user, c.id))) return res.status(403).json({ error: 'No access to this test' });
  t.classes = cls;
  res.json({ test: t });
}));

// ---- Update test ----
router.put('/:id', requirePerm('can_create_tests'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = db.prepare('SELECT * FROM tests WHERE id = ?').get(id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  const b = req.body || {};
  if (b.max_marks) {
    const highest = db.prepare('SELECT MAX(marks_obtained) m FROM test_marks WHERE test_id = ?').get(id).m;
    if (highest !== null && Number(b.max_marks) < highest) {
      return res.status(400).json({ error: `Maximum marks cannot be below already-entered marks (highest: ${highest})` });
    }
  }
  const classIds = Array.isArray(b.class_ids) ? [...new Set(b.class_ids.map(Number))] : null;
  if (classIds !== null) {
    if (!classIds.length) return res.status(400).json({ error: 'Select at least one class' });
    for (const cid of classIds) {
      if (!canAccessClass(req.user, cid)) return res.status(403).json({ error: 'No access to one of the selected classes' });
    }
  }
  db.transaction(() => {
    db.prepare(`UPDATE tests SET name = COALESCE(?, name), subject = COALESCE(?, subject),
      test_date = COALESCE(?, test_date), max_marks = COALESCE(?, max_marks), pass_marks = COALESCE(?, pass_marks),
      description = COALESCE(?, description), status = COALESCE(?, status), updated_at = datetime('now')
      WHERE id = ?`).run(b.name ?? null, b.subject ?? null, b.test_date ?? null,
        b.max_marks !== undefined ? Number(b.max_marks) : null,
        b.pass_marks !== undefined ? Number(b.pass_marks) : null,
        b.description ?? null, b.status ?? null, id);
    if (classIds !== null) {
      db.prepare('DELETE FROM test_classes WHERE test_id = ?').run(id);
      const ins = db.prepare('INSERT INTO test_classes (test_id, class_id) VALUES (?,?)');
      classIds.forEach(cid => ins.run(id, cid));
    }
  })();
  audit(req.user.id, 'test.update', 'test', id, { fields: Object.keys(b) });
  res.json({ ok: true });
}));

// ---- Delete test (admin only, only if no attendance/marks) ----
router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = db.prepare('SELECT * FROM tests WHERE id = ?').get(id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  const rec = db.prepare('SELECT (SELECT COUNT(*) FROM test_attendance WHERE test_id = ?) + (SELECT COUNT(*) FROM test_marks WHERE test_id = ?) c')
    .get(id, id).c;
  if (rec > 0) return res.status(400).json({ error: 'Test has attendance/marks records and cannot be deleted' });
  db.transaction(() => {
    db.prepare('DELETE FROM test_classes WHERE test_id = ?').run(id);
    db.prepare('DELETE FROM tests WHERE id = ?').run(id);
  })();
  audit(req.user.id, 'test.delete', 'test', id, { name: t.name });
  res.json({ ok: true });
}));

// ---- Roster: students of test's classes with existing attendance & marks ----
router.get('/:id/roster', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = db.prepare('SELECT * FROM tests WHERE id = ?').get(id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  const cls = db.prepare(`SELECT c.id, c.name, c.section FROM test_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.test_id = ?`).all(id);
  const clsIds = cls.map(r => r.id);
  if (!clsIds.some(cid => canAccessClass(req.user, cid))) return res.status(403).json({ error: 'No access to this test' });
  t.classes = cls;
  if (!clsIds.length) return res.json({ test: t, roster: [] });
  const ph = clsIds.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT s.id, s.admission_no, s.name, c.id AS class_id, c.name AS class_name, c.section,
      COALESCE(a.status, NULL) AS attendance,
      m.marks_obtained,
      CASE WHEN m.marks_obtained IS NULL THEN NULL
        ELSE ROUND(m.marks_obtained * 100.0 / ?, 2) END AS percentage
    FROM students s
    JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    JOIN classes c ON c.id = e.class_id AND c.id IN (${ph})
    LEFT JOIN test_attendance a ON a.test_id = ? AND a.student_id = s.id
    LEFT JOIN test_marks m ON m.test_id = ? AND m.student_id = s.id
    WHERE s.status = 'active'
    ORDER BY c.name, c.section, s.name`).all(t.max_marks, ...clsIds, id, id);
  res.json({ test: t, roster: rows, saved: rows.some(r => r.attendance) });
}));

// ---- Save attendance (transactional, overwrite guard) ----
router.post('/:id/attendance', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = db.prepare('SELECT * FROM tests WHERE id = ?').get(id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  const clsIds = db.prepare('SELECT class_id FROM test_classes WHERE test_id = ?').all(id).map(r => r.class_id);
  if (!clsIds.some(cid => canAccessClass(req.user, cid))) return res.status(403).json({ error: 'No access to this test' });

  const entries = req.body?.entries;
  const overwrite = req.body?.overwrite === true;
  if (!Array.isArray(entries) || !entries.length) return res.status(400).json({ error: 'Attendance entries required' });
  const allowed = new Set(['present', 'absent', 'excused']);
  for (const e of entries) {
    if (!allowed.has(e.status)) return res.status(400).json({ error: 'Invalid status: ' + e.status });
  }
  const exists = db.prepare('SELECT COUNT(*) c FROM test_attendance WHERE test_id = ?').get(id).c;
  if (exists > 0 && !overwrite) {
    return res.status(409).json({ error: 'Attendance already saved. Send overwrite:true after user confirmation.' });
  }
  const insAtt = db.prepare(`INSERT INTO test_attendance (test_id, student_id, status, recorded_by)
    VALUES (?,?,?,?) ON CONFLICT(test_id, student_id) DO UPDATE SET status = excluded.status, recorded_by = excluded.recorded_by, updated_at = datetime('now')`);
  // if a student is marked absent, clear any marks (absent students keep no score)
  const clearMarks = db.prepare(`DELETE FROM test_marks WHERE test_id = ? AND student_id = ?`);
  db.transaction(() => {
    for (const e of entries) {
      insAtt.run(id, Number(e.student_id), e.status, req.user.id);
      if (e.status === 'absent') clearMarks.run(id, Number(e.student_id));
    }
  })();
  audit(req.user.id, 'attendance.save', 'test', id, { count: entries.length, overwrite: exists > 0 });
  res.json({ ok: true, saved: entries.length });
}));

// ---- Save marks (transactional, validation) ----
router.post('/:id/marks', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = db.prepare('SELECT * FROM tests WHERE id = ?').get(id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  if (req.user.role !== 'admin' && !req.user.can_edit_marks) return res.status(403).json({ error: 'You do not have permission to enter marks' });
  const clsIds = db.prepare('SELECT class_id FROM test_classes WHERE test_id = ?').all(id).map(r => r.class_id);
  if (!clsIds.some(cid => canAccessClass(req.user, cid))) return res.status(403).json({ error: 'No access to this test' });

  const entries = req.body?.entries;
  const allowAbsent = req.body?.allow_absent_marks === true;
  const autoPresent = req.body?.auto_present_unmarked === true;
  if (!Array.isArray(entries) || !entries.length) return res.status(400).json({ error: 'Marks entries required' });
  const getAtt = db.prepare('SELECT status FROM test_attendance WHERE test_id = ? AND student_id = ?');
  const insPresent = db.prepare(`INSERT OR IGNORE INTO test_attendance (test_id, student_id, status, recorded_by) VALUES (?,?,'present',?)`);
  const setMark = db.prepare(`INSERT INTO test_marks (test_id, student_id, marks_obtained, entered_by)
    VALUES (?,?,?,?) ON CONFLICT(test_id, student_id) DO UPDATE SET marks_obtained = excluded.marks_obtained, entered_by = excluded.entered_by, updated_at = datetime('now')`);
  const delMark = db.prepare('DELETE FROM test_marks WHERE test_id = ? AND student_id = ?');
  const setStatus = db.prepare("UPDATE tests SET status = 'completed', updated_at = datetime('now') WHERE id = ?");

  let savedCount = 0;
  db.transaction(() => {
    for (const e of entries) {
      const sid = Number(e.student_id);
      let att = getAtt.get(id, sid);
      if (!att) {
        if (autoPresent) {
          insPresent.run(id, sid, req.user.id);
          att = { status: 'present' };
        } else {
          continue;
        }
      }
      if (att.status === 'absent' && e.marks !== null && e.marks !== undefined && !allowAbsent) {
        throw new Error('MARKS_FOR_ABSENT: student ' + sid);
      }
      if (e.marks === null || e.marks === undefined || e.marks === '') {
        delMark.run(id, sid);
        continue;
      }
      const m = Number(e.marks);
      if (Number.isNaN(m) || m < 0 || m > t.max_marks) {
        throw new Error(`INVALID_MARKS: ${m} (must be 0..${t.max_marks})`);
      }
      setMark.run(id, sid, m, req.user.id);
      savedCount++;
    }
    setStatus.run(id);
  })();
  audit(req.user.id, 'marks.save', 'test', id, { count: savedCount });
  res.json({ ok: true, saved: savedCount });
}));

// ---- Results: computed ranks, stats ----
router.get('/:id/results', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const t = db.prepare('SELECT * FROM tests WHERE id = ?').get(id);
  if (!t) return res.status(404).json({ error: 'Test not found' });
  const clsIds = db.prepare('SELECT class_id FROM test_classes WHERE test_id = ?').all(id).map(r => r.class_id);
  if (!clsIds.some(cid => canAccessClass(req.user, cid))) return res.status(403).json({ error: 'No access to this test' });

  const rows = db.prepare(`
    SELECT s.id, s.admission_no, s.name, c.name AS class_name, c.section,
      a.status AS attendance, m.marks_obtained,
      CASE WHEN m.marks_obtained IS NULL THEN NULL
        ELSE ROUND(m.marks_obtained * 100.0 / ?, 2) END AS percentage
    FROM test_attendance a
    JOIN students s ON s.id = a.student_id
    JOIN class_enrollments e ON e.student_id = s.id AND e.ended_at IS NULL
    JOIN classes c ON c.id = e.class_id
    LEFT JOIN test_marks m ON m.test_id = a.test_id AND m.student_id = a.student_id
    WHERE a.test_id = ?
    ORDER BY c.name, s.name`).all(t.max_marks, id);

  // ranks among scored (present + has marks), ties share rank
  const scored = rows.filter(r => r.marks_obtained !== null)
    .sort((a, b) => b.marks_obtained - a.marks_obtained);
  let rank = 0, prev = null;
  scored.forEach((r, i) => {
    if (prev === null || r.marks_obtained < prev) { rank = i + 1; prev = r.marks_obtained; }
    r.rank = rank;
    r.result = r.marks_obtained >= t.pass_marks ? 'pass' : 'fail';
  });
  const present = rows.filter(r => r.attendance === 'present').length;
  const excused = rows.filter(r => r.attendance === 'excused').length;
  const absent = rows.filter(r => r.attendance === 'absent').length;
  const scores = scored.map(r => r.marks_obtained);
  const stats = {
    total: rows.length,
    present, absent, excused,
    scored: scores.length,
    class_average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 100) / 100 : null,
    highest: scores.length ? Math.max(...scores) : null,
    lowest: scores.length ? Math.min(...scores) : null,
    pass_count: scored.filter(r => r.result === 'pass').length,
    pass_percentage: scores.length ? Math.round(scored.filter(r => r.result === 'pass').length * 10000 / scores.length) / 100 : null
  };
  res.json({ test: t, results: rows, stats });
}));

module.exports = router;
