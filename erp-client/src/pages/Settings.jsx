import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Button, Card, Field, inputCls, Alert, useToast, Icons, PageHeader, Badge, ConfirmDialog
} from '../ui.jsx';
import MobileAppCard from '../components/MobileAppCard.jsx';

const TABLE_LABELS = [
  { key: 'students', label: 'Students' },
  { key: 'classes', label: 'Classes' },
  { key: 'users', label: 'Users' },
  { key: 'tests', label: 'Tests' },
  { key: 'test_attendance', label: 'Attendance' },
  { key: 'test_marks', label: 'Marks' },
  { key: 'question_papers', label: 'Question Papers' },
  { key: 'test_questions', label: 'Indexed Questions' },
];

function fmtBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Settings() {
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const [org, setOrg] = useState({ name: '', address: '' });
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwLoading, setPwLoading] = useState(false);
  const [orgLoading, setOrgLoading] = useState(false);
  const [backupInfo, setBackupInfo] = useState(null);
  const [creatingSnap, setCreatingSnap] = useState(false);
  const [restoringTarget, setRestoringTarget] = useState(null);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [confirmUploadRestore, setConfirmUploadRestore] = useState(false);
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });

  const loadBackupInfo = useCallback(() => {
    if (!isAdmin) return;
    api.get('/backup/info').then(setBackupInfo).catch(() => {});
  }, [isAdmin]);

  useEffect(() => {
    api.get('/org').then(d => setOrg({ name: d.organization?.name || '', address: d.organization?.address || '' })).catch(() => {});
    loadBackupInfo();
  }, [isAdmin, loadBackupInfo]);

  const changePw = async () => {
    if (!pw.current || !pw.next) { toast.error('Fill in all password fields'); return; }
    if (pw.next !== pw.confirm) { toast.error('New passwords do not match'); return; }
    setPwLoading(true);
    try {
      await api.post('/auth/change-password', { current: pw.current, next: pw.next });
      toast.success('Password changed successfully');
      setPw({ current: '', next: '', confirm: '' });
    } catch (e) { toast.error(e.message); }
    finally { setPwLoading(false); }
  };

  const saveOrg = async () => {
    if (!org.name) { toast.error('Organization name is required'); return; }
    setOrgLoading(true);
    try { await api.put('/org', org); toast.success('Organization updated'); }
    catch (e) { toast.error(e.message); }
    finally { setOrgLoading(false); }
  };

  const createBackupNow = async () => {
    setCreatingSnap(true);
    try {
      const res = await api.post('/backup/create', {});
      setBackupInfo(res.stats);
      toast.success(`Backup snapshot saved: ${res.snapshot.name}`);
    } catch (e) { toast.error(e.message); }
    finally { setCreatingSnap(false); }
  };

  const restoreSnapshot = async () => {
    if (!restoringTarget) return;
    setRestoreLoading(true);
    try {
      const res = await api.post('/backup/restore-snapshot', { name: restoringTarget });
      setBackupInfo(res.stats);
      toast.success('Database restored successfully (a pre-restore safety backup was saved)');
    } catch (e) { toast.error(e.message); }
    finally { setRestoreLoading(false); setRestoringTarget(null); }
  };

  const restoreUploadedFile = async () => {
    if (!uploadFile) return;
    setRestoreLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      const res = await api.upload('/backup/restore', fd);
      setBackupInfo(res.stats);
      setUploadFile(null);
      toast.success('Backup file restored successfully');
    } catch (e) { toast.error(e.message); }
    finally { setRestoreLoading(false); setConfirmUploadRestore(false); }
  };

  const PasswordInput = ({ fieldKey, placeholder }) => (
    <div className="relative">
      <input type={showPw[fieldKey] ? 'text' : 'password'} className={inputCls + ' pr-10'}
        placeholder={placeholder} value={pw[fieldKey]}
        onChange={e => setPw(p => ({ ...p, [fieldKey]: e.target.value }))} />
      <button type="button" onClick={() => setShowPw(s => ({ ...s, [fieldKey]: !s[fieldKey] }))}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1">
        {Icons.key('w-4 h-4')}
      </button>
    </div>
  );

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings & Database Backup" subtitle="Account preferences, organization details, and automatic backup protection" />

      {/* Account info */}
      <Card title="Your Account">
        <div className="flex items-center gap-4 p-1">
          <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center text-brand-700 font-bold text-lg shrink-0">
            {user?.full_name?.[0]?.toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-slate-800 truncate">{user?.full_name}</div>
            <div className="text-sm text-slate-500">@{user?.username}</div>
            <div className="text-xs text-slate-400 mt-0.5 capitalize">{user?.role}</div>
          </div>
        </div>
      </Card>

      {/* Mobile Phone App */}
      <MobileAppCard />

      {isAdmin && (
        <>
          {/* Complete Database & Auto-Backup Center */}
          <Card
            title="Database Health & Backup Mirror"
            subtitle="Your data is continuously mirrored to a local backup database (school.backup.db) and rolling snapshots"
            actions={
              <Button size="sm" loading={creatingSnap} onClick={createBackupNow}>
                {Icons.database('w-4 h-4')} Backup Now
              </Button>
            }
          >
            <div className="space-y-5">
              {/* Health & Mirror summary */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wide">Primary Database</span>
                    <Badge color={backupInfo?.integrity === 'ok' ? 'green' : 'amber'} dot>
                      {backupInfo?.integrity === 'ok' ? 'Healthy' : (backupInfo?.integrity || 'Checking…')}
                    </Badge>
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-1.5">{fmtBytes(backupInfo?.size_bytes)}</div>
                  <div className="text-xs text-slate-500 mt-0.5">SQLite WAL mode · Auto-recovery enabled</div>
                </div>

                <div className="p-4 rounded-2xl bg-brand-50/70 border border-brand-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-brand-800 uppercase tracking-wide">Backup Mirror DB</span>
                    <Badge color={backupInfo?.mirror?.exists ? 'green' : 'amber'} dot>
                      {backupInfo?.mirror?.exists ? 'Synced' : 'Pending'}
                    </Badge>
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-1.5">{fmtBytes(backupInfo?.mirror?.size_bytes)}</div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                    {backupInfo?.mirror?.last_sync_at
                      ? `Last synced: ${backupInfo.mirror.last_sync_at.replace('T', ' ').slice(0, 19)}`
                      : 'Automatically syncs after every edit'}
                  </div>
                </div>
              </div>

              {/* Complete Database Record Counts */}
              {backupInfo?.counts && (
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Complete Database Records</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {TABLE_LABELS.map(t => (
                      <div key={t.key} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                        <div className="text-[11px] text-slate-500 truncate">{t.label}</div>
                        <div className="text-base font-bold text-slate-800 tabular-nums">{backupInfo.counts[t.key] ?? 0}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Download backups */}
              <div className="grid sm:grid-cols-2 gap-3">
                <a href="/api/backup/download-db"
                  className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">Download SQLite DB (.db)</div>
                    <div className="text-xs text-slate-500 mt-0.5">Complete database incl. users & question paper files</div>
                  </div>
                  <span className="shrink-0 w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center">
                    {Icons.download('w-4 h-4')}
                  </span>
                </a>

                <a href="/api/backup/download"
                  className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">Download JSON Backup</div>
                    <div className="text-xs text-slate-500 mt-0.5">Portable academic data & questions (no passwords)</div>
                  </div>
                  <span className="shrink-0 w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center">
                    {Icons.download('w-4 h-4')}
                  </span>
                </a>
              </div>

              {/* Saved Snapshots */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    Saved Backup Snapshots ({backupInfo?.snapshots?.length || 0})
                  </div>
                  {backupInfo?.mirror?.exists && (
                    <Button size="sm" variant="outline" onClick={() => setRestoringTarget('mirror')}>
                      Restore Mirror DB
                    </Button>
                  )}
                </div>

                {!backupInfo?.snapshots?.length ? (
                  <Alert type="info">
                    No manual/scheduled snapshots yet. Click "Backup Now" to create a restore point anytime.
                  </Alert>
                ) : (
                  <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {backupInfo.snapshots.map(s => (
                      <div key={s.name} className="p-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50">
                        <div className="min-w-0">
                          <div className="text-xs font-mono font-medium text-slate-800 truncate">{s.name}</div>
                          <div className="text-[11px] text-slate-400">{fmtBytes(s.size_bytes)} · {s.created_at.replace('T', ' ').slice(0, 19)}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <a href={`/api/backup/snapshot/${encodeURIComponent(s.name)}`}
                            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-white">
                            Download
                          </a>
                          <Button size="sm" variant="secondary" onClick={() => setRestoringTarget(s.name)}>
                            Restore
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upload & Restore */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60 space-y-3">
                <div className="text-sm font-semibold text-slate-800">Restore from Backup File</div>
                <p className="text-xs text-slate-500">
                  Upload a previously downloaded <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">.db</code> or{' '}
                  <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">.json</code> backup file. A safety snapshot of your current data is created automatically before restoring.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:border-brand-300 cursor-pointer">
                    {Icons.upload('w-4 h-4 text-brand-600')}
                    <span className="truncate max-w-[200px]">{uploadFile ? uploadFile.name : 'Choose .db or .json backup'}</span>
                    <input type="file" accept=".db,.sqlite,.sqlite3,.json" className="hidden"
                      onChange={e => setUploadFile(e.target.files?.[0] || null)} />
                  </label>
                  {uploadFile && (
                    <Button size="sm" variant="danger" onClick={() => setConfirmUploadRestore(true)}>
                      Restore Uploaded File
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Org details */}
          <Card title="Organization Details" subtitle="Shown on exported reports and PDFs">
            <div className="space-y-4">
              <Field label="Organization Name" required>
                <input className={inputCls} value={org.name} onChange={e => setOrg(o => ({ ...o, name: e.target.value }))} placeholder="Your organization name" />
              </Field>
              <Field label="Address / Tagline">
                <textarea className={inputCls} rows={2} value={org.address} onChange={e => setOrg(o => ({ ...o, address: e.target.value }))} placeholder="Shown as subtitle on report headers" />
              </Field>
              <Button loading={orgLoading} onClick={saveOrg}>Save Organization</Button>
            </div>
          </Card>
        </>
      )}

      {/* Change password */}
      <Card title="Change Password" subtitle="Use a strong password with at least 8 characters">
        <div className="space-y-4">
          <Field label="Current password" required>
            <PasswordInput fieldKey="current" placeholder="Your current password" />
          </Field>
          <Field label="New password" required hint="At least 8 characters">
            <PasswordInput fieldKey="next" placeholder="New password" />
          </Field>
          <Field label="Confirm new password" required>
            <PasswordInput fieldKey="confirm" placeholder="Repeat new password" />
          </Field>
          <Button loading={pwLoading} onClick={changePw}>
            {Icons.key('w-4 h-4')} Update Password
          </Button>
        </div>
      </Card>

      {/* About Career Line Coaching */}
      <Card title="About Career Line Coaching" subtitle="Student & Institute Management System">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <img src="/icon-192.png" alt="Career Line Coaching" className="w-14 h-14 rounded-2xl shadow-sm shrink-0" />
          <div className="space-y-1 text-sm">
            <div className="font-semibold text-slate-900">Career Line Coaching — Student &amp; Institute Management System</div>
            <p className="text-xs text-slate-500">
              Manage students, batches, tests, attendance, question papers, and performance analytics in one secure platform.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-400">
              <span>Version 2.0.0</span>
              <span>·</span>
              <span>© {new Date().getFullYear()} Career Line Coaching</span>
            </div>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={!!restoringTarget}
        danger
        title="Restore Database Snapshot?"
        message={`Restore database from "${restoringTarget === 'mirror' ? 'Mirror Backup DB' : restoringTarget}"? Current data will be backed up automatically before restoring.`}
        confirmLabel="Restore Database"
        loading={restoreLoading}
        onClose={() => setRestoringTarget(null)}
        onConfirm={restoreSnapshot}
      />

      <ConfirmDialog
        open={confirmUploadRestore}
        danger
        title="Restore Uploaded Backup?"
        message={`Replace current records with "${uploadFile?.name}"? A pre-restore safety backup will be saved automatically first.`}
        confirmLabel="Restore Now"
        loading={restoreLoading}
        onClose={() => setConfirmUploadRestore(false)}
        onConfirm={restoreUploadedFile}
      />
    </div>
  );
}
