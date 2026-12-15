import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, BarChart, Bar } from 'recharts';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import { Card, Stat, Badge, StatusPill, Loading, Empty, Alert, Button, Icons, useToast, ExportMenu } from '../ui.jsx';
import { exportExcel, exportCSV, exportPDF } from '../export.js';

const COLS = [
  { key: 'test_code', label: 'Test ID' }, { key: 'test_name', label: 'Test Name' },
  { key: 'subject', label: 'Subject' }, { key: 'test_date', label: 'Date' },
  { key: 'max_marks', label: 'Max Marks' }, { key: 'pass_marks', label: 'Pass Marks' },
  { key: 'attendance', label: 'Attendance' }, { key: 'marks_obtained', label: 'Marks' }, { key: 'percentage', label: '%' }
];

export default function StudentProfile() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/students/${id}/performance`).then(setData).catch(e => setError(e.message));
  }, [id]);

  if (error) return <div className="p-6"><Alert>{error}</Alert></div>;
  if (!data) return <Loading text="Loading student profile…" />;

  const { student, tests, stats, subject_wise } = data;
  const chartData = tests.filter(t => t.marks_obtained != null).map(t => ({ test: t.test_name, pct: t.percentage, date: t.test_date }));

  const doExport = async fmt => {
    if (!can('can_export')) { toast.error('Export not permitted'); return; }
    const org = await api.get('/org').catch(() => ({ organization: {} }));
    const meta = {
      orgName: org.organization?.name,
      title: `Performance Report — ${student.name}`,
      subtitle: `Admission: ${student.admission_no} · Class: ${student.class_name || '—'}${student.section ? ` (${student.section})` : ''} · Average: ${stats.avg_percentage ?? '—'}%`
    };
    if (fmt === 'xlsx') exportExcel(tests, COLS, `report-${student.admission_no}`, meta);
    else if (fmt === 'csv') exportCSV(tests, COLS, `report-${student.admission_no}`);
    else exportPDF(tests, COLS, `report-${student.admission_no}`, meta);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <Link to="/students" className="inline-flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700 mb-3">
          {Icons.arrowLeft('w-4 h-4')} Back to Students
        </Link>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-brand-100 flex items-center justify-center text-brand-700 font-bold text-xl shrink-0">
              {student.name[0].toUpperCase()}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{student.name}</h1>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className="text-xs font-mono bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">ID {student.id}</span>
                <Badge color="blue">{student.admission_no}</Badge>
                {student.class_name && <Badge color="violet">{student.class_name}{student.section ? ` (${student.section})` : ''}</Badge>}
                <StatusPill value={student.status} />
              </div>
              {student.guardian_name && (
                <div className="text-xs text-slate-500 mt-1.5">Guardian: {student.guardian_name}{student.guardian_phone ? ` · ${student.guardian_phone}` : ''}</div>
              )}
            </div>
          </div>
          {can('can_export') && <ExportMenu onExport={doExport} />}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Total Tests" value={stats.total_tests} color="brand" />
        <Stat label="Attendance Rate" value={stats.attendance_percentage != null ? stats.attendance_percentage + '%' : '—'} color="green" />
        <Stat label="Average Score" value={stats.avg_percentage != null ? stats.avg_percentage + '%' : '—'} color="amber" />
        <Stat label="Best / Lowest %" value={stats.highest_percentage != null ? `${stats.highest_percentage} / ${stats.lowest_percentage}` : '—'} color="violet" />
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Performance Trend" subtitle="Score % across tests">
          {chartData.length === 0
            ? <Empty title="No scored tests yet" />
            : <div className="h-56 mt-2">
                <ResponsiveContainer>
                  <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="test" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                    <Line type="monotone" dataKey="pct" name="Score %" stroke="#3b6fe8" strokeWidth={2.5} dot={{ r: 4, fill: '#3b6fe8' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>}
        </Card>
        <Card title="Subject-wise Average" subtitle="Average % per subject">
          {subject_wise.length === 0
            ? <Empty title="No subject data yet" />
            : <div className="h-56 mt-2">
                <ResponsiveContainer>
                  <BarChart data={subject_wise} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="subject" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                    <Bar dataKey="avg_percentage" name="Avg %" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>}
        </Card>
      </div>

      {/* Test History */}
      <Card title="Complete Test History" subtitle={`${tests.length} test${tests.length !== 1 ? 's' : ''} taken`}>
        {tests.length === 0 ? <Empty title="No tests recorded" /> : (
          <>
            <div className="md:hidden space-y-2.5">
              {tests.map((t, i) => {
                const passed = t.marks_obtained != null ? t.marks_obtained >= t.pass_marks : null;
                return (
                  <div key={i} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link to={`/tests/${t.id}`} className="font-semibold text-sm text-slate-800 block truncate hover:text-brand-600">{t.test_name}</Link>
                      <div className="text-xs text-slate-500 mt-0.5">{t.subject} · {t.test_date}</div>
                      <div className="mt-1"><Badge color={t.attendance === 'absent' ? 'red' : 'green'}>{t.attendance}</Badge></div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-slate-900">
                        {t.marks_obtained != null ? `${t.marks_obtained}/${t.max_marks}` : '—'}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {t.marks_obtained != null ? `${t.percentage}%` : ''}
                      </div>
                      {passed !== null && (
                        <div className="mt-1">{passed ? <Badge color="green">Pass</Badge> : <Badge color="red">Fail</Badge>}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm data-table">
                <thead>
                  <tr className="border-b border-slate-100">
                    {['Test','Subject','Date','Attendance','Marks','Max','%','Result'].map(h => (
                      <th key={h} className="text-left text-xs font-semibold text-slate-500 px-4 py-3 first:pl-5">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tests.map((t, i) => {
                    const passed = t.marks_obtained != null ? t.marks_obtained >= t.pass_marks : null;
                    return (
                      <tr key={i} className="border-b border-slate-50 hover:bg-slate-50/50">
                        <td className="pl-5 py-3">
                          <Link to={`/tests/${t.id}`} className="font-medium text-slate-800 hover:text-brand-600 transition-colors">{t.test_name}</Link>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-600">{t.subject}</td>
                        <td className="px-4 py-3 text-sm text-slate-500">{t.test_date}</td>
                        <td className="px-4 py-3"><Badge color={t.attendance === 'absent' ? 'red' : 'green'}>{t.attendance}</Badge></td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{t.marks_obtained ?? <span className="text-slate-300 font-normal">—</span>}</td>
                        <td className="px-4 py-3 text-slate-500">{t.max_marks}</td>
                        <td className="px-4 py-3 font-medium text-slate-700">{t.marks_obtained != null ? t.percentage + '%' : '—'}</td>
                        <td className="px-4 py-3">
                          {passed === null ? <span className="text-slate-300">—</span>
                            : passed ? <Badge color="green">Pass</Badge> : <Badge color="red">Fail</Badge>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
