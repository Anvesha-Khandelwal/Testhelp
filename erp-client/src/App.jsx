import React, { useState, useEffect } from 'react';
import { Routes, Route, NavLink, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { ToastProvider, Icons } from './ui.jsx';
import Login from './pages/Login.jsx';
import ServerDown from './pages/ServerDown.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Students from './pages/Students.jsx';
import StudentProfile from './pages/StudentProfile.jsx';
import Classes from './pages/Classes.jsx';
import Tests from './pages/Tests.jsx';
import TestDetail from './pages/TestDetail.jsx';
import Reports from './pages/Reports.jsx';
import Users from './pages/Users.jsx';
import Settings from './pages/Settings.jsx';

const NAV = [
  { to: '/', label: 'Dashboard',         icon: 'grid',      end: true },
  { to: '/students', label: 'Students',  icon: 'users' },
  { to: '/classes',  label: 'Batches',   icon: 'academic' },
  { to: '/tests',    label: 'Tests',     icon: 'clipboard' },
  { to: '/reports',  label: 'Reports',   icon: 'chart' },
  { to: '/users',    label: 'Staff & Users', icon: 'user', adminOnly: true },
  { to: '/settings', label: 'Settings',  icon: 'cog' },
];

const MOBILE_NAV = [
  { to: '/',         label: 'Home',      icon: 'grid',      end: true },
  { to: '/students', label: 'Students',  icon: 'users' },
  { to: '/tests',    label: 'Tests',     icon: 'clipboard' },
  { to: '/classes',  label: 'Batches',   icon: 'academic' },
  { to: '/reports',  label: 'Reports',   icon: 'chart' },
];

// ── Inline SVG icons ───────────────────────────────────────────────────────────
function NavIcon({ name, cls = 'w-5 h-5' }) {
  const icons = {
    grid:      <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>,
    users:     <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M17 20c0-2.21-2.24-4-5-4s-5 1.79-5 4M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm6-1c1.66 0 3 1.34 3 3M3 19c0-1.66 1.34-3 3-3"/></svg>,
    academic:  <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M12 3L1 9l11 6 9-4.91V17M5 13.18v4L12 21l7-3.82v-4"/></svg>,
    clipboard: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9h6m-6 4h3"/></svg>,
    chart:     <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z"/></svg>,
    user:      <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>,
    cog:       <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><circle cx="12" cy="12" r="3"/></svg>,
  };
  return icons[name] || null;
}

// ── Career Line Logo mark ──────────────────────────────────────────────────────
function CLCLogo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <rect width="48" height="48" rx="10" fill="#2563EB"/>
      {/* Graduation cap */}
      <polygon points="24,10 38,16 24,22 10,16" fill="#F4B740"/>
      <line x1="34" y1="16" x2="34" y2="24" stroke="#F4B740" strokeWidth="2.5" strokeLinecap="round"/>
      <circle cx="34" cy="26" r="2" fill="#F4B740"/>
      <rect x="17" y="22" width="14" height="10" rx="2" fill="white" opacity="0.9"/>
      {/* Rising arc */}
      <path d="M10 38 Q18 32 24 30 Q30 32 38 38" stroke="#147D70" strokeWidth="3" fill="none" strokeLinecap="round"/>
    </svg>
  );
}

// ── Sidebar ────────────────────────────────────────────────────────────────────
function Sidebar({ open, onClose, user, isAdmin, onLogout }) {
  const items = NAV.filter(i => !i.adminOnly || isAdmin);
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm md:hidden" onClick={onClose} />
      )}
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col w-64 sidebar-bg transition-transform duration-200
        ${open ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>

        {/* Brand */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10 shrink-0">
          <CLCLogo size={36} />
          <div className="min-w-0">
            <div className="text-white font-bold text-sm leading-tight">Career Line</div>
            <div className="text-blue-300 text-[11px] leading-tight font-medium">Coaching Institute</div>
          </div>
          <button onClick={onClose} className="ml-auto text-white/40 hover:text-white p-1 md:hidden rounded-lg">
            {Icons.x('w-5 h-5')}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
          {items.map(item => (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all
                 ${isActive
                   ? 'bg-blue-500/20 text-white border border-blue-500/30'
                   : 'text-blue-200 hover:bg-white/8 hover:text-white'}`}>
              <span className="shrink-0"><NavIcon name={item.icon} cls="w-4.5 h-4.5" /></span>
              <span className="truncate">{item.label}</span>
              {item.adminOnly && (
                <span className="ml-auto text-[9px] bg-amber-400/20 text-amber-300 px-1.5 py-0.5 rounded-full border border-amber-400/20 shrink-0">
                  Admin
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User card */}
        <div className="p-3 border-t border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 bg-white/8 rounded-xl p-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-500 flex items-center justify-center text-white text-sm font-bold shrink-0">
              {user?.full_name?.[0]?.toUpperCase() || '?'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-semibold truncate">{user?.full_name}</div>
              <div className="text-blue-300 text-[10px] capitalize">{user?.role}</div>
            </div>
            <button onClick={onLogout} title="Sign out"
              className="text-blue-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0">
              {Icons.logout('w-4 h-4')}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

// ── Mobile bottom bar ─────────────────────────────────────────────────────────
function BottomNav({ isAdmin }) {
  const items = MOBILE_NAV.filter(i => !i.adminOnly || isAdmin);
  return (
    <nav className="fixed bottom-0 inset-x-0 z-20 bg-white bottom-nav-shadow pb-safe md:hidden">
      <div className="flex">
        {items.map(item => (
          <NavLink key={item.to} to={item.to} end={item.end}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors
               ${isActive ? 'text-brand-600' : 'text-muted'}`}>
            <NavIcon name={item.icon} cls="w-5 h-5" />
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

// ── Layout ────────────────────────────────────────────────────────────────────
function Layout({ children }) {
  const { user, logout, isAdmin } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

  const handleLogout = async () => { await logout(); navigate('/login'); };

  return (
    <div className="min-h-screen flex">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)}
        user={user} isAdmin={isAdmin} onLogout={handleLogout} />
      <div className="flex-1 flex flex-col md:ml-64 min-w-0">
        {/* Mobile top bar */}
        <header className="md:hidden h-14 bg-white border-b border-slate-200 flex items-center px-4 gap-3 sticky top-0 z-10 shrink-0">
          <button onClick={() => setSidebarOpen(true)} className="text-slate-500 hover:text-brand-700 p-1 rounded-lg">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16"/>
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <CLCLogo size={28} />
            <div>
              <div className="font-bold text-brand-900 text-sm leading-tight">Career Line</div>
              <div className="text-brand-500 text-[10px] leading-tight">Coaching</div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-auto">
          <div className="p-4 md:p-6 pb-24 md:pb-6 max-w-screen-xl page-enter">
            {children}
          </div>
        </main>

        <BottomNav isAdmin={isAdmin} />
      </div>
    </div>
  );
}

// ── Route guard ───────────────────────────────────────────────────────────────
function Protected({ children }) {
  const { user, loading, serverError, retryConnection } = useAuth();
  const loc = useLocation();
  if (loading) return (
    <div className="flex items-center justify-center min-h-screen bg-surface">
      <div className="text-center space-y-3">
        <svg className="w-8 h-8 text-brand-500 animate-spin mx-auto" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4Z"/>
        </svg>
        <p className="text-sm text-muted">Loading Career Line…</p>
      </div>
    </div>
  );
  if (serverError) return <ServerDown onRetry={retryConnection} />;
  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  return children;
}

// ── Router ────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/"             element={<Protected><Layout><Dashboard /></Layout></Protected>} />
        <Route path="/students"     element={<Protected><Layout><Students /></Layout></Protected>} />
        <Route path="/students/:id" element={<Protected><Layout><StudentProfile /></Layout></Protected>} />
        <Route path="/classes"      element={<Protected><Layout><Classes /></Layout></Protected>} />
        <Route path="/tests"        element={<Protected><Layout><Tests /></Layout></Protected>} />
        <Route path="/tests/:id"    element={<Protected><Layout><TestDetail /></Layout></Protected>} />
        <Route path="/reports"      element={<Protected><Layout><Reports /></Layout></Protected>} />
        <Route path="/users"        element={<Protected><Layout><Users /></Layout></Protected>} />
        <Route path="/settings"     element={<Protected><Layout><Settings /></Layout></Protected>} />
        <Route path="*"             element={<Navigate to="/" replace />} />
      </Routes>
    </ToastProvider>
  );
}
