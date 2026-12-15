import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import { Stat, Card, Badge, StatusPill, Loading, Alert, Button, Icons } from '../ui.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    setData(null);
    api.get('/dashboard').then(setData).catch(e => setError(e.message || 'Failed to load dashboard'));
  };

  useEffect(() => { load(); }, []);

  if (error) {
    return (
      <div className="space-y-4">
        <Alert type="error">{error}</Alert>
        <Button variant="secondary" size="sm" onClick={load}>{Icons.refresh('w-4 h-4')} Retry</Button>
      </div>
    );
  }
  if (!data) return <Loading text="Loading dashboard…" />;
  const s = data.stats || {};

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-7">
      {/* Header */}
      <div>
        <p className="text-sm text-slate-500">{greeting},</p>
        <h1 className="text-2xl font-bold text-slate-900">{user?.full_name}</h1>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Active Students" value={s.active_students ?? '—'} color="brand"
          icon={<svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M7 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM14.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM1.615 16.428a1.224 1.224 0 0 1-.569-1.175 6.002 6.002 0 0 1 11.908 0c.058.467-.172.92-.57 1.174A9.953 9.953 0 0 1 7 18a9.953 9.953 0 0 1-5.385-1.572ZM14.5 16h-.106c.07-.297.088-.611.048-.933a7.47 7.47 0 0 0-1.588-3.755 4.502 4.502 0 0 1 5.874 2.636.818.818 0 0 1-.36.98A7.465 7.465 0 0 1 14.5 16Z"/></svg>} />
        <Stat label="Classes" value={s.total_classes ?? '—'} color="indigo"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" d="M12 3L1 9l11 6 9-4.91V17M5 13.18v4L12 21l7-3.82v-4"/></svg>} />
        <Stat label="Teachers" value={s.total_teachers ?? '—'} color="violet"
          icon={<svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z"/></svg>} />
        <Stat label="Tests" value={s.total_tests ?? '—'} color="sky"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M9 12h6m-6 4h3"/></svg>} />
        <Stat label="Appearances" value={s.total_appearances ?? '—'} color="rose"
          icon={<svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z" clipRule="evenodd"/></svg>} />
        <Stat label="Attendance" value={s.overall_attendance != null ? s.overall_attendance + '%' : '—'} color="green"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/></svg>} />
        <Stat label="Avg Score" value={s.overall_avg_marks != null ? s.overall_avg_marks + '%' : '—'} color="amber"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"/></svg>} />
        <div className="bg-brand-900 rounded-2xl p-4 sm:p-5 text-white border border-brand-800 shadow-sm">
          <p className="text-[11px] sm:text-xs font-semibold text-amber-400 uppercase tracking-wider">Quick Actions</p>
          <div className="flex flex-wrap gap-1.5 sm:gap-2 mt-2.5 sm:mt-3">
            <Link to="/students" className="text-xs bg-white/12 hover:bg-white/20 px-2.5 py-1.5 rounded-lg transition-colors">Students</Link>
            <Link to="/tests" className="text-xs bg-white/12 hover:bg-white/20 px-2.5 py-1.5 rounded-lg transition-colors">Tests</Link>
            <Link to="/tests?tab=papers" className="text-xs bg-white/12 hover:bg-white/20 px-2.5 py-1.5 rounded-lg transition-colors">Question Papers</Link>
            <Link to="/reports" className="text-xs bg-white/12 hover:bg-white/20 px-2.5 py-1.5 rounded-lg transition-colors">Reports</Link>
            {user?.role === 'admin' && (
              <Link to="/settings" className="text-xs bg-white/12 hover:bg-white/20 px-2.5 py-1.5 rounded-lg transition-colors">Backup DB</Link>
            )}
          </div>
        </div>
      </div>

      {/* Charts row */}
      {(data.performance.class_averages.length > 0 || data.performance.test_averages.length > 0) && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card title="Class-wise Average" subtitle="Percentage across all tests">
            <div className="h-56 mt-2">
              <ResponsiveContainer>
                <BarChart data={data.performance.class_averages} margin={{ top: 0, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="class_name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(0,0,0,0.08)' }} />
                  <Bar dataKey="avg_percentage" name="Avg %" fill="#2563EB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Test-wise Average" subtitle="Performance trend over tests">
            <div className="h-56 mt-2">
              <ResponsiveContainer>
                <LineChart data={data.performance.test_averages} margin={{ top: 0, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(0,0,0,0.08)' }} />
                  <Line type="monotone" dataKey="avg_percentage" name="Avg %" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 4, fill: '#2563EB' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
          {data.performance.attendance_trend.length > 0 && (
            <Card title="Attendance Trend" subtitle="Per-test attendance %">
              <div className="h-56 mt-2">
                <ResponsiveContainer>
                  <LineChart data={data.performance.attendance_trend} margin={{ top: 0, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="test_date" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                    <Line type="monotone" dataKey="pct" name="Attendance %" stroke="#147D70" strokeWidth={2.5} dot={{ r: 4, fill: '#147D70' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Two-column lower section */}
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Recent tests */}
        <Card title="Recent Tests" actions={<Link to="/tests" className="text-xs text-brand-600 hover:underline">View all →</Link>}>
          {data.recent_tests.length === 0
            ? <div className="text-sm text-slate-400 py-6 text-center">No tests yet</div>
            : <div className="space-y-2">
                {data.recent_tests.map(t => (
                  <Link key={t.id} to={`/tests/${t.id}`}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-brand-200 hover:bg-brand-50/40 transition-all group">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-800 truncate group-hover:text-brand-700">{t.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{t.subject} · {t.test_date}</div>
                      <div className="text-xs text-slate-400">{t.appeared} appeared · Max {t.max_marks}</div>
                    </div>
                    <StatusPill value={t.status} />
                  </Link>
                ))}
              </div>}
        </Card>

        {/* Upcoming tests */}
        <Card title="Upcoming Tests" actions={<Link to="/tests?status=scheduled" className="text-xs text-brand-600 hover:underline">View all →</Link>}>
          {data.upcoming_tests.length === 0
            ? <div className="text-sm text-slate-400 py-6 text-center">No scheduled tests</div>
            : <div className="space-y-2">
                {data.upcoming_tests.map(t => (
                  <Link key={t.id} to={`/tests/${t.id}`}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-brand-200 hover:bg-brand-50/40 transition-all group">
                    <div>
                      <div className="text-sm font-medium text-slate-800 group-hover:text-brand-700">{t.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{t.subject} · {t.classes}</div>
                    </div>
                    <span className="text-xs font-semibold text-brand-600 bg-brand-50 px-2.5 py-1 rounded-lg shrink-0 ml-2">{t.test_date}</span>
                  </Link>
                ))}
              </div>}
        </Card>

        {/* Recent activity */}
        <Card title="Recent Activity" className="lg:col-span-2">
          {data.recent_activity.length === 0
            ? <div className="text-sm text-slate-400 py-6 text-center">No recent activity</div>
            : <div className="divide-y divide-slate-50">
                {data.recent_activity.map((a, i) => (
                  <div key={i} className="flex items-center gap-3 py-3">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                      {Icons.user('w-3.5 h-3.5 text-slate-500')}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-medium text-slate-700">{a.full_name || 'System'}</span>
                      <span className="text-sm text-slate-500"> {a.action.replace('.', ' ')}</span>
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">{(a.created_at || '').slice(0, 16).replace('T', ' ')}</span>
                  </div>
                ))}
              </div>}
        </Card>
      </div>
    </div>
  );
}
