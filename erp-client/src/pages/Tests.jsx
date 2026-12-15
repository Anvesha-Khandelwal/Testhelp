import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Button, Card, Modal, Field, inputCls, StatusPill, Empty, Loading, Alert,
  useToast, ConfirmDialog, Icons, PageHeader, Pagination, ExportMenu, Tabs, Badge
} from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';
import QuestionPaperPanel from '../components/QuestionPaperPanel.jsx';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(searchParams.get('tab') || 'tests');
  const [tests, setTests] = useState([]);
  const [classes, setClasses] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [classId, setClassId] = useState(searchParams.get('class') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null); // null | {} (new) | test object (edit)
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
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doExport = fmt => {
    if (!canExport) { toast.error('Export not permitted'); return; }
    const meta = { title: 'Tests List' };
    if (fmt === 'xlsx') exportExcel(tests, COLS, 'tests', meta);
    else if (fmt === 'csv') exportCSV(tests, COLS, 'tests');
    else exportPDF(tests, COLS, 'tests', meta);
  };

  const changeTab = k => {
    setTab(k);
    const next = new URLSearchParams(searchParams);
    if (k === 'tests') next.delete('tab'); else next.set('tab', k);
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Tests & Question Papers" subtitle={`${total} test${total !== 1 ? 's' : ''} total`}
        actions={<>
          {canExport && tab === 'tests' && <ExportMenu onExport={doExport} />}
          {canCreate && <Button onClick={() => setEditing({})}>{Icons.plus('w-4 h-4')} New Test</Button>}
        </>} />

      <Tabs
        active={tab}
        onChange={changeTab}
        tabs={[
          { key: 'tests', label: 'All Tests', badge: total },
          { key: 'papers', label: 'Question Papers & Repeat Checker' },
        ]}
      />

      {tab === 'papers' ? (
        <QuestionPaperPanel classes={classes} tests={tests} />
      ) : (
        <>
          <Card noPad>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 p-4 sm:items-end">
              <div className="relative flex-1 min-w-0 sm:min-w-52">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{Icons.search('w-4 h-4')}</span>
                <input className={inputCls + ' pl-10'} placeholder="Search test name, code, subject…"
                  value={q} onChange={e => { setPage(1); setQ(e.target.value); }} />
              </div>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                <select className={inputCls + ' sm:w-auto'} value={classId} onChange={e => { setPage(1); setClassId(e.target.value); }}>
                  <option value="">All classes</option>
                  {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.section ? ` (${c.section})` : ''}</option>)}
                </select>
                <select className={inputCls + ' sm:w-auto'} value={status} onChange={e => { setPage(1); setStatus(e.target.value); }}>
                  <option value="">All status</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                </select>
                {(q || classId || status) && (
                  <Button variant="ghost" size="sm" className="col-span-2 sm:col-span-1"
                    onClick={() => { setQ(''); setClassId(''); setStatus(''); setPage(1); }}>
                    {Icons.refresh('w-3.5 h-3.5')} Reset
                  </Button>
                )}
              </div>
            </div>
          </Card>

          <Card noPad>
            {/* Mobile card list */}
            <div className="md:hidden divide-y divide-slate-100">
              {loading && <Loading text="Loading tests…" />}
              {!loading && tests.map(t => (
                <div key={t.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">{t.test_code}</span>
                        <Badge color="blue">{t.subject}</Badge>
                        {t.paper_count > 0 && <Badge color="violet">{t.paper_count} Paper</Badge>}
                      </div>
                      <Link to={`/tests/${t.id}`} className="block font-semibold text-slate-900 mt-1.5 hover:text-brand-600">
                        {t.name}
                      </Link>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">{t.classes}</div>
                    </div>
                    <StatusPill value={t.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                    <span>{t.test_date} · Max {t.max_marks} (Pass {t.pass_marks})</span>
                    <span className="font-medium text-slate-700">{t.appeared || 0} appeared</span>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-50">
                    <Link to={`/tests/${t.id}`}
                      className="flex-1 text-center text-xs font-medium bg-brand-50 text-brand-700 hover:bg-brand-100 py-2 px-3 rounded-xl transition-colors">
                      Open Test & Paper
                    </Link>
                    {canCreate && (
                      <button onClick={() => setEditing(t)} className="text-slate-600 hover:bg-slate-100 p-2 rounded-xl border border-slate-200" title="Edit">
                        {Icons.edit('w-4 h-4')}
                      </button>
                    )}
                    {isAdmin && (
                      <button onClick={() => setDeleting(t)} className="text-red-500 hover:bg-red-50 p-2 rounded-xl border border-red-100" title="Delete">
                        {Icons.trash('w-4 h-4')}
                      </button>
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
                        <div className="flex items-center gap-2">
                          <Link to={`/tests/${t.id}`} className="font-medium text-slate-800 hover:text-brand-600 transition-colors">{t.name}</Link>
                          {t.paper_count > 0 && (
                            <span title="Question paper uploaded" className="text-[11px] bg-violet-50 text-violet-700 border border-violet-200 px-2 py-0.5 rounded-full font-medium">
                              Paper
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-slate-600">{t.subject}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 max-w-36 truncate">{t.classes}</td>
                      <td className="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{t.test_date}</td>
                      <td className="px-4 py-3.5 text-sm text-slate-600 whitespace-nowrap">{t.max_marks} / {t.pass_marks}</td>
                      <td className="px-4 py-3.5 text-sm font-medium text-slate-700">{t.appeared || 0}</td>
                      <td className="px-4 py-3.5"><StatusPill value={t.status} /></td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link to={`/tests/${t.id}`} className="text-brand-600 hover:bg-brand-50 px-2.5 py-1.5 rounded-lg text-xs font-medium">Open</Link>
                          {canCreate && (
                            <button onClick={() => setEditing(t)} className="text-slate-500 hover:text-brand-600 hover:bg-slate-100 p-1.5 rounded-lg" title="Edit">
                              {Icons.edit('w-3.5 h-3.5')}
                            </button>
                          )}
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
            </div>

            {!loading && tests.length === 0 && (
              <Empty title="No tests found"
                message="Create a new test to get started."
                action={canCreate ? <Button onClick={() => setEditing({})}>+ Create Test</Button> : null} />
            )}
            <div className="px-4 sm:px-5">
              <Pagination page={page} pages={pages} total={total} perPage={25} onChange={setPage} />
            </div>
          </Card>
        </>
      )}

      <TestFormModal test={editing} classes={classes}
        onClose={() => setEditing(null)}
        onSaved={(msg) => { setEditing(null); load(); toast.success(msg); }} />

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

function TestFormModal({ test, classes, onClose, onSaved }) {
  const isNew = !!test && !test.id;
  const [form, setForm] = useState({ name: '', subject: '', test_date: '', max_marks: 100, pass_marks: 35, description: '', class_ids: [] });
  const [paperFile, setPaperFile] = useState(null);
  const [paperText, setPaperText] = useState('');
  const [repeatPreview, setRepeatPreview] = useState(null);
  const [prevQuestions, setPrevQuestions] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!test) return;
    const ids = test.class_id_list ? String(test.class_id_list).split(',').map(Number).filter(Boolean) : [];
    setForm({
      name: test.name || '',
      subject: test.subject || '',
      test_date: test.test_date || new Date().toISOString().slice(0, 10),
      max_marks: test.max_marks ?? 100,
      pass_marks: test.pass_marks ?? 35,
      description: test.description || '',
      class_ids: ids
    });
    setPaperFile(null);
    setPaperText('');
    setRepeatPreview(null);
    setPrevQuestions([]);
    setError('');
  }, [test]);

  // Live lookup of questions asked in previous tests for the typed subject
  useEffect(() => {
    if (!test || !form.subject.trim()) { setPrevQuestions([]); return; }
    const timer = setTimeout(() => {
      api.get(`/question-papers/questions?subject=${encodeURIComponent(form.subject.trim())}&limit=5`)
        .then(d => setPrevQuestions(d.questions || []))
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [test, form.subject]);

  if (!test) return null;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggleCls = id => setForm(f => ({
    ...f, class_ids: f.class_ids.includes(id) ? f.class_ids.filter(x => x !== id) : [...f.class_ids, id]
  }));
  const active = classes.filter(c => c.status === 'active');

  const checkPaperFile = async f => {
    setPaperFile(f || null);
    if (!f) { setRepeatPreview(null); return; }
    try {
      const fd = new FormData();
      fd.append('file', f);
      if (form.subject) fd.append('subject', form.subject);
      const res = await api.upload('/question-papers/parse-and-check', fd);
      if (res.extracted_text) setPaperText(res.extracted_text);
      setRepeatPreview(res);
    } catch {}
  };

  const submit = async () => {
    setError(''); setLoading(true);
    try {
      const payload = {
        ...form,
        max_marks: Number(form.max_marks),
        pass_marks: Number(form.pass_marks),
        class_ids: form.class_ids.map(Number)
      };
      let savedTestId = test.id;
      if (isNew) {
        const res = await api.post('/tests', payload);
        savedTestId = res.id;
      } else {
        await api.put(`/tests/${test.id}`, payload);
      }

      // If user also attached a question paper during creation, upload it right away
      if (isNew && savedTestId && (paperFile || paperText.trim())) {
        const fd = new FormData();
        if (paperFile) fd.append('file', paperFile);
        fd.append('title', `${form.name.trim()} — Question Paper`);
        fd.append('subject', form.subject.trim());
        fd.append('test_id', savedTestId);
        if (form.class_ids.length === 1) fd.append('class_id', form.class_ids[0]);
        fd.append('paper_date', form.test_date);
        if (paperText.trim()) fd.append('extracted_text', paperText.trim());
        await api.upload('/question-papers', fd);
      }
      onSaved(isNew ? 'Test created successfully' : 'Test updated successfully');
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal open={!!test} onClose={onClose}
      title={isNew ? 'Create New Test' : `Edit Test — ${test.test_code}`}
      subtitle={isNew ? 'Set up test details, view past questions, and optionally attach the question paper' : test.name}
      wide
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={loading} onClick={submit}>{isNew ? 'Create Test' : 'Save Changes'}</Button></>}>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="space-y-4">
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

        {/* Reminder of questions from previous tests in this subject */}
        {prevQuestions.length > 0 && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-2">
            <div className="text-xs font-semibold text-amber-900">
              Recent questions already asked in {form.subject} (last test reference):
            </div>
            <ul className="space-y-1 text-xs text-amber-800">
              {prevQuestions.map(q => (
                <li key={q.id} className="truncate">
                  <span className="font-mono font-semibold mr-1">{q.test_code || q.asked_date}:</span>
                  {q.question_text}
                </li>
              ))}
            </ul>
          </div>
        )}

        {isNew && (
          <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60 space-y-3">
            <div className="text-sm font-semibold text-slate-800">Upload Question Paper (optional)</div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:border-brand-300 cursor-pointer">
                {Icons.upload('w-4 h-4 text-brand-600')}
                <span>{paperFile ? paperFile.name : 'Choose PDF / Word / Text / Image'}</span>
                <input type="file" className="hidden" accept=".pdf,.docx,.doc,.txt,.csv,.xlsx,.xls,.png,.jpg,.jpeg,.webp"
                  onChange={e => checkPaperFile(e.target.files?.[0])} />
              </label>
              {repeatPreview && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <Badge color="red">{repeatPreview.summary?.exact_repeats || 0} Exact Repeat</Badge>
                  <Badge color="amber">{repeatPreview.summary?.similar_repeats || 0} Similar</Badge>
                  <Badge color="green">{repeatPreview.summary?.fresh || 0} Fresh</Badge>
                </div>
              )}
            </div>
            <textarea className={inputCls + ' font-mono text-xs'} rows={2}
              placeholder="Or paste questions here to index them & check repeats..."
              value={paperText} onChange={e => setPaperText(e.target.value)} />
          </div>
        )}

        <Field label="Description (optional)">
          <textarea className={inputCls} rows={2} placeholder="Any notes or instructions for this test"
            value={form.description} onChange={e => set('description', e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
