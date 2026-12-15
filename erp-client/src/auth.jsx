import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [serverError, setServerError] = useState(false);

  const checkSession = () => {
    setLoading(true);
    setServerError(false);
    api.get('/auth/me')
      .then(d => { setUser(d.user); setServerError(false); })
      .catch(err => {
        // 401 = server reachable, just not logged in — that's fine
        if (err.status === 401) { setUser(null); setServerError(false); }
        // Network error = server unreachable
        else { setUser(null); setServerError(true); }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { checkSession(); }, []);

  const login = async (username, password) => {
    const d = await api.post('/auth/login', { username, password });
    setUser(d.user);
    return d.user;
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    setUser(null);
  };

  const isAdmin = user?.role === 'admin';
  const can = perm => isAdmin || !!user?.[perm];

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isAdmin, can, serverError, retryConnection: checkSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
