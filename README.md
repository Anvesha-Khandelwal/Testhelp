# EduManager — Student Test & Performance Management System

A fully functional, private, self-hosted educational management system for coaching institutes and schools.

---

## Quick Start

```bash
./start.sh           # starts on port 4000
./start.sh 8080      # or any other port
```

Then open **http://localhost:4000** in your browser.

**Default admin login**
| Field | Value |
|-------|-------|
| Username | `admin` |
| Password | `Admin@123` |

**Change the password immediately after first login** (Settings → Change Password).

---

## What it does

| Feature | Details |
|---------|---------|
| **Authentication** | Secure HTTP-only session cookies, bcrypt passwords, no public registration |
| **Role-based access** | Admin (full) · Teacher (permitted classes only) |
| **Student management** | Add, edit, deactivate, bulk import via Excel/CSV, transfer between classes |
| **Class management** | Create classes, assign teachers, archive with records preserved |
| **Test management** | Multi-class tests, duplicate prevention, scheduled/completed status |
| **Attendance** | Present/Absent/Excused per student per test, overwrite guard |
| **Marks entry** | Validation, absent-student protection, auto % and pass/fail |
| **Ranks** | Computed server-side with tied-rank support; absent students excluded |
| **Performance profiles** | Per-student charts, subject-wise averages, full test history |
| **Reports & export** | Excel (.xlsx), CSV (.csv), PDF (.pdf) for all major tables |
| **Dashboard** | Live stats, charts, recent activity |
| **Audit log** | Every create/edit/delete tracked to user |
| **Backup** | Admin can download full JSON backup (no passwords included) |

---

## Folder structure

```
Testhelp/
├── start.sh                  ← Run this to start the app
├── erp-server/
│   ├── src/
│   │   ├── app.js            ← Express app + auth routes
│   │   ├── middleware.js     ← requireAuth / requireRole / requirePerm
│   │   ├── helpers.js        ← shared utilities
│   │   ├── server.js         ← HTTP listener
│   │   ├── db/
│   │   │   ├── index.js      ← SQLite connection + bootstrap
│   │   │   ├── schema.sql    ← Full normalized schema
│   │   │   └── sessionStore.js
│   │   └── routes/
│   │       ├── users.js      ← User & permission management
│   │       ├── classes.js    ← Class CRUD + teacher assignment
│   │       ├── students.js   ← Student CRUD + bulk import + profiles
│   │       ├── tests.js      ← Test CRUD + attendance + marks + results
│   │       ├── dashboard.js  ← Dashboard stats + charts data
│   │       ├── reports.js    ← Export-ready report endpoints
│   │       ├── org.js        ← Organization settings
│   │       └── backup.js     ← JSON backup download
│   └── data/                 ← SQLite database (auto-created)
│       └── school.db
└── erp-client/
    ├── src/
    │   ├── App.jsx           ← Layout + routing
    │   ├── auth.jsx          ← Auth context
    │   ├── api.js            ← Fetch wrapper
    │   ├── ui.jsx            ← Design system (Button, Card, Modal, …)
    │   ├── export.js         ← Excel/CSV/PDF export
    │   └── pages/
    │       ├── Login.jsx
    │       ├── Dashboard.jsx
    │       ├── Students.jsx
    │       ├── StudentProfile.jsx
    │       ├── Classes.jsx
    │       ├── Tests.jsx
    │       ├── TestDetail.jsx
    │       ├── Reports.jsx
    │       ├── Users.jsx
    │       └── Settings.jsx
    └── dist/                 ← Built frontend (served by Express)
```

---

## Technology stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Tailwind CSS v4 |
| Charts | Recharts |
| Excel/CSV export | SheetJS (xlsx) |
| PDF export | jsPDF + jsPDF-AutoTable |
| Backend | Node.js, Express 5 |
| Database | SQLite (better-sqlite3) — persistent, file-based, zero config |
| Auth | express-session + HTTP-only cookies + bcrypt |

All dependencies are free and open-source. No cloud account required.

---

## Environment variables (optional)

Create a `.env` file in `erp-server/` to override defaults:

```env
PORT=4000
SESSION_SECRET=your-long-random-secret-string
ADMIN_PASSWORD=YourSecurePassword123
DB_PATH=/path/to/data/directory
```

For production, set a strong `SESSION_SECRET` (32+ random characters).

---

## Upgrading from dev mode

The built client in `erp-client/dist/` is served directly by Express. To rebuild after any frontend changes:

```bash
cd erp-client && npm run build
```

---

## Data security notes

- Student data never leaves your machine (fully self-hosted).
- No external API calls are made.
- Database credentials are never exposed in frontend code.
- Session cookies are HTTP-only (not accessible to JavaScript).
- All permission checks are enforced at the API level, not only in the UI.
- The admin is the only person who can create user accounts — no public registration.

---

## Default test workflow

1. Admin creates a class (e.g. "Class 10 / Section A").
2. Admin adds students to the class.
3. Admin creates a teacher account and assigns the class to them.
4. Teacher (or admin) creates a test for the class.
5. Teacher opens the test → marks attendance → saves.
6. Teacher enters marks → saves → test is marked Completed.
7. Results show ranks, percentages and pass/fail automatically.
8. Any user with export permission can download Excel / CSV / PDF.
