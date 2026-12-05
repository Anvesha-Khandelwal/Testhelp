import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import { Button, Card, Field, inputCls, Alert, useToast, Icons, PageHeader } from '../ui.jsx';

export default function Settings() {
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const [org, setOrg] = useState({ name: '', address: '' });
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwLoading, setPwLoading] = useState(false);
  const [orgLoading, setOrgLoading] = useState(false);
  const [backupInfo, setBackupInfo] = useState(null);
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });

  useEffect(() => {
    api.get('/org').then(d => setOrg({ name: d.organization?.name || '', address: d.organization?.address || '' })).catch(() => {});
    if (isAdmin) api.get('/backup/info').then(setBackupInfo).catch(() => {});
  }, [isAdmin]);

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

  const PasswordInput = ({ fieldKey, placeholder }) => (
    <div className="relative">
      <input type={showPw[fieldKey] ? 'text' : 'password'} className={inputCls + ' pr-10'}
        placeholder={placeholder} value={pw[fieldKey]}
        onChange={e => setPw(p => ({ ...p, [fieldKey]: e.target.value }))} />
      <button type="button" onClick={() => setShowPw(s => ({ ...s, [fieldKey]: !s[fieldKey] }))}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
        {Icons.key('w-4 h-4')}
      </button>
    </div>
  );

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Settings" subtitle="Account preferences and system configuration" />

      {/* Account info */}
      <Card title="Your Account">
        <div className="flex items-center gap-4 p-1">
          <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center text-brand-700 font-bold text-lg shrink-0">
            {user?.full_name?.[0]?.toUpperCase()}
          </div>
          <div>
            <div className="font-semibold text-slate-800">{user?.full_name}</div>
            <div className="text-sm text-slate-500">@{user?.username}</div>
            <div className="text-xs text-slate-400 mt-0.5 capitalize">{user?.role}</div>
          </div>
        </div>
      </Card>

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

      {isAdmin && (
        <>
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

          {/* Backup */}
          <Card title="Data Backup">
            <p className="text-sm text-slate-600 mb-5">
              Download a complete JSON backup of all data: students, classes, tests, attendance, marks and audit logs.
              Password hashes are never included. Store this file securely.
            </p>
            <div className="flex items-center gap-4 flex-wrap p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div className="flex-1">
                <div className="text-sm font-medium text-slate-700">Full Data Backup</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {backupInfo ? `Database: ${(backupInfo.size_bytes / 1024).toFixed(0)} KB` : 'All academic records'} · JSON format
                </div>
              </div>
              <a href="/api/backup/download"
                className="inline-flex items-center gap-2 bg-brand-600 text-white text-sm px-4 py-2.5 rounded-xl hover:bg-brand-700 transition-colors font-medium">
                {Icons.download('w-4 h-4')} Download Backup
              </a>
            </div>
            <Alert type="info" className="mt-4">
              Back up your data regularly. Store the backup file in a separate location from the server.
            </Alert>
          </Card>
        </>
      )}
    </div>
  );
}
