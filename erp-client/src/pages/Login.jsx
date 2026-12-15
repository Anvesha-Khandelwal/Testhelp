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
    } catch (err) {
      setError(err.message);
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 flex items-center justify-center p-4">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-brand-500/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-brand-700/20 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-sm">
        {/* Card */}
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
          {/* Header strip */}
          <div className="bg-gradient-to-r from-brand-600 to-brand-700 px-8 pt-8 pb-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
                <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10.394 2.08a1 1 0 0 0-.788 0l-7 3a1 1 0 0 0 0 1.84L5.25 8.051a1 1 0 0 1 .356-.356L10.5 5.459l4.894 2.236a1 1 0 0 1 .356.356l2.644-1.131a1 1 0 0 0 0-1.84l-7-3Z"/>
                  <path d="M9.796 11.456 5.25 9.368v3.265L10 15l4.75-2.367V9.368l-4.546 2.088a1 1 0 0 1-.408 0Z"/>
                </svg>
              </div>
              <div>
                <div className="text-white font-bold text-lg leading-tight">EduManager</div>
                <div className="text-white/70 text-xs">Test & Performance System</div>
              </div>
            </div>
            <h1 className="text-white text-xl font-semibold">Welcome back</h1>
            <p className="text-white/60 text-sm mt-1">Sign in to your account to continue</p>
          </div>

          {/* Form */}
          <div className="px-8 py-6">
            {error && (
              <div className="mb-5">
                <Alert type="error">{error}</Alert>
              </div>
            )}

            <form onSubmit={submit} className="space-y-5">
              <Field label="Username" required>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    {Icons.user('w-4 h-4')}
                  </span>
                  <input
                    className={inputCls + ' pl-10'}
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    autoFocus required autoComplete="username"
                  />
                </div>
              </Field>

              <Field label="Password" required>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    {Icons.key('w-4 h-4')}
                  </span>
                  <input
                    type={showPw ? 'text' : 'password'}
                    className={inputCls + ' pl-10 pr-10'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required autoComplete="current-password"
                  />
                  <button type="button" onClick={() => setShowPw(s => !s)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    {showPw
                      ? <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" d="M13.875 18.825A10.05 10.05 0 0 1 12 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 0 1 1.563-3.029m5.858.908a3 3 0 1 1 4.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532 3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0 1 12 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 0 1-4.132 5.411m0 0L21 21"/></svg>
                      : <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7Z"/><path strokeLinecap="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/></svg>
                    }
                  </button>
                </div>
              </Field>

              <Button type="submit" className="w-full" size="lg" loading={loading}>
                {!loading && Icons.arrowLeft('w-4 h-4 rotate-180')}
                Sign In
              </Button>
            </form>
          </div>
        </div>

        <p className="text-center text-white/40 text-xs mt-6">
          Authorized organization members only. No public access.
        </p>
      </div>
    </div>
  );
}
