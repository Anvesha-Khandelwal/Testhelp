-- Student Test & Performance Management System - SQLite schema
-- All timestamps stored as ISO 8601 UTC strings.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS organizations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','teacher')),
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  can_create_tests INTEGER NOT NULL DEFAULT 0,        -- teacher permission
  can_export INTEGER NOT NULL DEFAULT 1,              -- teacher permission
  can_edit_marks INTEGER NOT NULL DEFAULT 1,          -- teacher permission (incl. after submission)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                                  -- e.g. "Class 10"
  section TEXT DEFAULT '',                             -- e.g. "A" / "Batch 1"
  academic_year TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (name, section, academic_year)
);

CREATE TABLE IF NOT EXISTS teacher_class_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (teacher_id, class_id)
);

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,                -- permanent unique ID
  admission_no TEXT NOT NULL UNIQUE,                   -- roll/admission number
  name TEXT NOT NULL,
  guardian_name TEXT DEFAULT '',
  guardian_phone TEXT DEFAULT '',
  admission_date TEXT NOT NULL DEFAULT (date('now')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  current_class_id INTEGER REFERENCES classes(id),     -- current class (fast lookup)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS class_enrollments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id),
  enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT,                                       -- NULL = current enrollment
  CHECK (ended_at IS NULL OR ended_at >= enrolled_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollment_open
  ON class_enrollments(student_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_enrollment_class ON class_enrollments(class_id);

CREATE TABLE IF NOT EXISTS tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_code TEXT NOT NULL UNIQUE,                      -- test ID e.g. T-0001
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  test_date TEXT NOT NULL,
  max_marks REAL NOT NULL CHECK (max_marks > 0),
  pass_marks REAL NOT NULL CHECK (pass_marks >= 0 AND pass_marks <= max_marks),
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed')),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS test_classes (
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  PRIMARY KEY (test_id, class_id)
);

CREATE TABLE IF NOT EXISTS test_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('present','absent','excused')),
  recorded_by INTEGER REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (test_id, student_id)
);

CREATE TABLE IF NOT EXISTS test_marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  marks_obtained REAL CHECK (marks_obtained IS NULL OR (marks_obtained >= 0 AND marks_obtained <= 65535)),
  entered_by INTEGER REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (test_id, student_id),
  -- marks only for present/excused-appearing students; enforced in app layer with test max
  FOREIGN KEY (test_id, student_id) REFERENCES test_attendance(test_id, student_id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,                                -- e.g. 'login', 'student.create'
  entity_type TEXT DEFAULT '',
  entity_id INTEGER,
  details TEXT DEFAULT '',                              -- JSON summary (no sensitive data)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

-- Defense-in-depth: marks can never exceed the test's maximum marks
CREATE TRIGGER IF NOT EXISTS trg_marks_max
BEFORE INSERT ON test_marks
WHEN NEW.marks_obtained IS NOT NULL
BEGIN
  SELECT CASE WHEN NEW.marks_obtained > (SELECT max_marks FROM tests WHERE id = NEW.test_id)
    THEN RAISE(ABORT, 'marks exceed test maximum') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_marks_max_upd
BEFORE UPDATE ON test_marks
WHEN NEW.marks_obtained IS NOT NULL
BEGIN
  SELECT CASE WHEN NEW.marks_obtained > (SELECT max_marks FROM tests WHERE id = NEW.test_id)
    THEN RAISE(ABORT, 'marks exceed test maximum') END;
END;

-- Session store (server-side sessions)
CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  sess TEXT NOT NULL,
  expired INTEGER
);

-- Question papers (uploaded files + extracted text, stored in SQLite so backups never lose files)
CREATE TABLE IF NOT EXISTS question_papers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER REFERENCES tests(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  paper_date TEXT NOT NULL DEFAULT (date('now')),
  file_name TEXT DEFAULT '',
  mime_type TEXT DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  file_data BLOB,
  extracted_text TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  uploaded_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_qp_subject ON question_papers(subject);
CREATE INDEX IF NOT EXISTS idx_qp_test ON question_papers(test_id);
CREATE INDEX IF NOT EXISTS idx_qp_date ON question_papers(paper_date DESC);

-- Individual questions extracted or entered from question papers for repeat checking
CREATE TABLE IF NOT EXISTS test_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paper_id INTEGER REFERENCES question_papers(id) ON DELETE CASCADE,
  test_id INTEGER REFERENCES tests(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  question_no TEXT DEFAULT '',
  question_text TEXT NOT NULL,
  normalized_text TEXT NOT NULL,
  topic TEXT DEFAULT '',
  marks REAL,
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy','medium','hard')),
  asked_date TEXT NOT NULL DEFAULT (date('now')),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tq_subject ON test_questions(subject);
CREATE INDEX IF NOT EXISTS idx_tq_paper ON test_questions(paper_id);
CREATE INDEX IF NOT EXISTS idx_tq_test ON test_questions(test_id);
CREATE INDEX IF NOT EXISTS idx_tq_norm ON test_questions(normalized_text);
