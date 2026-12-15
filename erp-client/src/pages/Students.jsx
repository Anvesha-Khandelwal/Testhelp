import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Button, Card, Modal, Field, inputCls, Badge, StatusPill, Empty, Loading, Alert,
  useToast, ConfirmDialog, Icons, PageHeader, Pagination, ExportMenu
} from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';

const COLS = [
  { key: 'id', label: 'Student ID', width: 10 },
  { key: 'admission_no', label: 'Admission No', width: 14 },
  { key: 'name', label: 'Full Name', width: 22 },
  { key: 'class', label: 'Class', width: 14 },
  { key: 'section', label: 'Section', width: 10 },
  { key: 'guardian_name', label: 'Guardian', width: 20 },
  { key: 'guardian_phone', label: 'Phone', width: 14 },
  { key: 'admission_date', label: 'Admitted', width: 12 },
  { key: 'status', label: 'Status', width: 10 },
];

export default function Students() {
  const { isAdmin, can } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [classes, setClasses] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [classId, setClassId] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('name');
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ q, class_id: classId, status, sort, page, per_page: 50 });
      const d = await api.get('/students?' + p);
      setRows(d.students); setTotal(d.total); setPages(d.pages); setPage(d.page);
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, [q, classId, status, sort, page]);

  useEffect(() => { api.get('/classes').then(d => setClasses(d.classes)).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const doExport = fmt => {
    if (!can('can_export')) { toast.error('Export not permitted'); return; }
    api.get(`/reports/students?${new URLSearchParams({ q, class_id: classId, status })}`)
      .then(d => {
        const name = `students${classId ? '-' + (classes.find(c => c.id == classId)?.name || classId) : ''}`;
        const meta = { orgName: '', title: 'Student List' };
        if (fmt === 'xlsx') exportExcel(d.rows, COLS, name, meta);
        else if (fmt === 'csv') exportCSV(d.rows, COLS, name);
        else exportPDF(d.rows, COLS, name, meta);
      }).catch(e => toast.error(e.message));
  };

  const reset = () => { setQ(''); setClassId(''); setStatus(''); setSort('name'); setPage(1); };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Students"
        subtitle={`${total} student${total !== 1 ? 's' : ''} total`}
        actions={<>
          {can('can_export') && <ExportMenu onExport={doExport} />}
          {isAdmin && (
            <>
              <Button variant="secondary" onClick={() => setImportOpen(true)}>
                {Icons.upload('w-4 h-4')} Bulk Import
              </Button>
              <Button onClick={() => setEditing({})}>
                {Icons.plus('w-4 h-4')} Add Student
              </Button>
            </>
          )}
        </>}
      />

      {/* Filters */}
      <Card noPad>
        <div className="flex flex-col sm:flex-row flex-wrap gap-3 p-4 sm:items-end">
          <div className="relative flex-1 min-w-0 sm:min-w-52">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{Icons.search('w-4 h-4')}</span>
            <input className={inputCls + ' pl-10'} placeholder="Search by name, roll no, ID, guardian…"
              value={q} onChange={e => { setPage(1); setQ(e.target.value); }} />
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
            <select className={inputCls + ' sm:w-auto'} value={classId} onChange={e => { setPage(1); setClassId(e.target.value); }}>
              <option value="">All classes</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.section ? ` (${c.section})` : ''}</option>)}
            </select>
            <select className={inputCls + ' sm:w-auto'} value={status} onChange={e => { setPage(1); setStatus(e.target.value); }}>
              <option value="">All status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <select className={inputCls + ' col-span-2 sm:w-auto'} value={sort} onChange={e => setSort(e.target.value)}>
              <option value="name">Name A–Z</option>
              <option value="admission">Admission No</option>
              <option value="id">Student ID</option>
              <option value="recent">Newest first</option>
            </select>
            {(q || classId || status) && (
              <Button variant="ghost" size="sm" className="col-span-2 sm:col-span-1" onClick={reset}>{Icons.refresh('w-3.5 h-3.5')} Reset</Button>
            )}
          </div>
        </div>
      </Card>

      {/* Mobile card list + Desktop table */}
      <Card noPad>
        {/* Mobile cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading && <Loading text="Loading students…" />}
          {!loading && rows.map(s => (
            <div key={s.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link to={`/students/${s.id}`} className="font-semibold text-slate-900 hover:text-brand-600 block truncate">
                    {s.name}
                  </Link>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-slate-500">
                    <span className="font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">{s.admission_no}</span>
                    {s.class_name && <Badge color="violet">{s.class_name}{s.section ? ` (${s.section})` : ''}</Badge>}
                  </div>
                </div>
                <StatusPill value={s.status} />
              </div>
              {(s.guardian_name || s.guardian_phone) && (
                <div className="text-xs text-slate-500">
                  Guardian: {s.guardian_name || '—'}{s.guardian_phone ? ` · ${s.guardian_phone}` : ''}
                </div>
              )}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-50">
                <Link to={`/students/${s.id}`}
                  className="flex-1 text-center text-xs font-medium bg-brand-50 text-brand-700 hover:bg-brand-100 py-2 px-3 rounded-xl">
                  View Profile
                </Link>
                {isAdmin && (
                  <>
                    <button onClick={() => setEditing(s)} className="text-slate-600 hover:bg-slate-100 p-2 rounded-xl border border-slate-200" title="Edit">
                      {Icons.edit('w-4 h-4')}
                    </button>
                    <button onClick={() => setDeactivating(s)}
                      className={`p-2 rounded-xl border ${s.status === 'active' ? 'text-red-500 border-red-100 hover:bg-red-50' : 'text-emerald-600 border-emerald-100 hover:bg-emerald-50'}`}
                      title={s.status === 'active' ? 'Deactivate' : 'Activate'}>
                      {s.status === 'active' ? Icons.trash('w-4 h-4') : Icons.check('w-4 h-4')}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm data-table">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left text-xs font-semibold text-slate-500 px-5 py-3.5">ID</th>
                <th className="text-left text-xs font-semibold text-slate-500 px-4 py-3.5">Roll No</th>
                <th className="text-left text-xs font-semibold text-slate-500 px-4 py-3.5">Student Name</th>
                <th className="text-left text-xs font-semibold text-slate-500 px-4 py-3.5">Class</th>
                <th className="text-left text-xs font-semibold text-slate-500 px-4 py-3.5">Guardian</th>
                <th className="text-left text-xs font-semibold text-slate-500 px-4 py-3.5">Admitted</th>
                <th className="text-left text-xs font-semibold text-slate-500 px-4 py-3.5">Status</th>
                {isAdmin && <th className="text-right text-xs font-semibold text-slate-500 px-5 py-3.5">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={8} className="py-10"><Loading text="Loading students…" /></td></tr>}
              {!loading && rows.map(s => (
                <tr key={s.id} className="border-b border-slate-50 hover:bg-slate-50/50 group">
                  <td className="px-5 py-3.5 text-xs text-slate-400 font-mono">{s.id}</td>
                  <td className="px-4 py-3.5 text-xs font-medium text-slate-600">{s.admission_no}</td>
                  <td className="px-4 py-3.5">
                    <Link to={`/students/${s.id}`} className="font-medium text-slate-800 hover:text-brand-600 transition-colors">{s.name}</Link>
                  </td>
                  <td className="px-4 py-3.5 text-sm text-slate-600">
                    {s.class_name ? <><span>{s.class_name}</span>{s.section ? <span className="text-slate-400 ml-1">({s.section})</span> : ''}</> : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-slate-600">{s.guardian_name || <span className="text-slate-300">—</span>}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-500">{s.admission_date}</td>
                  <td className="px-4 py-3.5"><StatusPill value={s.status} /></td>
                  {isAdmin && (
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button onClick={() => setEditing(s)} className="text-brand-600 hover:bg-brand-50 p-1.5 rounded-lg" title="Edit">
                          {Icons.edit('w-3.5 h-3.5')}
                        </button>
                        <button onClick={() => setDeactivating(s)} className={`p-1.5 rounded-lg ${s.status === 'active' ? 'text-red-500 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50'}`}
                          title={s.status === 'active' ? 'Deactivate' : 'Activate'}>
                          {s.status === 'active' ? Icons.trash('w-3.5 h-3.5') : Icons.check('w-3.5 h-3.5')}
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && rows.length === 0 && (
          <Empty title="No students found"
            message="Try adjusting your filters, or add students using the button above."
            action={isAdmin ? <Button onClick={() => setEditing({})}>+ Add First Student</Button> : null} />
        )}
        <div className="px-4 sm:px-5">
          <Pagination page={page} pages={pages} total={total} perPage={50} onChange={setPage} />
        </div>
      </Card>

      <StudentForm student={editing} classes={classes}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); load(); toast.success('Student saved successfully'); }} />

      <ImportModal open={importOpen} classes={classes}
        onClose={() => setImportOpen(false)}
        onImported={res => { setImportOpen(false); load(); toast.success(`Successfully imported ${res.imported} students`); }} />

      <ConfirmDialog
        open={!!deactivating}
        title={deactivating?.status === 'active' ? 'Deactivate Student' : 'Reactivate Student'}
        message={`${deactivating?.name} will be marked ${deactivating?.status === 'active' ? 'inactive' : 'active'}. All their records are preserved.`}
        confirmLabel={deactivating?.status === 'active' ? 'Deactivate' : 'Activate'}
        danger={deactivating?.status === 'active'}
        onClose={() => setDeactivating(null)}
        onConfirm={async () => {
          const s = deactivating; setDeactivating(null);
          try {
            await api.patch(`/students/${s.id}/status`, { status: s.status === 'active' ? 'inactive' : 'active' });
            toast.success('Status updated'); load();
          } catch (e) { toast.error(e.message); }
        }} />
    </div>
  );
}

function StudentForm({ student, classes, onClose, onSaved }) {
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const isNew = !!student && !student.id;

  useEffect(() => {
    setForm(student ? {
      admission_no: student.admission_no || '',
      name: student.name || '',
      class_id: student.class_id || '',
      guardian_name: student.guardian_name || '',
      guardian_phone: student.guardian_phone || '',
      admission_date: student.admission_date || new Date().toISOString().slice(0, 10),
    } : {});
    setError('');
  }, [student]);

  if (!student) return null;
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    setError(''); setLoading(true);
    try {
      const body = { ...form, class_id: form.class_id ? Number(form.class_id) : null };
      if (isNew) await api.post('/students', body);
      else await api.put(`/students/${student.id}`, body);
      onSaved();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal open={!!student} onClose={onClose}
      title={isNew ? 'Add New Student' : 'Edit Student'}
      subtitle={isNew ? 'Fill in the student details below' : student.name}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={loading} onClick={submit}>{isNew ? 'Add Student' : 'Save Changes'}</Button>
      </>}>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Admission / Roll No" required>
          <input className={inputCls} required placeholder="e.g. ADM-2024-001"
            value={form.admission_no || ''} onChange={e => set('admission_no', e.target.value)} />
        </Field>
        <Field label="Full Name" required>
          <input className={inputCls} required placeholder="Student's full name"
            value={form.name || ''} onChange={e => set('name', e.target.value)} />
        </Field>
        <Field label="Class">
          <select className={inputCls} value={form.class_id || ''} onChange={e => set('class_id', e.target.value)}>
            <option value="">— No class assigned —</option>
            {classes.filter(c => c.status === 'active').map(c =>
              <option key={c.id} value={c.id}>{c.name}{c.section ? ` (${c.section})` : ''}</option>)}
          </select>
        </Field>
        <Field label="Admission Date">
          <input type="date" className={inputCls} value={form.admission_date || ''}
            onChange={e => set('admission_date', e.target.value)} />
        </Field>
        <Field label="Guardian / Parent Name">
          <input className={inputCls} placeholder="Optional"
            value={form.guardian_name || ''} onChange={e => set('guardian_name', e.target.value)} />
        </Field>
        <Field label="Guardian Phone">
          <input className={inputCls} placeholder="Optional"
            value={form.guardian_phone || ''} onChange={e => set('guardian_phone', e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function ImportModal({ open, classes, onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState([]);
  const [errMsg, setErrMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => { setFile(null); setErrors([]); setErrMsg(''); }, [open]);

  const submit = async () => {
    if (!file) return;
    setLoading(true); setErrors([]); setErrMsg('');
    const fd = new FormData(); fd.append('file', file);
    try {
      const r = await fetch('/api/students/import', { method: 'POST', credentials: 'include', body: fd });
      const body = await r.json();
      if (!r.ok) { setErrMsg(body.error); setErrors(body.errors || []); }
      else onImported(body);
    } catch (e) { setErrMsg(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Bulk Import Students"
      subtitle="Upload an Excel or CSV file"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={loading} disabled={!file} onClick={submit}>Import Students</Button>
      </>}>
      <div className="space-y-5">
        <Alert type="info">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">Required columns (in any order):</p>
            <button type="button"
              onClick={() => {
                const sample = [{ admission_no: 'ADM-001', name: 'Aarav Sharma', class: classes[0]?.name || 'Class 10', section: classes[0]?.section || 'A', guardian_name: 'R. Sharma', guardian_phone: '9800000001', admission_date: new Date().toISOString().slice(0, 10) }];
                exportCSV(sample, [
                  { key: 'admission_no', label: 'Admission No' }, { key: 'name', label: 'Name' },
                  { key: 'class', label: 'Class' }, { key: 'section', label: 'Section' },
                  { key: 'guardian_name', label: 'Guardian Name' }, { key: 'guardian_phone', label: 'Guardian Phone' },
                  { key: 'admission_date', label: 'Admission Date' }
                ], 'student-import-template');
              }}
              className="text-xs font-semibold underline hover:text-brand-900">
              Download Sample CSV Template
            </button>
          </div>
          <code className="block mt-2 text-xs font-mono bg-brand-100 rounded-lg px-3 py-2 text-brand-800">
            Admission No, Name, Class, Section (optional), Guardian Name (optional), Guardian Phone (optional), Admission Date (optional)
          </code>
          <p className="mt-2 text-xs">Class and Section must exactly match existing classes. All rows are validated before any import — a single error blocks the entire file.</p>
        </Alert>

        <div className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${file ? 'border-brand-400 bg-brand-50' : 'border-slate-200 hover:border-brand-300'}`}
          onClick={() => document.getElementById('file-import').click()}>
          <input id="file-import" type="file" accept=".xlsx,.xls,.csv" className="hidden"
            onChange={e => setFile(e.target.files[0])} />
          {file
            ? <><div className="text-brand-600 font-medium text-sm">{file.name}</div>
                <div className="text-xs text-slate-500 mt-1">{(file.size / 1024).toFixed(0)} KB · Click to change</div></>
            : <><div className="text-slate-500 text-sm">{Icons.upload('w-6 h-6 mx-auto mb-2 text-slate-400')}Click to select an .xlsx or .csv file</div></>}
        </div>

        {errMsg && <Alert>{errMsg}</Alert>}
        {errors.length > 0 && (
          <div className="max-h-44 overflow-auto rounded-xl border border-red-100 bg-red-50 p-3 space-y-1">
            {errors.map((e, i) => <div key={i} className="text-xs text-red-600">{e}</div>)}
          </div>
        )}
      </div>
    </Modal>
  );
}
