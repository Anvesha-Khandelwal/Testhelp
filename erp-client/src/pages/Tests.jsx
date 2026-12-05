import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Button, Card, Modal, Field, inputCls, StatusPill, Empty, Loading, Alert,
  useToast, ConfirmDialog, Icons, PageHeader, Pagination, ExportMenu
} from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';

const COLS = [
  { key: 'test_code', label: 'Test ID', width: 10 }, { key: 'name', label: 'Test Name', width: 24 },
  { key: 'subject', label: 'Subject', width: 16 }, { key: 'classes', label: 'Classes', width: 20 },
  { key: 'test_date', label: 'Date', width: 12 }, { key: 'max_marks', label: 'Max Marks', width: 10 },
  { key: 'pass_marks', label: 'Pass Marks', width: 10 }, { key: 'status', label: 'Status', width: 12 },
  { key: 'appeared', label: 'Appeared', width: 10 },
];

export default function Tests() {
  const { isAdmin, can } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [tests, setTests] = useState([]);
  const [classes, setClasses] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [classId, setClassId] = useState(searchParams.get('class') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const canCreate = isAdmin || can('can_create_tests');
  const canExport = isAdmin || can('can_export');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ q, class_id: classId, status, page, per_page: 25 });
      const d = await api.get('/tests?' + p);
      setTests(d.tests); setTotal(d.total); setPages(d.pages); setPage(d.page);
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, [q, classId, status, page]);

  useEffect(() => { api.get('/classes').then(d => setClasses(d.classes)).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const doExport = fmt => {
    if (!canExport) { toast.error('Export not permitted'); return; }
    const meta = { title: 'Tests List' };
    if (fmt === 'xlsx') exportExcel(tests, COLS, 'tests', meta);
    else if (fmt === 'csv') exportCSV(tests, COLS, 'tests');
    else exportPDF(tests, COLS, 'tests', meta);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Tests" subtitle={`${total} test${total !== 1 ? 's' : ''} total`}
        actions={<>
          {canExport && <ExportMenu onExport={doExport} />}
          {canCreate && <Button onClick={() => setCreating(true)}>{Icons.plus('w-4 h-4')} New Test</Button>}
        </>} />

      <Card noPad>
        <div className="flex flex-wrap gap-3 p-4 items-end">
          <div className="relative flex-1 min-w-52">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{Icons.search('w-4 h-4')}</span>
            <input className={inputCls + ' pl-10'} placeholder="Search test name, code, subject…"
              value={q} onChange={e => { setPage(1); setQ(e.target.value); }} />
          </div>
          <div className="flex flex-wrap gap-2">
            <select className={inputCls + ' w-auto'} value={classId} onChange={e => { setPage(1); setClassId(e.target.value); }}>
              <option value="">All classes</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.section ? ` (${c.section})` : ''}</option>)}
            </select>
            <select className={inputCls + ' w-auto'} value={status} onChange={e => { setPage(1); setStatus(e.target.value); }}>
              <option value="">All status</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
            </select>
            {(q || classId || status) && (
              <Button variant="ghost" size="sm" onClick={() => { setQ(''); setClassId(''); setStatus(''); setPage(1); }}>
                {Icons.refresh('w-3.5 h-3.5')} Reset
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card noPad>
        <div className="overflow-x-auto">
          <table className="w-full text-sm data-table">
            <thead>
              <tr className="border-b border-slate-100">
                {['Code','Test Name','Subject','Classes','Date','Max / Pass','Appeared','Status',''].map(h => (
                  <th key={h} className="text-left text-xs font-semibold text-slate-500 px-4 py-3.5 first:pl-5 last:pr-5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={9}><Loading /></td></tr>}
              {!loading && tests.map(t => (
                <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50/50 group">
                  <td className="pl-5 py-3.5 text-xs font-mono text-slate-400">{t.test_code}</td>
                  <td className="px-4 py-3.5">
                    <Link to={`/tests/${t.id}`} className="font-medium text-slate-800 hover:text-brand-600 transition-colors">{t.name}</Link>
                  </td>
                  <td className="px-4 py-3.5 text-sm text-slate-600">{t.subject}</td>
                  <td className="px-4 py-3.5 text-xs text-slate-500 max-w-36 truncate">{t.classes}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{t.test_date}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{t.max_marks} / {t.pass_marks}</td>
                  <td className="px-4 py-3.5 text-sm font-medium text-slate-700">{t.appeared || 0}</td>
                  <td className="px-4 py-3.5"><StatusPill value={t.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Link to={`/tests/${t.id}`} className="text-brand-600 hover:bg-brand-50 p-1.5 rounded-lg text-xs font-medium">Open</Link>
                      {isAdmin && (
                        <button onClick={() => setDeleting(t)} className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg" title="Delete">
                          {Icons.trash('w-3.5 h-3.5')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && tests.length === 0 && (
            <Empty title="No tests found"
              message="Create a new test to get started."
              action={canCreate ? <Button onClick={() => setCreating(true)}>+ Create Test</Button> : null} />
          )}
        </div>
        <div className="px-5">
          <Pagination page={page} pages={pages} total={total} perPage={25} onChange={setPage} />
        </div>
      </Card>

      <CreateTestModal open={creating} classes={classes}
        onClose={() => setCreating(false)}
        onSaved={() => { setCreating(false); load(); toast.success('Test created successfully'); }} />

      <ConfirmDialog open={!!deleting} danger title="Delete Test"
        message={`Delete "${deleting?.name}" (${deleting?.test_code})? This is only possible if no attendance or marks have been entered.`}
        confirmLabel="Delete Test"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try { await api.del(`/tests/${deleting.id}`); toast.success('Test deleted'); load(); }
          catch (e) { toast.error(e.message); }
          setDeleting(null);
        }} />
    </div>
  );
}

function CreateTestModal({ open, classes, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', subject: '', test_date: '', max_marks: 100, pass_marks: 35, description: '', class_ids: [] });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) setForm({ name: '', subject: '', test_date: new Date().toISOString().slice(0, 10), max_marks: 100, pass_marks: 35, description: '', class_ids: [] });
    setError('');
  }, [open]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggleCls = id => setForm(f => ({
    ...f, class_ids: f.class_ids.includes(id) ? f.class_ids.filter(x => x !== id) : [...f.class_ids, id]
  }));
  const active = classes.filter(c => c.status === 'active');

  const submit = async () => {
    setError(''); setLoading(true);
    try {
      await api.post('/tests', { ...form, max_marks: Number(form.max_marks), pass_marks: Number(form.pass_marks), class_ids: form.class_ids.map(Number) });
      onSaved();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create New Test" subtitle="Set up the test details and assign classes" wide
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={loading} onClick={submit}>Create Test</Button></>}>
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Test Name" required>
            <input className={inputCls} placeholder="e.g. Unit Test 1, Midterm Exam" value={form.name} onChange={e => set('name', e.target.value)} />
          </Field>
          <Field label="Subject" required>
            <input className={inputCls} placeholder="e.g. Mathematics, Science" value={form.subject} onChange={e => set('subject', e.target.value)} />
          </Field>
          <Field label="Test Date" required>
            <input type="date" className={inputCls} value={form.test_date} onChange={e => set('test_date', e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Max Marks" required>
              <input type="number" min="1" className={inputCls} value={form.max_marks} onChange={e => set('max_marks', e.target.value)} />
            </Field>
            <Field label="Pass Marks">
              <input type="number" min="0" className={inputCls} value={form.pass_marks} onChange={e => set('pass_marks', e.target.value)} />
            </Field>
          </div>
        </div>

        <Field label="Assign to Classes" required hint="Select one or more classes for this test">
          {active.length === 0
            ? <Alert type="info">No active classes. Create a class first.</Alert>
            : <div className="flex flex-wrap gap-2 mt-1">
                {active.map(c => {
                  const sel = form.class_ids.includes(c.id);
                  return (
                    <button key={c.id} type="button" onClick={() => toggleCls(c.id)}
                      className={`px-3.5 py-2 rounded-xl text-sm border font-medium transition-all ${sel ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-300 hover:text-brand-700'}`}>
                      {c.name}{c.section ? ` (${c.section})` : ''}
                    </button>
                  );
                })}
              </div>}
        </Field>

        <Field label="Description (optional)">
          <textarea className={inputCls} rows={2} placeholder="Any notes or instructions for this test"
            value={form.description} onChange={e => set('description', e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
