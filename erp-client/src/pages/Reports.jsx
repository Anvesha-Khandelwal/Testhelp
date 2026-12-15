import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import { Card, Button, Badge, StatusPill, Empty, Alert, useToast, Field, inputCls, Icons, PageHeader, ExportMenu } from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';

export default function Reports() {
  const { isAdmin, can } = useAuth();
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [tests, setTests] = useState([]);
  const [classPerf, setClassPerf] = useState([]);
  const [selectedTest, setSelectedTest] = useState('');
  const [attReport, setAttReport] = useState(null);
  const [loadingAtt, setLoadingAtt] = useState(false);
  const allowed = isAdmin || can('can_export');

  useEffect(() => {
    api.get('/classes').then(d => setClasses(d.classes)).catch(() => {});
    api.get('/tests?per_page=200').then(d => setTests(d.tests)).catch(() => {});
    if (allowed) api.get('/reports/class-performance').then(d => setClassPerf(d.rows)).catch(() => {});
  }, [allowed]);

  if (!allowed) return (
    <div className="max-w-md mx-auto mt-16">
      <Alert>Export permission is not enabled for your account. Contact your administrator.</Alert>
    </div>
  );

  const orgName = async () => api.get('/org').then(d => d.organization?.name || '').catch(() => '');

  const PERF_COLS = [
    { key: 'class_name', label: 'Class', width: 20 },
    { key: 'total_students', label: 'Students', width: 10 },
    { key: 'students_present', label: 'Present', width: 10 },
    { key: 'students_absent', label: 'Absent', width: 10 },
    { key: 'avg_percentage', label: 'Avg %', width: 10 },
    { key: 'highest_percentage', label: 'Highest %', width: 10 },
    { key: 'lowest_percentage', label: 'Lowest %', width: 10 },
    { key: 'pass_percentage', label: 'Pass %', width: 10 },
  ];

  const exportPerf = async fmt => {
    const org = await orgName();
    const meta = { orgName: org, title: 'Class Performance Report' };
    if (fmt === 'xlsx') exportExcel(classPerf, PERF_COLS, 'class-performance', meta);
    else if (fmt === 'csv') exportCSV(classPerf, PERF_COLS, 'class-performance');
    else exportPDF(classPerf, PERF_COLS, 'class-performance', meta);
  };

  const ATT_COLS = [
    { key: 'id', label: 'Student ID', width: 10 }, { key: 'admission_no', label: 'Roll No', width: 12 },
    { key: 'name', label: 'Name', width: 24 }, { key: 'class', label: 'Class', width: 16 }, { key: 'status', label: 'Attendance', width: 12 }
  ];
  const exportAtt = async fmt => {
    if (!attReport) return;
    const org = await orgName();
    const t = attReport.test;
    const meta = { orgName: org, title: `${t.name} — Attendance Report`, subtitle: `${t.subject} · ${t.test_date} · ${t.test_code}` };
    if (fmt === 'xlsx') exportExcel(attReport.rows, ATT_COLS, `att-${t.test_code}`, meta);
    else if (fmt === 'csv') exportCSV(attReport.rows, ATT_COLS, `att-${t.test_code}`);
    else exportPDF(attReport.rows, ATT_COLS, `att-${t.test_code}`, meta);
  };

  const STU_COLS = [
    { key: 'id', label: 'Student ID' }, { key: 'admission_no', label: 'Admission No' }, { key: 'name', label: 'Full Name' },
    { key: 'class', label: 'Class' }, { key: 'section', label: 'Section' }, { key: 'guardian_name', label: 'Guardian' },
    { key: 'guardian_phone', label: 'Phone' }, { key: 'admission_date', label: 'Admitted' }, { key: 'status', label: 'Status' }
  ];
  const exportStudents = async fmt => {
    try {
      const d = await api.get('/reports/students');
      const org = await orgName();
      const meta = { orgName: org, title: 'Complete Student List' };
      if (fmt === 'xlsx') exportExcel(d.rows, STU_COLS, 'all-students', meta);
      else if (fmt === 'csv') exportCSV(d.rows, STU_COLS, 'all-students');
      else exportPDF(d.rows, STU_COLS, 'all-students', meta);
    } catch (e) { toast.error(e.message); }
  };

  const loadAtt = async () => {
    if (!selectedTest) return;
    setLoadingAtt(true);
    try { const d = await api.get(`/reports/test/${selectedTest}/attendance`); setAttReport(d); }
    catch (e) { toast.error(e.message); }
    finally { setLoadingAtt(false); }
  };

  const att = attReport?.rows || [];
  const present = att.filter(r => r.status === 'present').length;
  const absent = att.filter(r => r.status === 'absent').length;
  const excused = att.filter(r => r.status === 'excused').length;
  const attPct = att.length ? Math.round((present + excused) * 1000 / att.length) / 10 : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Performance Reports" subtitle="Export and analyze attendance, results and performance data" />

      {/* A. Student list */}
      <Card title="A — Student List Export"
        subtitle="Download a full or filtered student roster"
        actions={<ExportMenu onExport={exportStudents} />}>
        <p className="text-sm text-slate-600">Exports all students visible to your account. Use the Students page filters to narrow down by class or status before exporting.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {classes.slice(0, 8).map(c => (
            <Link key={c.id} to={`/students?class=${c.id}`}
              className="text-xs text-brand-600 hover:bg-brand-50 border border-brand-100 px-3 py-1.5 rounded-lg transition-colors">
              {c.name}{c.section ? ` (${c.section})` : ''}
            </Link>
          ))}
        </div>
      </Card>

      {/* B. Attendance */}
      <Card title="B — Test Attendance Report" subtitle="View and export attendance for a specific test">
        <div className="flex flex-wrap gap-3 items-end mb-5">
          <div className="flex-1 min-w-56">
            <Field label="Select test">
              <select className={inputCls} value={selectedTest} onChange={e => setSelectedTest(e.target.value)}>
                <option value="">— Choose a test —</option>
                {tests.map(t => <option key={t.id} value={t.id}>{t.name} · {t.subject} · {t.test_date}</option>)}
              </select>
            </Field>
          </div>
          <Button onClick={loadAtt} disabled={!selectedTest} loading={loadingAtt}>Load Report</Button>
          {attReport && <ExportMenu onExport={exportAtt} />}
        </div>

        {attReport && (
          <>
            <div className="flex flex-wrap gap-2 mb-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 text-slate-700 px-3 py-1.5 rounded-full">Total {att.length}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-100">Present {present}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-red-50 text-red-700 px-3 py-1.5 rounded-full border border-red-100">Absent {absent}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-amber-50 text-amber-700 px-3 py-1.5 rounded-full border border-amber-100">Excused {excused}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-brand-50 text-brand-700 px-3 py-1.5 rounded-full border border-brand-100">Attendance {attPct}%</span>
            </div>
            <div className="md:hidden space-y-2">
              {att.map(r => (
                <div key={r.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-slate-800 truncate">{r.name}</div>
                    <div className="text-xs text-slate-500">{r.admission_no} · {r.class}{r.section ? ` (${r.section})` : ''}</div>
                  </div>
                  <StatusPill value={r.status} />
                </div>
              ))}
              {att.length === 0 && <Empty title="No attendance data" />}
            </div>
            <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-sm">
                <thead><tr className="bg-slate-50 border-b border-slate-100">
                  {['ID','Roll No','Name','Class','Status'].map(h => <th key={h} className="text-left text-xs font-semibold text-slate-500 px-4 py-3">{h}</th>)}
                </tr></thead>
                <tbody>
                  {att.map(r => (
                    <tr key={r.id} className="border-b border-slate-50 last:border-0">
                      <td className="px-4 py-2.5 text-xs text-slate-400">{r.id}</td>
                      <td className="px-4 py-2.5 text-xs font-medium text-slate-600">{r.admission_no}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{r.name}</td>
                      <td className="px-4 py-2.5 text-sm text-slate-500">{r.class}{r.section ? ` (${r.section})` : ''}</td>
                      <td className="px-4 py-2.5"><StatusPill value={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {att.length === 0 && <Empty title="No attendance data" />}
            </div>
          </>
        )}
      </Card>

      {/* C. Results shortcut */}
      <Card title="C — Test Results Report" subtitle="Open a test and use the Export button on its Marks & Results tab">
        <p className="text-sm text-slate-600 mb-4">Each test's results page includes student ID, roll number, attendance, marks, percentage, rank and pass/fail status.</p>
        <div className="flex flex-wrap gap-2">
          {tests.slice(0, 10).map(t => (
            <Link key={t.id} to={`/tests/${t.id}`}
              className="inline-flex items-center gap-2 text-xs bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-200 hover:text-brand-700 px-3 py-2 rounded-xl transition-colors">
              <span className="font-mono text-slate-400">{t.test_code}</span> {t.name}
            </Link>
          ))}
        </div>
      </Card>

      {/* D. Class performance */}
      <Card title="D — Class Performance Summary"
        subtitle="Aggregate performance metrics across all tests per class"
        actions={<ExportMenu onExport={exportPerf} />}>
        {classPerf.length === 0
          ? <Empty title="No performance data yet" message="Performance data is computed once marks are entered for tests." />
          : <>
              <div className="md:hidden space-y-2.5">
                {classPerf.map(r => (
                  <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-sm text-slate-800">{r.class_name}</div>
                      <Badge color="blue">{r.avg_percentage != null ? `${r.avg_percentage}% Avg` : '—'}</Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                      <div>Students: <span className="font-semibold text-slate-800">{r.total_students}</span></div>
                      <div>High: <span className="font-semibold text-emerald-700">{r.highest_percentage ?? '—'}%</span></div>
                      <div>Pass: <span className="font-semibold text-brand-700">{r.pass_percentage ?? '—'}%</span></div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm data-table">
                  <thead><tr className="border-b border-slate-100">
                    {PERF_COLS.map(c => <th key={c.key} className="text-left text-xs font-semibold text-slate-500 px-4 py-3 first:pl-5">{c.label}</th>)}
                  </tr></thead>
                  <tbody>
                    {classPerf.map(r => (
                      <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                        {PERF_COLS.map(c => (
                          <td key={c.key} className="px-4 py-3 text-sm first:pl-5 first:font-medium first:text-slate-800">
                            {r[c.key] != null ? r[c.key] : <span className="text-slate-300">—</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>}
      </Card>
    </div>
  );
}
