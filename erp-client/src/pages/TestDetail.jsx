import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Button, Card, Field, inputCls, Badge, StatusPill, Empty, Loading, Alert,
  useToast, ConfirmDialog, Icons, Tabs, ExportMenu
} from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';

const ATT_COLORS = { present: 'green', absent: 'red', excused: 'amber' };

export default function TestDetail() {
  const { id } = useParams();
  const { isAdmin, can } = useAuth();
  const toast = useToast();
  const [test, setTest] = useState(null);
  const [roster, setRoster] = useState([]);
  const [tab, setTab] = useState('attendance');
  const [q, setQ] = useState('');
  const [attDirty, setAttDirty] = useState(false);
  const [att, setAtt] = useState({});
  const [marks, setMarks] = useState({});
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [confirmSaveMarks, setConfirmSaveMarks] = useState(false);
  const [savingAtt, setSavingAtt] = useState(false);
  const [savingMarks, setSavingMarks] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const canEdit = isAdmin || can('can_edit_marks');
  const canExport = isAdmin || can('can_export');

  const load = useCallback(async () => {
    try {
      const d = await api.get(`/tests/${id}/roster`);
      setTest(d.test);
      setRoster(d.roster);
      const a = {}, m = {};
      d.roster.forEach(r => {
        if (r.attendance) a[r.id] = r.attendance;
        if (r.marks_obtained != null) m[r.id] = String(r.marks_obtained);
      });
      setAtt(a); setMarks(m); setAttDirty(false);
    } catch (e) { toast.error(e.message); }
    finally { setPageLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (!q) return roster;
    const l = q.toLowerCase();
    return roster.filter(r => r.name.toLowerCase().includes(l) || r.admission_no.toLowerCase().includes(l));
  }, [roster, q]);

  const attCounts = useMemo(() => {
    const vals = Object.values(att);
    return { present: vals.filter(v => v === 'present').length, absent: vals.filter(v => v === 'absent').length,
      excused: vals.filter(v => v === 'excused').length, marked: vals.length };
  }, [att]);

  const marksStats = useMemo(() => {
    const vals = roster
      .filter(r => att[r.id] !== 'absent' && marks[r.id] !== undefined && marks[r.id] !== '')
      .map(r => Number(marks[r.id])).filter(n => !isNaN(n) && n >= 0);
    if (!vals.length) return null;
    return { count: vals.length, avg: (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1), high: Math.max(...vals), low: Math.min(...vals) };
  }, [roster, marks, att]);

  if (pageLoading) return <Loading text="Loading test…" />;
  if (!test) return <Empty title="Test not found" />;

  const markAllPresent = () => {
    const a = {};
    roster.forEach(r => a[r.id] = 'present');
    setAtt(a); setAttDirty(true);
  };

  const saveAttendance = async (overwrite = false) => {
    setSavingAtt(true);
    const entries = roster.map(r => ({ student_id: r.id, status: att[r.id] || 'present' }));
    try {
      await api.post(`/tests/${id}/attendance`, { entries, overwrite });
      toast.success('Attendance saved successfully');
      await load();
    } catch (e) {
      if (e.status === 409) { setConfirmOverwrite(true); return; }
      toast.error(e.message);
    } finally { setSavingAtt(false); }
  };

  const saveMarks = async () => {
    setSavingMarks(true);
    const entries = roster.map(r => ({
      student_id: r.id,
      marks: (marks[r.id] === undefined || marks[r.id] === '') ? null : Number(marks[r.id])
    }));
    try {
      await api.post(`/tests/${id}/marks`, { entries });
      toast.success('Marks saved — test marked completed');
      await load();
    } catch (e) { toast.error(e.message); }
    finally { setSavingMarks(false); setConfirmSaveMarks(false); }
  };

  const marksError = sid => {
    const m = marks[sid];
    if (m === undefined || m === '') return null;
    const n = Number(m);
    if (isNaN(n) || n < 0) return 'Invalid';
    if (n > test.max_marks) return `Max is ${test.max_marks}`;
    return null;
  };

  async function doExport(fmt) {
    try {
      const d = await api.get(`/reports/test/${id}/results`);
      const rows = d.rows.map(r => ({
        student_id: r.student_id, admission_no: r.admission_no, name: r.name, class: r.class,
        attendance: r.attendance, marks_obtained: r.marks_obtained ?? '',
        max_marks: d.test.max_marks, percentage: r.percentage ?? '',
        rank: r.rank ?? '', result: r.result ?? ''
      }));
      const cols = [
        { key: 'student_id', label: 'ID' }, { key: 'admission_no', label: 'Roll No' }, { key: 'name', label: 'Name' },
        { key: 'class', label: 'Class' }, { key: 'attendance', label: 'Attendance' }, { key: 'marks_obtained', label: 'Marks' },
        { key: 'max_marks', label: 'Max' }, { key: 'percentage', label: '%' }, { key: 'rank', label: 'Rank' }, { key: 'result', label: 'Result' }
      ];
      const org = await api.get('/org').catch(() => ({ organization: {} }));
      const meta = { orgName: org.organization?.name, title: `${d.test.name} — Results`, subtitle: `${d.test.subject} · ${d.test.test_date} · Code ${d.test.test_code}` };
      if (fmt === 'xlsx') exportExcel(rows, cols, `results-${d.test.test_code}`, meta);
      else if (fmt === 'csv') exportCSV(rows, cols, `results-${d.test.test_code}`);
      else exportPDF(rows, cols, `results-${d.test.test_code}`, meta);
    } catch (e) { toast.error(e.message); }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <Link to="/tests" className="inline-flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700 mb-3">
          {Icons.arrowLeft('w-4 h-4')} Back to Tests
        </Link>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{test.name}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="text-xs font-mono bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">{test.test_code}</span>
              <Badge color="blue">{test.subject}</Badge>
              <span className="text-sm text-slate-500">{test.test_date}</span>
              <span className="text-sm text-slate-500">Max {test.max_marks} · Pass {test.pass_marks}</span>
              <StatusPill value={test.status} />
            </div>
          </div>
          {canExport && <ExportMenu onExport={doExport} />}
        </div>
      </div>

      {/* Tabs */}
      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[{ key: 'attendance', label: 'Attendance' }, { key: 'marks', label: 'Marks & Results' }]}
      />

      {/* Attendance Tab */}
      {tab === 'attendance' && (
        <Card title="Student Attendance" subtitle={`${roster.length} students enrolled`}
          actions={<>
            {canEdit && <>
              <Button variant="secondary" size="sm" onClick={markAllPresent}>Mark All Present</Button>
              <Button size="sm" loading={savingAtt} disabled={!attDirty && !roster.some(r => r.attendance)} onClick={() => saveAttendance(false)}>
                Save Attendance
              </Button>
            </>}
          </>}>

          {/* Summary chips */}
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 text-slate-700 px-3 py-1.5 rounded-full">
              <span className="w-2 h-2 rounded-full bg-slate-400" /> Total {roster.length}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-100">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Present {attCounts.present}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-red-50 text-red-700 px-3 py-1.5 rounded-full border border-red-100">
              <span className="w-2 h-2 rounded-full bg-red-500" /> Absent {attCounts.absent}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-amber-50 text-amber-700 px-3 py-1.5 rounded-full border border-amber-100">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Excused {attCounts.excused}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-brand-50 text-brand-700 px-3 py-1.5 rounded-full border border-brand-100">
              Marked {attCounts.marked}/{roster.length}
            </span>
          </div>

          {/* Search */}
          <div className="relative mb-4 max-w-sm">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{Icons.search('w-4 h-4')}</span>
            <input className={inputCls + ' pl-10'} placeholder="Search student…" value={q} onChange={e => setQ(e.target.value)} />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm data-table">
              <thead>
                <tr className="border-b border-slate-100">
                  {['ID','Roll No','Student Name','Class','Attendance'].map(h => (
                    <th key={h} className="text-left text-xs font-semibold text-slate-500 px-4 py-3 first:pl-5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => {
                  const a = att[r.id];
                  return (
                    <tr key={r.id} className={`border-b border-slate-50 ${a === 'absent' ? 'bg-red-50/30' : ''}`}>
                      <td className="pl-5 py-3 text-xs text-slate-400 font-mono">{r.id}</td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-600">{r.admission_no}</td>
                      <td className="px-4 py-3">
                        <Link to={`/students/${r.id}`} className="font-medium text-slate-800 hover:text-brand-600 transition-colors">{r.name}</Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500">{r.class_name}{r.section ? ` (${r.section})` : ''}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5">
                          {['present', 'absent', 'excused'].map(s => {
                            const isActive = a === s;
                            const styles = {
                              present: isActive ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-500 border-slate-200 hover:border-emerald-300 hover:text-emerald-700',
                              absent: isActive ? 'bg-red-600 text-white border-red-600' : 'bg-white text-slate-500 border-slate-200 hover:border-red-300 hover:text-red-700',
                              excused: isActive ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-slate-500 border-slate-200 hover:border-amber-300 hover:text-amber-700',
                            };
                            return (
                              <button key={s} disabled={!canEdit}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all disabled:opacity-50 ${styles[s]}`}
                                onClick={() => { setAtt(a => ({ ...a, [r.id]: s })); setAttDirty(true); }}>
                                {s.charAt(0).toUpperCase() + s.slice(1)}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length === 0 && <Empty title="No students match" />}
          </div>
        </Card>
      )}

      {/* Marks Tab */}
      {tab === 'marks' && (
        <Card title="Marks Entry" subtitle={`Max marks: ${test.max_marks} · Pass marks: ${test.pass_marks}`}
          actions={<>
            {canEdit && <Button size="sm" loading={savingMarks} onClick={() => setConfirmSaveMarks(true)}>Save Marks</Button>}
          </>}>

          {/* Stats bar */}
          {marksStats && (
            <div className="flex flex-wrap gap-2 mb-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-brand-50 text-brand-700 px-3 py-1.5 rounded-full border border-brand-100">Scored: {marksStats.count}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 text-slate-700 px-3 py-1.5 rounded-full">Avg: {marksStats.avg}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-100">Highest: {marksStats.high}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-amber-50 text-amber-700 px-3 py-1.5 rounded-full border border-amber-100">Lowest: {marksStats.low}</span>
            </div>
          )}

          <Alert type="info">
            Absent students cannot receive marks unless explicitly authorized. Only valid, non-absent scores count toward averages and ranks.
          </Alert>

          <div className="overflow-x-auto mt-4">
            <table className="w-full text-sm data-table">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Roll No','Student Name','Attendance',`Marks (of ${test.max_marks})`, '%','Result'].map(h => (
                    <th key={h} className="text-left text-xs font-semibold text-slate-500 px-4 py-3 first:pl-5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => {
                  const a = att[r.id] || r.attendance || 'present';
                  const m = marks[r.id];
                  const err = marksError(r.id);
                  const pct = (!err && m !== undefined && m !== '' && a !== 'absent')
                    ? (Number(m) * 100 / test.max_marks).toFixed(1) : null;
                  const passed = pct !== null ? Number(m) >= test.pass_marks : null;
                  return (
                    <tr key={r.id} className={`border-b border-slate-50 ${a === 'absent' ? 'bg-red-50/20' : ''}`}>
                      <td className="pl-5 py-3 text-xs font-medium text-slate-600">{r.admission_no}</td>
                      <td className="px-4 py-3">
                        <Link to={`/students/${r.id}`} className="font-medium text-slate-800 hover:text-brand-600 transition-colors">{r.name}</Link>
                      </td>
                      <td className="px-4 py-3"><Badge color={ATT_COLORS[a] || 'gray'}>{a}</Badge></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <input type="number" min="0" max={test.max_marks} step="0.5"
                            disabled={!canEdit || a === 'absent'}
                            className={`${inputCls} !w-28 ${err ? '!border-red-400 !ring-red-400' : ''}`}
                            value={a === 'absent' ? '' : (m ?? '')}
                            onChange={e => setMarks(mm => ({ ...mm, [r.id]: e.target.value }))}
                            placeholder={a === 'absent' ? 'N/A' : '0'} />
                          {err && <span className="text-xs text-red-600 font-medium">{err}</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">{pct !== null ? pct + '%' : '—'}</td>
                      <td className="px-4 py-3">
                        {passed === null ? <span className="text-slate-300">—</span>
                          : passed ? <Badge color="green">Pass</Badge> : <Badge color="red">Fail</Badge>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length === 0 && <Empty />}
          </div>
        </Card>
      )}

      <ConfirmDialog open={confirmOverwrite} title="Overwrite Existing Attendance?"
        message="Attendance has already been saved for this test. This will replace all existing attendance records."
        confirmLabel="Overwrite Attendance"
        onClose={() => setConfirmOverwrite(false)}
        onConfirm={() => { setConfirmOverwrite(false); saveAttendance(true); }} />

      <ConfirmDialog open={confirmSaveMarks} title="Save Marks?"
        message={`Save marks for ${roster.length} students? Empty mark fields will be cleared. The test status will be set to Completed.`}
        confirmLabel="Save Marks"
        loading={savingMarks}
        onClose={() => setConfirmSaveMarks(false)}
        onConfirm={saveMarks} />
    </div>
  );
}
