import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Button, Card, Modal, Field, inputCls, Badge, StatusPill, Empty, Alert,
  useToast, ConfirmDialog, Icons, PageHeader, ExportMenu
} from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';

const COLS = [
  { key: 'name', label: 'Class', width: 16 },
  { key: 'section', label: 'Section', width: 12 },
  { key: 'academic_year', label: 'Year', width: 12 },
  { key: 'teachers', label: 'Teachers', width: 24 },
  { key: 'student_count', label: 'Students', width: 10 },
  { key: 'test_count', label: 'Tests', width: 8 },
  { key: 'status', label: 'Status', width: 10 },
];

export default function Classes() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [filterStatus, setFilterStatus] = useState('active');

  const load = useCallback(() => {
    api.get('/classes').then(d => setClasses(d.classes)).catch(e => toast.error(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (isAdmin) api.get('/users').then(d => setTeachers(d.users.filter(u => u.role === 'teacher' && u.is_active))).catch(() => {});
  }, [isAdmin]);

  const visible = classes.filter(c => !filterStatus || c.status === filterStatus);

  const doExport = fmt => {
    const meta = { title: 'Class List' };
    if (fmt === 'xlsx') exportExcel(visible, COLS, 'classes', meta);
    else if (fmt === 'csv') exportCSV(visible, COLS, 'classes');
    else exportPDF(visible, COLS, 'classes', meta);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Classes" subtitle={`${visible.length} class${visible.length !== 1 ? 'es' : ''}`}
        actions={<>
          <ExportMenu onExport={doExport} />
          {isAdmin && <Button onClick={() => setEditing({})}>{Icons.plus('w-4 h-4')} New Class</Button>}
        </>} />

      <div className="flex gap-2 items-center flex-wrap">
        {['active', 'archived', ''].map(s => (
          <button key={s} onClick={() => setFilterStatus(s)}
            className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-all ${filterStatus === s ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            {s === '' ? 'All' : s === 'active' ? 'Active' : 'Archived'}
          </button>
        ))}
        <span className="text-sm text-slate-400 ml-1">{visible.length} shown</span>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visible.map(c => (
          <div key={c.id} className="bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition-shadow flex flex-col">
            <div className="p-5 flex-1">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-slate-800">{c.name}</h3>
                  {c.section && <div className="text-xs text-slate-500 mt-0.5">Section / Batch: {c.section}</div>}
                  {c.academic_year && <div className="text-xs text-slate-400">{c.academic_year}</div>}
                </div>
                <StatusPill value={c.status} />
              </div>

              <div className="grid grid-cols-2 gap-3 my-4">
                <div className="bg-slate-50 rounded-xl p-3 text-center">
                  <div className="text-xl font-bold text-brand-700">{c.student_count}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Students</div>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 text-center">
                  <div className="text-xl font-bold text-brand-700">{c.test_count}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Tests</div>
                </div>
              </div>

              {c.teachers && (
                <div className="text-xs text-slate-500">
                  <span className="font-medium text-slate-600">Teachers:</span> {c.teachers}
                </div>
              )}
            </div>

            <div className="px-5 pb-4 flex flex-wrap gap-2 border-t border-slate-50 pt-3">
              <Link to={`/students?class=${c.id}`}
                className="text-xs text-brand-600 hover:bg-brand-50 px-3 py-1.5 rounded-lg border border-brand-100 transition-colors">
                View Students
              </Link>
              <Link to={`/tests?class=${c.id}`}
                className="text-xs text-brand-600 hover:bg-brand-50 px-3 py-1.5 rounded-lg border border-brand-100 transition-colors">
                View Tests
              </Link>
              {isAdmin && (
                <>
                  <button onClick={() => setEditing(c)}
                    className="text-xs text-slate-600 hover:bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 transition-colors">
                    Edit
                  </button>
                  <button onClick={() => setAssigning(c)}
                    className="text-xs text-slate-600 hover:bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 transition-colors">
                    Assign Teachers
                  </button>
                  <button onClick={() => setDeleting(c)}
                    className="text-xs text-red-500 hover:bg-red-50 px-3 py-1.5 rounded-lg border border-red-100 transition-colors ml-auto">
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>
        ))}

        {visible.length === 0 && (
          <div className="sm:col-span-2 lg:col-span-3">
            <Empty title="No classes found"
              message="Create a new class to get started."
              action={isAdmin ? <Button onClick={() => setEditing({})}>{Icons.plus('w-4 h-4')} New Class</Button> : null} />
          </div>
        )}
      </div>

      <ClassForm cls={editing} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); load(); toast.success('Class saved'); }} />
      <TeacherAssign classObj={assigning} teachers={teachers}
        onClose={() => setAssigning(null)}
        onSaved={() => { setAssigning(null); load(); toast.success('Teacher assignments updated'); }} />
      <ConfirmDialog open={!!deleting} danger title="Delete Class"
        message={`Delete "${deleting?.name}${deleting?.section ? ` (${deleting?.section})` : ''}"? If the class has students or tests it will be archived rather than permanently deleted, and all records will be preserved.`}
        confirmLabel="Delete / Archive"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            const r = await api.del(`/classes/${deleting.id}`);
            toast.success(r.archived ? 'Class archived (has existing records)' : 'Class deleted');
            load();
          } catch (e) { toast.error(e.message); }
          setDeleting(null);
        }} />
    </div>
  );
}

function ClassForm({ cls, onClose, onSaved }) {
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const isNew = !!cls && !cls.id;

  useEffect(() => {
    setForm(cls ? { name: cls.name || '', section: cls.section || '', academic_year: cls.academic_year || '', notes: cls.notes || '' } : {});
    setError('');
  }, [cls]);
  if (!cls) return null;
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    setError('');
    try {
      if (cls.id) await api.put(`/classes/${cls.id}`, form);
      else await api.post('/classes', form);
      onSaved();
    } catch (e) { setError(e.message); }
  };

  return (
    <Modal open={!!cls} onClose={onClose}
      title={isNew ? 'Create New Class' : 'Edit Class'}
      subtitle={isNew ? 'Enter the class details' : cls.name}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>{isNew ? 'Create Class' : 'Save Changes'}</Button></>}>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="space-y-4">
        <Field label="Class Name" required>
          <input className={inputCls} required placeholder="e.g. Class 10, Grade 11, Batch A" value={form.name || ''} onChange={e => set('name', e.target.value)} />
        </Field>
        <Field label="Section / Batch" hint="e.g. A, B, Science, Commerce">
          <input className={inputCls} placeholder="Optional" value={form.section || ''} onChange={e => set('section', e.target.value)} />
        </Field>
        <Field label="Academic Year">
          <input className={inputCls} placeholder="e.g. 2025–26" value={form.academic_year || ''} onChange={e => set('academic_year', e.target.value)} />
        </Field>
        <Field label="Notes">
          <textarea className={inputCls} rows={2} placeholder="Optional notes" value={form.notes || ''} onChange={e => set('notes', e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function TeacherAssign({ classObj, teachers, onClose, onSaved }) {
  const toast = useToast();
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (classObj) {
      api.get(`/classes/${classObj.id}/teachers`)
        .then(d => setSelected(d.teachers.map(t => t.id)))
        .catch(() => setSelected([]));
    }
  }, [classObj]);
  if (!classObj) return null;

  const toggle = id => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);

  const save = async () => {
    setLoading(true);
    try {
      await api.put(`/classes/${classObj.id}/teachers`, { teacher_ids: selected });
      onSaved();
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal open={!!classObj} onClose={onClose}
      title="Assign Teachers"
      subtitle={`${classObj.name}${classObj.section ? ` (${classObj.section})` : ''}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={loading} onClick={save}>Save Assignments</Button></>}>
      <p className="text-sm text-slate-500 mb-4">Only selected teachers will be able to see this class, its students and its tests.</p>
      {teachers.length === 0
        ? <Empty title="No teachers yet" message="Create teacher accounts in Teachers & Users first." />
        : <div className="space-y-2">
            {teachers.map(t => (
              <label key={t.id} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${selected.includes(t.id) ? 'border-brand-300 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                <input type="checkbox" className="w-4 h-4 accent-brand-600" checked={selected.includes(t.id)} onChange={() => toggle(t.id)} />
                <div className="flex-1">
                  <div className="text-sm font-medium text-slate-800">{t.full_name}</div>
                  <div className="text-xs text-slate-400">@{t.username} · {t.assigned_classes} class{t.assigned_classes !== 1 ? 'es' : ''} assigned</div>
                </div>
                {selected.includes(t.id) && Icons.check('w-4 h-4 text-brand-600')}
              </label>
            ))}
          </div>}
    </Modal>
  );
}
