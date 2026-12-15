import React, { useState } from 'react';
import { Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Button, Field, inputCls, Alert, Icons } from '../ui.jsx';
import ServerDown from './ServerDown.jsx';

export default function Login() {
  const { user, login, serverError, retryConnection } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  if (user) return <Navigate to="/" replace />;
  if (serverError) return <ServerDown onRetry={retryConnection} />;

  const submit = async e => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      await login(username, password);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg, #0D1E35 0%, #142B4A 50%, #163073 100%)' }}>
      {/* Left panel — branding (desktop) */}
      <div className="hidden lg:flex flex-col justify-between w-96 xl:w-[440px] p-10 shrink-0">
        <div>
          {/* Logo */}
          <div className="flex items-center gap-3 mb-12">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
              <rect width="48" height="48" rx="12" fill="#2563EB"/>
              <polygon points="24,10 38,16 24,22 10,16" fill="#F4B740"/>
              <line x1="34" y1="16" x2="34" y2="24" stroke="#F4B740" strokeWidth="2.5" strokeLinecap="round"/>
              <circle cx="34" cy="26" r="2" fill="#F4B740"/>
              <rect x="17" y="22" width="14" height="10" rx="2" fill="white" opacity="0.9"/>
              <path d="M10 38 Q18 32 24 30 Q30 32 38 38" stroke="#147D70" strokeWidth="3" fill="none" strokeLinecap="round"/>
            </svg>
            <div>
              <div className="text-white font-bold text-xl leading-tight">Career Line</div>
              <div className="text-blue-300 text-sm">Coaching Institute</div>
            </div>
          </div>
          <h2 className="text-white text-3xl font-bold leading-snug mb-4">
            Student & Institute<br />Management System
          </h2>
          <p className="text-blue-200 text-sm leading-relaxed">
            Manage students, batches, tests, attendance and performance — all in one secure place for your coaching institute.
          </p>
        </div>

        {/* Feature list */}
        <div className="space-y-3">
          {[
            { icon: '👥', text: 'Complete student records & profiles' },
            { icon: '📝', text: 'Test management & marks entry' },
            { icon: '📅', text: 'Attendance tracking per test' },
            { icon: '📊', text: 'Performance reports & analytics' },
            { icon: '📤', text: 'Export to Excel, CSV & PDF' },
          ].map((f, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="text-lg">{f.icon}</span>
              <span className="text-blue-200 text-sm">{f.text}</span>
            </div>
          ))}
        </div>
        <p className="text-blue-400 text-xs">© {new Date().getFullYear()} Career Line Coaching. All rights reserved.</p>
      </div>

      {/* Right panel — login form */}
      <div className="flex-1 flex items-center justify-center p-5 lg:p-10">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="flex items-center justify-center gap-3 mb-7 lg:hidden">
            <svg width="40" height="40" viewBox="0 0 48 48" fill="none">
              <rect width="48" height="48" rx="12" fill="#2563EB"/>
              <polygon points="24,10 38,16 24,22 10,16" fill="#F4B740"/>
              <line x1="34" y1="16" x2="34" y2="24" stroke="#F4B740" strokeWidth="2.5" strokeLinecap="round"/>
              <circle cx="34" cy="26" r="2" fill="#F4B740"/>
              <rect x="17" y="22" width="14" height="10" rx="2" fill="white" opacity="0.9"/>
              <path d="M10 38 Q18 32 24 30 Q30 32 38 38" stroke="#147D70" strokeWidth="3" fill="none" strokeLinecap="round"/>
            </svg>
            <div>
              <div className="text-white font-bold text-lg leading-tight">Career Line Coaching</div>
              <div className="text-blue-300 text-xs">Student & Institute Management</div>
            </div>
          </div>

          {/* Card */}
          <div className="bg-white rounded-3xl shadow-2xl p-7 sm:p-8">
            <h1 className="text-xl font-bold text-slate-900 mb-1">Sign in</h1>
            <p className="text-sm text-slate-500 mb-6">Enter your credentials to continue</p>

            {error && <div className="mb-5"><Alert>{error}</Alert></div>}

            <form onSubmit={submit} className="space-y-5">
              <Field label="Username" required>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    {Icons.user('w-4 h-4')}
                  </span>
                  <input className={inputCls + ' pl-10'} value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="Your username" autoFocus required autoComplete="username" />
                </div>
              </Field>

              <Field label="Password" required>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    {Icons.key('w-4 h-4')}
                  </span>
                  <input type={showPw ? 'text' : 'password'} className={inputCls + ' pl-10 pr-10'}
                    value={password} onChange={e => setPassword(e.target.value)}
                    placeholder="Your password" required autoComplete="current-password" />
                  <button type="button" onClick={() => setShowPw(s => !s)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1">
                    {Icons.eye('w-4 h-4')}
                  </button>
                </div>
              </Field>

              <Button type="submit" className="w-full" size="lg" loading={loading}>
                Sign In to Career Line
              </Button>
            </form>
          </div>

          <p className="text-center text-blue-300/60 text-xs mt-5">
            Authorized staff only. Contact your administrator for access.
          </p>
        </div>
      </div>
    </div>
  );
}
