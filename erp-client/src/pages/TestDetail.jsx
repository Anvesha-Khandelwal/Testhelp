import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Button, Card, inputCls, Badge, StatusPill, Empty, Loading, Alert,
  useToast, ConfirmDialog, Icons, Tabs, ExportMenu
} from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';
import QuestionPaperPanel from '../components/QuestionPaperPanel.jsx';

const ATT_COLORS = { present: 'green', absent: 'red', excused: 'amber' };

export default function TestDetail() {
  const { id } = useParams();
  const { isAdmin, can } = useAuth();
  const toast = useToast();
  const [test, setTest] = useState(null);
  const [roster, setRoster] = useState([]);
  const [classes, setClasses] = useState([]);
  const [resultsData, setResultsData] = useState(null);
  const [tab, setTab] = useState('attendance');
  const [q, setQ] = useState('');
  const [attDirty, setAttDirty] = useState(false);
  const [attSaved, setAttSaved] = useState(false);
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
      const [d, clsRes] = await Promise.all([
        api.get(`/tests/${id}/roster`),
        api.get('/classes').catch(() => ({ classes: [] }))
      ]);
      setTest(d.test);
      setRoster(d.roster);
      setAttSaved(!!d.saved);
      setClasses(clsRes.classes || []);
      const a = {}, m = {};
      d.roster.forEach(r => {
        if (r.attendance) a[r.id] = r.attendance;
        if (r.marks_obtained != null) m[r.id] = String(r.marks_obtained);
      });
      setAtt(a); setMarks(m); setAttDirty(false);

      // Load server-computed ranks/results if attendance exists
      if (d.saved) {
        api.get(`/tests/${id}/results`).then(setResultsData).catch(() => {});
      } else {
        setResultsData(null);
      }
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
    return {
      present: vals.filter(v => v === 'present').length,
      absent: vals.filter(v => v === 'absent').length,
      excused: vals.filter(v => v === 'excused').length,
      marked: vals.length
    };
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
      await api.post(`/tests/${id}/marks`, { entries, auto_present_unmarked: !attSaved });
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
    if (n > test.max_marks) return `Max ${test.max_marks}`;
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
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{test.name}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="text-xs font-mono bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">{test.test_code}</span>
              <Badge color="blue">{test.subject}</Badge>
              <span className="text-xs sm:text-sm text-slate-500">{test.test_date}</span>
              <span className="text-xs sm:text-sm text-slate-500">Max {test.max_marks} · Pass {test.pass_marks}</span>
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
        tabs={[
          { key: 'attendance', label: 'Attendance' },
          { key: 'marks', label: 'Marks Entry' },
          { key: 'results', label: 'Ranks & Results' },
          { key: 'paper', label: 'Question Paper' },
        ]}
      />

      {/* Attendance Tab */}
      {tab === 'attendance' && (
        <Card title="Student Attendance" subtitle={`${roster.length} students enrolled`}
          actions={<>
            {canEdit && <>
              <Button variant="secondary" size="sm" onClick={markAllPresent}>Mark All Present</Button>
              <Button size="sm" loading={savingAtt} disabled={!attDirty && !attSaved} onClick={() => saveAttendance(false)}>
                Save Attendance
              </Button>
            </>}
          </>}>

          {/* Summary chips */}
          <div className="flex flex-wrap gap-2 mb-4">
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

          {/* Mobile cards */}
          <div className="md:hidden space-y-2.5">
            {filtered.map(r => {
              const a = att[r.id];
              return (
                <div key={r.id} className={`p-3.5 rounded-2xl border ${a === 'absent' ? 'bg-red-50/40 border-red-200' : 'bg-white border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="min-w-0">
                      <Link to={`/students/${r.id}`} className="font-semibold text-slate-800 text-sm block truncate">{r.name}</Link>
                      <div className="text-xs text-slate-500">{r.admission_no} · {r.class_name}{r.section ? ` (${r.section})` : ''}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {['present', 'absent', 'excused'].map(s => {
                      const isActive = a === s;
                      const styles = {
                        present: isActive ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 text-slate-600 border-slate-200',
                        absent: isActive ? 'bg-red-600 text-white border-red-600' : 'bg-slate-50 text-slate-600 border-slate-200',
                        excused: isActive ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 text-slate-600 border-slate-200',
                      };
                      return (
                        <button key={s} disabled={!canEdit}
                          className={`py-2.5 rounded-xl text-xs font-semibold border transition-all disabled:opacity-50 ${styles[s]}`}
                          onClick={() => { setAtt(prev => ({ ...prev, [r.id]: s })); setAttDirty(true); }}>
                          {s.charAt(0).toUpperCase() + s.slice(1)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && <Empty title="No students match" />}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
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
                                onClick={() => { setAtt(prev => ({ ...prev, [r.id]: s })); setAttDirty(true); }}>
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

          {marksStats && (
            <div className="flex flex-wrap gap-2 mb-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-brand-50 text-brand-700 px-3 py-1.5 rounded-full border border-brand-100">Scored: {marksStats.count}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 text-slate-700 px-3 py-1.5 rounded-full">Avg: {marksStats.avg}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-100">Highest: {marksStats.high}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-amber-50 text-amber-700 px-3 py-1.5 rounded-full border border-amber-100">Lowest: {marksStats.low}</span>
            </div>
          )}

          {!attSaved ? (
            <Alert type="warn" className="mb-4">
              Attendance has not been saved yet. Saving marks now will automatically mark unmarked students as Present.
            </Alert>
          ) : (
            <Alert type="info" className="mb-4">
              Absent students cannot receive marks unless explicitly authorized. Only valid scores count toward averages and ranks.
            </Alert>
          )}

          <div className="relative mb-4 max-w-sm">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{Icons.search('w-4 h-4')}</span>
            <input className={inputCls + ' pl-10'} placeholder="Search student…" value={q} onChange={e => setQ(e.target.value)} />
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-2.5">
            {filtered.map(r => {
              const a = att[r.id] || r.attendance || 'present';
              const m = marks[r.id];
              const err = marksError(r.id);
              const pct = (!err && m !== undefined && m !== '' && a !== 'absent')
                ? (Number(m) * 100 / test.max_marks).toFixed(1) : null;
              const passed = pct !== null ? Number(m) >= test.pass_marks : null;
              return (
                <div key={r.id} className={`p-3.5 rounded-2xl border ${a === 'absent' ? 'bg-red-50/30 border-red-200' : 'bg-white border-slate-200'}`}>
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="min-w-0">
                      <Link to={`/students/${r.id}`} className="font-semibold text-slate-800 text-sm block truncate">{r.name}</Link>
                      <div className="text-xs text-slate-500">{r.admission_no}</div>
                    </div>
                    <Badge color={ATT_COLORS[a] || 'gray'}>{a}</Badge>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <input type="number" inputMode="decimal" min="0" max={test.max_marks} step="0.5"
                        disabled={!canEdit || a === 'absent'}
                        className={`${inputCls} ${err ? '!border-red-400 !ring-red-400' : ''}`}
                        value={a === 'absent' ? '' : (m ?? '')}
                        onChange={e => setMarks(mm => ({ ...mm, [r.id]: e.target.value }))}
                        placeholder={a === 'absent' ? 'Absent' : `Marks / ${test.max_marks}`} />
                      {err && <span className="text-xs text-red-600 font-medium block mt-1">{err}</span>}
                    </div>
                    <div className="text-right min-w-[70px]">
                      <div className="text-sm font-bold text-slate-800">{pct !== null ? pct + '%' : '—'}</div>
                      <div className="mt-0.5">
                        {passed === null ? <span className="text-xs text-slate-300">—</span>
                          : passed ? <Badge color="green">Pass</Badge> : <Badge color="red">Fail</Badge>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && <Empty />}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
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

      {/* Ranks & Results Tab */}
      {tab === 'results' && (
        <Card title="Official Results & Ranks" subtitle="Server-computed ranks with tie support (absent students excluded)">
          {!resultsData || !resultsData.results?.length ? (
            <Empty title="No results yet" message="Save attendance and marks first to see computed class ranks and pass statistics." />
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-brand-50 border border-brand-100 rounded-xl p-3">
                  <div className="text-[11px] font-medium text-brand-700 uppercase">Class Average</div>
                  <div className="text-lg font-bold text-brand-900 mt-0.5">{resultsData.stats.class_average ?? '—'}</div>
                </div>
                <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
                  <div className="text-[11px] font-medium text-emerald-700 uppercase">Pass Rate</div>
                  <div className="text-lg font-bold text-emerald-900 mt-0.5">
                    {resultsData.stats.pass_percentage != null ? `${resultsData.stats.pass_percentage}%` : '—'}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] font-medium text-slate-500 uppercase">Highest</div>
                  <div className="text-lg font-bold text-slate-800 mt-0.5">{resultsData.stats.highest ?? '—'} / {test.max_marks}</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] font-medium text-slate-500 uppercase">Lowest</div>
                  <div className="text-lg font-bold text-slate-800 mt-0.5">{resultsData.stats.lowest ?? '—'} / {test.max_marks}</div>
                </div>
              </div>

              {/* Ranked list sorted by rank then name */}
              {(() => {
                const sorted = [...resultsData.results].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999) || a.name.localeCompare(b.name));
                return (
                  <>
                    <div className="md:hidden space-y-2">
                      {sorted.map(r => (
                        <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                              r.rank === 1 ? 'bg-amber-100 text-amber-800'
                              : r.rank <= 3 ? 'bg-brand-100 text-brand-700'
                              : 'bg-slate-100 text-slate-600'
                            }`}>
                              {r.rank ? `#${r.rank}` : '—'}
                            </span>
                            <div className="min-w-0">
                              <Link to={`/students/${r.id}`} className="font-semibold text-sm text-slate-800 block truncate">{r.name}</Link>
                              <div className="text-xs text-slate-500">{r.admission_no} · {r.attendance}</div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-slate-900">
                              {r.marks_obtained != null ? `${r.marks_obtained}/${test.max_marks}` : '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {r.percentage != null ? `${r.percentage}%` : ''}
                              {r.result && <span className={`ml-1.5 font-semibold ${r.result === 'pass' ? 'text-emerald-600' : 'text-red-600'}`}>{r.result.toUpperCase()}</span>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm data-table">
                        <thead>
                          <tr className="border-b border-slate-100">
                            {['Rank','Roll No','Student Name','Class','Attendance','Marks','%','Result'].map(h => (
                              <th key={h} className="text-left text-xs font-semibold text-slate-500 px-4 py-3 first:pl-5">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sorted.map(r => (
                            <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                              <td className="pl-5 py-3">
                                {r.rank ? <Badge color={r.rank === 1 ? 'amber' : r.rank <= 3 ? 'blue' : 'gray'}>#{r.rank}</Badge> : <span className="text-slate-300">—</span>}
                              </td>
                              <td className="px-4 py-3 text-xs font-medium text-slate-600">{r.admission_no}</td>
                              <td className="px-4 py-3 font-medium text-slate-800">
                                <Link to={`/students/${r.id}`} className="hover:text-brand-600">{r.name}</Link>
                              </td>
                              <td className="px-4 py-3 text-slate-500">{r.class_name}{r.section ? ` (${r.section})` : ''}</td>
                              <td className="px-4 py-3"><Badge color={ATT_COLORS[r.attendance] || 'gray'}>{r.attendance}</Badge></td>
                              <td className="px-4 py-3 font-semibold text-slate-800">{r.marks_obtained ?? '—'}</td>
                              <td className="px-4 py-3 text-slate-700">{r.percentage != null ? r.percentage + '%' : '—'}</td>
                              <td className="px-4 py-3">
                                {r.result ? <Badge color={r.result === 'pass' ? 'green' : 'red'}>{r.result === 'pass' ? 'Pass' : 'Fail'}</Badge> : <span className="text-slate-300">—</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </Card>
      )}

      {/* Question Paper Tab */}
      {tab === 'paper' && (
        <QuestionPaperPanel test={test} classes={classes} />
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
