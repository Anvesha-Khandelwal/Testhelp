import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../api';
import {
  Button, Card, Modal, Field, inputCls, StatusPill, Empty, Alert,
  useToast, ConfirmDialog, Icons, PageHeader, ExportMenu, Badge
} from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';

const COLS = [
  { key: 'username', label: 'Username', width: 14 }, { key: 'full_name', label: 'Full Name', width: 22 },
  { key: 'role', label: 'Role', width: 10 }, { key: 'email', label: 'Email', width: 22 },
  { key: 'assigned_classes', label: 'Classes', width: 8 },
  { key: 'can_create_tests', label: 'Create Tests', width: 12 },
  { key: 'can_export', label: 'Export', width: 8 }, { key: 'can_edit_marks', label: 'Edit Marks', width: 10 },
  { key: 'is_active', label: 'Active', width: 8 },
];

export default function Users() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [editing, setEditing] = useState(null);
  const [toggling, setToggling] = useState(null);
  const [logTab, setLogTab] = useState(false);

  const load = useCallback(async () => {
    try {
      const [ud, ld] = await Promise.all([api.get('/users'), api.get('/users/audit/logs?limit=100')]);
      setUsers(ud.users); setLogs(ld.logs);
    } catch (e) { toast.error(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const doExport = fmt => {
    const rows = users.map(u => ({ ...u, is_active: u.is_active ? 'Yes' : 'No', can_create_tests: u.can_create_tests ? 'Yes' : 'No', can_export: u.can_export ? 'Yes' : 'No', can_edit_marks: u.can_edit_marks ? 'Yes' : 'No' }));
    const meta = { title: 'Users List' };
    if (fmt === 'xlsx') exportExcel(rows, COLS, 'users', meta);
    else if (fmt === 'csv') exportCSV(rows, COLS, 'users');
    else exportPDF(rows, COLS, 'users', meta);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Teachers & Users" subtitle="Manage accounts and permissions"
        actions={<>
          <ExportMenu onExport={doExport} />
          <Button onClick={() => setEditing({})}>{Icons.plus('w-4 h-4')} Add User</Button>
        </>} />

      <div className="flex gap-2">
        <button onClick={() => setLogTab(false)}
          className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${!logTab ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
          User Accounts ({users.length})
        </button>
        <button onClick={() => setLogTab(true)}
          className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${logTab ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
          Audit Log
        </button>
      </div>

      {!logTab && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {users.map(u => (
            <div key={u.id} className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${u.role === 'admin' ? 'bg-brand-100 text-brand-700' : 'bg-violet-100 text-violet-700'}`}>
                    {u.full_name[0].toUpperCase()}
                  </div>
                  <div>
                    <div className="font-semibold text-slate-800">{u.full_name}</div>
                    <div className="text-xs text-slate-400">@{u.username}</div>
                  </div>
                </div>
                <StatusPill value={u.is_active ? 'active' : 'inactive'} />
              </div>

              <div className="flex items-center gap-2 mb-3">
                <Badge color={u.role === 'admin' ? 'blue' : 'violet'}>{u.role}</Badge>
                {u.role === 'teacher' && (
                  <span className="text-xs text-slate-500">{u.assigned_classes} class{u.assigned_classes !== 1 ? 'es' : ''}</span>
                )}
              </div>

              {u.role === 'teacher' && (
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {u.can_create_tests ? <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-full">Create Tests</span> : null}
                  {u.can_export ? <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-full">Export</span> : null}
                  {u.can_edit_marks ? <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-full">Edit Marks</span> : null}
                  {!u.can_create_tests && !u.can_export && !u.can_edit_marks && (
                    <span className="text-xs text-slate-400">No extra permissions</span>
                  )}
                </div>
              )}

              <div className="flex gap-2 pt-3 border-t border-slate-50">
                <Button variant="secondary" size="sm" onClick={() => setEditing(u)}>
                  {Icons.edit('w-3.5 h-3.5')} Edit
                </Button>
                <Button variant={u.is_active ? 'danger' : 'outline'} size="sm" onClick={() => setToggling(u)}>
                  {u.is_active ? 'Deactivate' : 'Activate'}
                </Button>
              </div>
            </div>
          ))}
          {users.length === 0 && <div className="sm:col-span-3"><Empty title="No users yet" /></div>}
        </div>
      )}

      {logTab && (
        <Card title="Audit Log" subtitle="Most recent 100 system actions">
          <div className="md:hidden space-y-2">
            {logs.map(l => (
              <div key={l.id} className="p-3 rounded-xl border border-slate-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Badge color="blue">{l.action}</Badge>
                  <span className="text-[11px] font-mono text-slate-400">{(l.created_at || '').replace('T', ' ').slice(0, 16)}</span>
                </div>
                <div className="text-xs font-medium text-slate-700">{l.username || 'System'}</div>
                {l.details && <div className="text-xs text-slate-500 break-all">{l.details}</div>}
              </div>
            ))}
            {logs.length === 0 && <Empty title="No logs yet" />}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-100">
                {['Timestamp','User','Action','Details'].map(h => <th key={h} className="text-left text-xs font-semibold text-slate-500 px-4 py-3">{h}</th>)}
              </tr></thead>
              <tbody>
                {logs.map(l => (
                  <tr key={l.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                    <td className="px-4 py-2.5 text-xs font-mono text-slate-400 whitespace-nowrap">{(l.created_at || '').replace('T', ' ').slice(0, 19)}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-700">{l.username || <span className="text-slate-300">—</span>}</td>
                    <td className="px-4 py-2.5"><Badge color="blue">{l.action}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-slate-500 max-w-xs truncate">{l.details}</td>
                  </tr>
                ))}
                {logs.length === 0 && <tr><td colSpan={4}><Empty title="No logs yet" /></td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <UserForm user={editing} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); load(); toast.success('User saved successfully'); }} />
      <ConfirmDialog
        open={!!toggling}
        title={toggling?.is_active ? 'Deactivate User' : 'Activate User'}
        message={`${toggling?.full_name} will ${toggling?.is_active ? 'no longer be able to log in' : 'be able to log in again'}.`}
        confirmLabel={toggling?.is_active ? 'Deactivate' : 'Activate'}
        danger={toggling?.is_active}
        onClose={() => setToggling(null)}
        onConfirm={async () => {
          const u = toggling; setToggling(null);
          try { await api.put(`/users/${u.id}`, { is_active: !u.is_active }); toast.success('Updated'); load(); }
          catch (e) { toast.error(e.message); }
        }} />
    </div>
  );
}

function UserForm({ user, onClose, onSaved }) {
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const isNew = !!user && !user.id;

  useEffect(() => {
    setForm(user ? {
      username: user.username || '', full_name: user.full_name || '', password: '',
      role: user.role || 'teacher', email: user.email || '', phone: user.phone || '',
      can_create_tests: !!user.can_create_tests,
      can_export: user.can_export !== false && user.can_export !== 0,
      can_edit_marks: user.can_edit_marks !== false && user.can_edit_marks !== 0,
    } : {});
    setError('');
  }, [user]);

  if (!user) return null;
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    setError(''); setLoading(true);
    try {
      const body = { ...form };
      if (!body.password) delete body.password;
      if (isNew) await api.post('/users', body);
      else await api.put(`/users/${user.id}`, body);
      onSaved();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal open={!!user} onClose={onClose}
      title={isNew ? 'Add New User' : `Edit — ${user.full_name}`}
      subtitle={isNew ? 'Create a login for a teacher or admin' : `@${user.username}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={loading} onClick={submit}>{isNew ? 'Create Account' : 'Save Changes'}</Button></>}>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Username" required hint={isNew ? 'Cannot be changed later' : undefined}>
            <input className={inputCls} required disabled={!isNew} placeholder="e.g. rk.sharma" value={form.username || ''} onChange={e => set('username', e.target.value)} />
          </Field>
          <Field label="Full Name" required>
            <input className={inputCls} required placeholder="Full display name" value={form.full_name || ''} onChange={e => set('full_name', e.target.value)} />
          </Field>
        </div>
        <Field label={isNew ? 'Password' : 'New Password'} hint={isNew ? 'Minimum 8 characters' : 'Leave blank to keep existing password'} required={isNew}>
          <div className="relative">
            <input type={showPw ? 'text' : 'password'} className={inputCls + ' pr-10'} placeholder={isNew ? 'At least 8 characters' : '(unchanged)'}
              value={form.password || ''} onChange={e => set('password', e.target.value)} />
            <button type="button" onClick={() => setShowPw(s => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              {Icons.key('w-4 h-4')}
            </button>
          </div>
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Role" required hint={!isNew ? 'Role cannot be changed after creation' : undefined}>
            <select className={inputCls} value={form.role || 'teacher'} onChange={e => set('role', e.target.value)} disabled={!isNew}>
              <option value="teacher">Teacher</option>
              <option value="admin">Administrator</option>
            </select>
          </Field>
          <Field label="Email">
            <input className={inputCls} type="email" placeholder="Optional" value={form.email || ''} onChange={e => set('email', e.target.value)} />
          </Field>
        </div>
        {(isNew ? form.role === 'teacher' : user.role === 'teacher') && (
          <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-3">
            <div className="text-sm font-semibold text-slate-700">Teacher Permissions</div>
            <div className="text-xs text-slate-500 -mt-1">Admins always have all permissions. These only apply to teacher accounts.</div>
            {[
              { key: 'can_create_tests', label: 'Can create and edit tests' },
              { key: 'can_export', label: 'Can export reports and data' },
              { key: 'can_edit_marks', label: 'Can enter and update marks' },
            ].map(p => (
              <label key={p.key} className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all ${form[p.key] ? 'bg-brand-50 border border-brand-200' : 'bg-white border border-slate-200 hover:bg-slate-50'}`}>
                <input type="checkbox" className="w-4 h-4 accent-brand-600" checked={!!form[p.key]} onChange={e => set(p.key, e.target.checked)} />
                <span className="text-sm text-slate-700">{p.label}</span>
                {form[p.key] && Icons.check('w-4 h-4 text-brand-600 ml-auto')}
              </label>
            ))}
            <p className="text-xs text-slate-400">Class access is configured separately from the Classes page.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
