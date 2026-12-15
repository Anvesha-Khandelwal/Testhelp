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
  { to: '/', label: 'Dashboard', short: 'Home', icon: 'grid', end: true },
  { to: '/students', label: 'Students', short: 'Students', icon: 'users' },
  { to: '/classes', label: 'Classes', short: 'Classes', icon: 'academic' },
  { to: '/tests', label: 'Tests', short: 'Tests', icon: 'clipboard' },
  { to: '/reports', label: 'Reports', short: 'Reports', icon: 'chart' },
  { to: '/users', label: 'Teachers & Users', short: 'Users', icon: 'user', adminOnly: true },
  { to: '/settings', label: 'Settings & Backup', short: 'Settings', icon: 'cog' },
];

const MOBILE_BOTTOM_NAV = [
  { to: '/', label: 'Home', icon: 'grid', end: true },
  { to: '/students', label: 'Students', icon: 'users' },
  { to: '/tests', label: 'Tests', icon: 'clipboard' },
  { to: '/classes', label: 'Classes', icon: 'academic' },
];

function NavIcon({ name, cls = 'w-5 h-5' }) {
  const icons = {
    grid: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>,
    users: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>,
    academic: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M12 3L1 9l11 6 9-4.91V17M5 13.18v4L12 21l7-3.82v-4"/></svg>,
    clipboard: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>,
    chart: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z"/></svg>,
    user: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>,
    cog: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><circle cx="12" cy="12" r="3"/></svg>,
    menu: <svg className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16"/></svg>,
  };
  return icons[name] || null;
}

function Sidebar({ open, onClose, user, isAdmin, onLogout }) {
  const items = NAV.filter(i => !i.adminOnly || isAdmin);
  return (
    <>
      {/* Mobile overlay */}
      {open && <div className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[1px] md:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col w-64 bg-brand-950 transition-transform duration-200
        ${open ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 h-16 border-b border-white/10 shrink-0">
          <div className="w-8 h-8 bg-brand-500 rounded-lg flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
              <path d="M10.394 2.08a1 1 0 0 0-.788 0l-7 3a1 1 0 0 0 0 1.84L5.25 8.051a.999.999 0 0 1 .356-.356L10.5 5.459l4.894 2.236a1 1 0 0 1 .356.356l2.644-1.131a1 1 0 0 0 0-1.84l-7-3Z"/>
              <path d="M9.796 11.456 5.25 9.368v3.265L10 15l4.75-2.367V9.368l-4.546 2.088a1 1 0 0 1-.408 0Z"/>
            </svg>
          </div>
          <div>
            <div className="text-white font-semibold text-sm leading-tight">EduManager</div>
            <div className="text-brand-300 text-xs">Test & Performance</div>
          </div>
          <button onClick={onClose} className="ml-auto text-white/50 hover:text-white md:hidden p-1.5">
            {Icons.x('w-5 h-5')}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3 px-3">
          <div className="mb-1 px-3 py-1">
            <span className="text-xs font-semibold text-brand-400 uppercase tracking-widest">Menu</span>
          </div>
          {items.map(item => (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-3 md:py-2.5 rounded-xl mb-0.5 text-sm transition-all ${
                  isActive ? 'bg-white/10 text-white font-medium' : 'text-brand-200 hover:bg-white/5 hover:text-white'
                }`}>
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
              {item.adminOnly && <span className="ml-auto text-[10px] bg-brand-800 text-brand-300 px-1.5 py-0.5 rounded-full">Admin</span>}
            </NavLink>
          ))}
        </nav>

        {/* User footer */}
        <div className="p-3 border-t border-white/10 shrink-0 pb-safe">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5">
            <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
              {user?.full_name?.[0]?.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-white text-sm font-medium truncate">{user?.full_name}</div>
              <div className="text-brand-400 text-xs capitalize">{user?.role}</div>
            </div>
            <button onClick={onLogout} title="Log out" className="text-brand-400 hover:text-white transition-colors p-1.5">
              {Icons.logout('w-4 h-4')}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

function Layout({ children }) {
  const { user, logout, isAdmin } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-[#f4f6fb]">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} user={user} isAdmin={isAdmin} onLogout={handleLogout} />
      <div className="flex-1 flex flex-col md:ml-64 min-w-0">
        {/* Mobile topbar */}
        <header className="md:hidden h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 flex items-center justify-between px-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setSidebarOpen(true)} aria-label="Open menu"
              className="text-slate-600 hover:text-slate-900 p-1.5 -ml-1.5 rounded-lg active:bg-slate-100">
              <NavIcon name="menu" cls="w-6 h-6" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 bg-brand-600 rounded-md flex items-center justify-center shrink-0">
                <svg className="w-3.5 h-3.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10.394 2.08a1 1 0 0 0-.788 0l-7 3a1 1 0 0 0 0 1.84L5.25 8.051a.999.999 0 0 1 .356-.356L10.5 5.459l4.894 2.236a1 1 0 0 1 .356.356l2.644-1.131a1 1 0 0 0 0-1.84l-7-3Z"/>
                  <path d="M9.796 11.456 5.25 9.368v3.265L10 15l4.75-2.367V9.368l-4.546 2.088a1 1 0 0 1-.408 0Z"/>
                </svg>
              </div>
              <span className="font-semibold text-slate-800 truncate">EduManager</span>
            </div>
          </div>
          <NavLink to="/settings" className="w-8 h-8 rounded-lg bg-brand-100 text-brand-700 font-bold text-xs flex items-center justify-center shrink-0">
            {user?.full_name?.[0]?.toUpperCase()}
          </NavLink>
        </header>

        <main className="flex-1 overflow-x-hidden">
          <div className="p-4 sm:p-5 md:p-7 pb-24 md:pb-7 max-w-screen-xl mx-auto">
            {children}
          </div>
        </main>

        {/* Mobile bottom navigation bar */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe">
          <div className="grid grid-cols-5 h-16">
            {MOBILE_BOTTOM_NAV.map(item => (
              <NavLink key={item.to} to={item.to} end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-brand-600' : 'text-slate-500 active:text-slate-800'
                  }`}>
                <NavIcon name={item.icon} cls="w-5 h-5" />
                <span>{item.label}</span>
              </NavLink>
            ))}
            <button onClick={() => setSidebarOpen(true)}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500 active:text-slate-800">
              <NavIcon name="menu" cls="w-5 h-5" />
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

function Protected({ children }) {
  const { user, loading, serverError, retryConnection } = useAuth();
  const loc = useLocation();

  if (loading) return (
    <div className="flex items-center justify-center min-h-screen bg-slate-50">
      <div className="text-center space-y-3">
        <svg className="w-8 h-8 text-brand-500 animate-spin mx-auto" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4Z"/>
        </svg>
        <p className="text-sm text-slate-500">Loading…</p>
      </div>
    </div>
  );

  // Show "server unreachable" screen when running as a mobile app
  if (serverError) return <ServerDown onRetry={retryConnection} />;

  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<Protected><Layout><Dashboard /></Layout></Protected>} />
        <Route path="/students" element={<Protected><Layout><Students /></Layout></Protected>} />
        <Route path="/students/:id" element={<Protected><Layout><StudentProfile /></Layout></Protected>} />
        <Route path="/classes" element={<Protected><Layout><Classes /></Layout></Protected>} />
        <Route path="/tests" element={<Protected><Layout><Tests /></Layout></Protected>} />
        <Route path="/tests/:id" element={<Protected><Layout><TestDetail /></Layout></Protected>} />
        <Route path="/reports" element={<Protected><Layout><Reports /></Layout></Protected>} />
        <Route path="/users" element={<Protected><Layout><Users /></Layout></Protected>} />
        <Route path="/settings" element={<Protected><Layout><Settings /></Layout></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ToastProvider>
  );
}
