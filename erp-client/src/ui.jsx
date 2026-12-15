import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';

// ─── Icons (inline SVG, no dependency) ────────────────────────────────────────
export const Icons = {
  check: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z" clipRule="evenodd"/></svg>,
  x: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z"/></svg>,
  warn: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clipRule="evenodd"/></svg>,
  info: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z" clipRule="evenodd"/></svg>,
  chevronDown: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd"/></svg>,
  spinner: (cls='') => <svg className={'animate-spin ' + cls} viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4Z"/></svg>,
  plus: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z"/></svg>,
  upload: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path d="M9.25 13.25a.75.75 0 0 0 1.5 0V4.636l2.955 3.129a.75.75 0 0 0 1.09-1.03l-4.25-4.5a.75.75 0 0 0-1.09 0l-4.25 4.5a.75.75 0 1 0 1.09 1.03L9.25 4.636v8.614Z"/><path d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z"/></svg>,
  download: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path d="M10.75 2.75a.75.75 0 0 0-1.5 0v8.614L6.295 8.235a.75.75 0 1 0-1.09 1.03l4.25 4.5a.75.75 0 0 0 1.09 0l4.25-4.5a.75.75 0 0 0-1.09-1.03l-2.955 3.129V2.75Z"/><path d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z"/></svg>,
  search: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z" clipRule="evenodd"/></svg>,
  filter: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M2.628 1.601C5.028 1.206 7.49 1 10 1s4.973.206 7.372.601a.75.75 0 0 1 .628.74v2.288a2.25 2.25 0 0 1-.659 1.59l-4.682 4.683a2.25 2.25 0 0 0-.659 1.59v3.037c0 .684-.31 1.33-.844 1.757l-1.937 1.55A.75.75 0 0 1 8 18.25v-5.757a2.25 2.25 0 0 0-.659-1.591L2.659 6.22A2.25 2.25 0 0 1 2 4.629V2.34a.75.75 0 0 1 .628-.74Z" clipRule="evenodd"/></svg>,
  edit: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path d="m5.433 13.917 1.262-3.155A4 4 0 0 1 7.58 9.42l6.92-6.918a2.121 2.121 0 0 1 3 3l-6.92 6.918c-.383.383-.84.685-1.343.886l-3.154 1.262a.5.5 0 0 1-.65-.65Z"/><path d="M3.5 5.75c0-.69.56-1.25 1.25-1.25H10A.75.75 0 0 0 10 3H4.75A2.75 2.75 0 0 0 2 5.75v9.5A2.75 2.75 0 0 0 4.75 18h9.5A2.75 2.75 0 0 0 17 15.25V10a.75.75 0 0 0-1.5 0v5.25c0 .69-.56 1.25-1.25 1.25h-9.5c-.69 0-1.25-.56-1.25-1.25v-9.5Z"/></svg>,
  trash: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z" clipRule="evenodd"/></svg>,
  arrowLeft: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z" clipRule="evenodd"/></svg>,
  user: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z"/></svg>,
  refresh: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.989a.75.75 0 0 0-.75.75v4.242a.75.75 0 0 0 1.5 0v-2.43l.31.31a7 7 0 0 0 11.712-3.138.75.75 0 0 0-1.449-.39Zm1.23-3.723a.75.75 0 0 0 .219-.53V2.929a.75.75 0 0 0-1.5 0V5.36l-.31-.31A7 7 0 0 0 3.239 8.188a.75.75 0 1 0 1.448.389A5.5 5.5 0 0 1 13.89 6.11l.311.31h-2.432a.75.75 0 0 0 0 1.5h4.243a.75.75 0 0 0 .53-.219Z" clipRule="evenodd"/></svg>,
  clipboard: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M15.988 3.012A2.25 2.25 0 0 1 18 5.25v6.5A2.25 2.25 0 0 1 15.75 14H13.5v-3.379a3 3 0 0 0-.879-2.121l-3.12-3.121a3 3 0 0 0-1.402-.791A2.252 2.252 0 0 1 10.255 3h5.733ZM10.5 4.5v1.25a3.25 3.25 0 0 1-3.25 3.25H6.75v8h7a2.25 2.25 0 0 0 2.25-2.25v-10a2.25 2.25 0 0 0-2.25-2.25H10.5Z" clipRule="evenodd"/><path fillRule="evenodd" d="M3 8a.75.75 0 0 1 .75-.75H7a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 8Zm0 2.5a.75.75 0 0 1 .75-.75h4.25a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75Z" clipRule="evenodd"/></svg>,
  logout: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 4.25A2.25 2.25 0 0 1 5.25 2h5.5A2.25 2.25 0 0 1 13 4.25v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 0-.75-.75h-5.5a.75.75 0 0 0-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 0 0 .75-.75v-2a.75.75 0 0 1 1.5 0v2A2.25 2.25 0 0 1 10.75 18h-5.5A2.25 2.25 0 0 1 3 15.75V4.25Zm13.03 4.47a.75.75 0 0 1 0 1.06l-2.5 2.5a.75.75 0 0 1-1.06-1.06l1.22-1.22H7.5a.75.75 0 0 1 0-1.5h6.19l-1.22-1.22a.75.75 0 0 1 1.06-1.06l2.5 2.5Z" clipRule="evenodd"/></svg>,
  key: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M8 7a5 5 0 1 1 3.61 4.804l-1.903 1.903A1 1 0 0 1 9 14H8v1a1 1 0 0 1-1 1H6v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-2a1 1 0 0 1 .293-.707L8.196 8.39A5.002 5.002 0 0 1 8 7Zm5-3a.75.75 0 0 0 0 1.5A1.5 1.5 0 0 1 14.5 7 .75.75 0 0 0 16 7a3 3 0 0 0-3-3Z" clipRule="evenodd"/></svg>,
  document: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.5 2A1.5 1.5 0 0 0 3 3.5v13A1.5 1.5 0 0 0 4.5 18h11a1.5 1.5 0 0 0 1.5-1.5V7.621a1.5 1.5 0 0 0-.44-1.06l-4.12-4.122A1.5 1.5 0 0 0 11.378 2H4.5Zm2.25 8.5a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Zm0 3a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Z" clipRule="evenodd"/></svg>,
  database: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 2C5.8 2 3 3.34 3 5v10c0 1.66 2.8 3 7 3s7-1.34 7-3V5c0-1.66-2.8-3-7-3Zm0 2c3.2 0 5 .95 5 1s-1.8 1-5 1-5-.95-5-1 1.8-1 5-1Zm5 4.28C13.7 8.75 11.95 9 10 9s-3.7-.25-5-.72V6.87C6.24 7.57 8.05 8 10 8s3.76-.43 5-1.13v1.41Zm0 3.5C13.7 12.25 11.95 12.5 10 12.5s-3.7-.25-5-.72v-1.41C6.24 11.07 8.05 11.5 10 11.5s3.76-.43 5-1.13v1.41Z" clipRule="evenodd"/></svg>,
  shield: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9.661 2.237a.531.531 0 0 1 .678 0 11.947 11.947 0 0 0 7.078 2.749.5.5 0 0 1 .479.425c.069.52.104 1.05.104 1.59 0 5.162-3.26 9.563-7.834 11.256a.48.48 0 0 1-.332 0C5.26 16.564 2 12.163 2 7c0-.538.035-1.069.104-1.589a.5.5 0 0 1 .48-.425 11.947 11.947 0 0 0 7.077-2.75Zm4.196 5.954a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clipRule="evenodd"/></svg>,
  eye: (cls='') => <svg className={cls} viewBox="0 0 20 20" fill="currentColor"><path d="M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path fillRule="evenodd" d="M.664 10.59a1.651 1.651 0 0 1 0-1.186A10.004 10.004 0 0 1 10 3c4.257 0 7.893 2.66 9.336 6.41.147.381.146.804 0 1.186A10.004 10.004 0 0 1 10 17c-4.257 0-7.893-2.66-9.336-6.41ZM14 10a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" clipRule="evenodd"/></svg>,
};

// ─── Toast ────────────────────────────────────────────────────────────────────
const ToastCtx = createContext(null);
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((type, message) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, type, message }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500);
  }, []);
  const toast = { success: m => push('success', m), error: m => push('error', m), info: m => push('info', m) };
  const cfg = {
    success: { icon: Icons.check('w-4 h-4'), bg: 'bg-emerald-600' },
    error: { icon: Icons.warn('w-4 h-4'), bg: 'bg-red-600' },
    info: { icon: Icons.info('w-4 h-4'), bg: 'bg-brand-600' }
  };
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="fixed top-3 inset-x-3 sm:left-auto sm:right-4 z-50 flex flex-col gap-2.5 sm:max-w-sm sm:w-full pointer-events-none">
        {toasts.map(t => {
          const c = cfg[t.type];
          return (
            <div key={t.id} className={`${c.bg} pointer-events-auto text-white text-sm px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 overflow-hidden relative`}>
              <div className="shrink-0 opacity-85">{c.icon}</div>
              <span className="flex-1 font-medium leading-snug">{t.message}</span>
              <button onClick={() => setToasts(tt => tt.filter(x => x.id !== t.id))} className="shrink-0 opacity-75 hover:opacity-100 p-1">
                {Icons.x('w-4 h-4')}
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ─── Button ───────────────────────────────────────────────────────────────────
export function Button({ variant = 'primary', size = 'md', className = '', children, loading, ...props }) {
  const base = 'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none focus-visible:ring-2 focus-visible:ring-offset-1 whitespace-nowrap';
  const sizes = { sm: 'px-3 py-2 sm:py-1.5 text-xs min-h-[36px] sm:min-h-0', md: 'px-4 py-2.5 text-sm min-h-[42px] sm:min-h-0', lg: 'px-5 py-3 text-sm min-h-[46px] sm:min-h-0' };
  const variants = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 shadow-sm focus-visible:ring-brand-500',
    secondary: 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 active:bg-slate-100 shadow-sm focus-visible:ring-brand-500',
    danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 shadow-sm focus-visible:ring-red-500',
    ghost: 'text-brand-600 hover:bg-brand-50 active:bg-brand-100 focus-visible:ring-brand-500',
    outline: 'border border-brand-300 text-brand-600 hover:bg-brand-50 focus-visible:ring-brand-500',
  };
  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} disabled={loading || props.disabled} {...props}>
      {loading ? Icons.spinner('w-4 h-4') : children}
    </button>
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────
export function Card({ title, subtitle, actions, children, className = '', noPad = false, bordered = true }) {
  return (
    <div className={`bg-white rounded-2xl ${bordered ? 'border border-slate-200' : ''} shadow-sm ${className}`}>
      {(title || actions) && (
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            {title && <h3 className="font-semibold text-slate-800 text-sm">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
        </div>
      )}
      <div className={noPad ? '' : 'p-4 sm:p-6'}>{children}</div>
    </div>
  );
}

// ─── Modal ────────────────────────────────────────────────────────────────────
export function Modal({ open, onClose, title, subtitle, children, footer, wide }) {
  useEffect(() => {
    const handler = e => { if (open && e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}>
      <div
        className={`bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} max-h-[92vh] flex flex-col pb-safe`}
        onClick={e => e.stopPropagation()}>
        <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mt-2.5 sm:hidden shrink-0" />
        <div className="flex items-start justify-between px-5 sm:px-6 pt-4 sm:pt-5 pb-3.5 sm:pb-4 border-b border-slate-100 shrink-0">
          <div className="min-w-0">
            <h3 className="font-semibold text-slate-800 text-base">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg p-1.5 ml-3 transition-colors shrink-0">
            {Icons.x('w-5 h-5')}
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-t border-slate-100 flex justify-end gap-2.5 sm:gap-3 shrink-0 bg-slate-50/50 sm:bg-white rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Confirm Dialog ───────────────────────────────────────────────────────────
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger, loading }) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={loading}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
      </>}>
      <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
    </Modal>
  );
}

// ─── Form Field ───────────────────────────────────────────────────────────────
export function Field({ label, children, hint, error, required }) {
  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          {label}{required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
      )}
      {children}
      {hint && <p className="text-xs text-slate-400 mt-1.5">{hint}</p>}
      {error && <p className="text-xs text-red-500 mt-1.5">{error}</p>}
    </div>
  );
}

export const inputCls = 'w-full border border-slate-200 bg-white rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all disabled:bg-slate-50 disabled:text-slate-500 min-h-[42px] sm:min-h-[38px]';

// ─── Alert ───────────────────────────────────────────────────────────────────
export function Alert({ type = 'error', children, className = '' }) {
  const cfg = {
    error: { bg: 'bg-red-50 border-red-200 text-red-700', icon: Icons.warn('w-4 h-4 shrink-0 mt-0.5') },
    info: { bg: 'bg-brand-50 border-brand-200 text-brand-700', icon: Icons.info('w-4 h-4 shrink-0 mt-0.5') },
    success: { bg: 'bg-emerald-50 border-emerald-200 text-emerald-700', icon: Icons.check('w-4 h-4 shrink-0 mt-0.5') },
    warn: { bg: 'bg-amber-50 border-amber-200 text-amber-800', icon: Icons.warn('w-4 h-4 shrink-0 mt-0.5') },
  };
  const c = cfg[type] || cfg.error;
  return (
    <div className={`flex items-start gap-2.5 ${c.bg} border rounded-xl px-4 py-3 text-sm ${className}`}>
      {c.icon}<div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
export function Stat({ label, value, icon, color = 'brand', trend }) {
  const colors = {
    brand: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    violet: 'bg-violet-50 text-violet-600',
    sky: 'bg-sky-50 text-sky-600',
    indigo: 'bg-indigo-50 text-indigo-600',
    rose: 'bg-rose-50 text-rose-600',
  };
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 uppercase tracking-wide truncate">{label}</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-800 mt-1 tabular-nums">{value ?? '—'}</p>
          {trend && <p className="text-xs text-slate-400 mt-1">{trend}</p>}
        </div>
        {icon && <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ml-2.5 ${colors[color]}`}>{icon}</div>}
      </div>
    </div>
  );
}

// ─── Badge ────────────────────────────────────────────────────────────────────
export function Badge({ color = 'gray', children, dot }) {
  const colors = {
    green: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    red: 'bg-red-50 text-red-700 border border-red-200',
    amber: 'bg-amber-50 text-amber-700 border border-amber-200',
    blue: 'bg-brand-50 text-brand-700 border border-brand-200',
    violet: 'bg-violet-50 text-violet-700 border border-violet-200',
    gray: 'bg-slate-100 text-slate-600 border border-slate-200',
    sky: 'bg-sky-50 text-sky-700 border border-sky-200',
  };
  const dots = { green: 'bg-emerald-500', red: 'bg-red-500', amber: 'bg-amber-500', blue: 'bg-brand-500', gray: 'bg-slate-400', violet: 'bg-violet-500', sky: 'bg-sky-500' };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${colors[color] || colors.gray}`}>
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dots[color] || dots.gray}`} />}
      {children}
    </span>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────
export function Empty({ title = 'No records found', message, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-5 text-center">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
        {Icons.clipboard('w-6 h-6 text-slate-400')}
      </div>
      <p className="text-sm font-medium text-slate-600">{title}</p>
      {message && <p className="text-xs text-slate-400 mt-1 max-w-xs">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ─── Loading ─────────────────────────────────────────────────────────────────
export function Loading({ text = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 gap-3 text-slate-400">
      {Icons.spinner('w-6 h-6 text-brand-500')}
      <span className="text-sm">{text}</span>
    </div>
  );
}

// ─── Page Header ─────────────────────────────────────────────────────────────
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="overflow-x-auto no-scrollbar max-w-full">
      <div className="inline-flex gap-1 p-1 bg-slate-100 rounded-xl min-w-full sm:min-w-0">
        {tabs.map(t => (
          <button key={t.key} onClick={() => onChange(t.key)}
            className={`px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all whitespace-nowrap flex-1 sm:flex-initial flex items-center justify-center gap-1.5 ${active === t.key ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            <span>{t.label}</span>
            {t.badge != null && (
              <span className={`text-[11px] px-1.5 py-0.5 rounded-full ${active === t.key ? 'bg-brand-100 text-brand-700' : 'bg-slate-200 text-slate-600'}`}>
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Pagination ───────────────────────────────────────────────────────────────
export function Pagination({ page, pages, total, perPage, onChange }) {
  if (pages <= 1) return null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-4 pb-3 border-t border-slate-100 mt-4">
      <span className="text-xs text-slate-500">Showing {from}–{to} of {total}</span>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>← Prev</Button>
        <span className="px-3 py-1.5 text-xs text-slate-500 font-medium">{page} / {pages}</span>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next →</Button>
      </div>
    </div>
  );
}

// ─── Export Dropdown ─────────────────────────────────────────────────────────
export function ExportMenu({ onExport }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <Button variant="secondary" size="sm" onClick={() => setOpen(o => !o)}>
        {Icons.download('w-4 h-4')} Export {Icons.chevronDown('w-3 h-3')}
      </Button>
      {open && (
        <div className="absolute right-0 mt-1 w-40 bg-white border border-slate-200 rounded-xl shadow-lg z-20 overflow-hidden">
          {['Excel (.xlsx)', 'CSV (.csv)', 'PDF (.pdf)'].map((label, i) => (
            <button key={i} onClick={() => { setOpen(false); onExport(['xlsx','csv','pdf'][i]); }}
              className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Status indicator ────────────────────────────────────────────────────────
export function StatusPill({ value }) {
  const map = {
    active: ['green', 'Active'],
    inactive: ['gray', 'Inactive'],
    completed: ['green', 'Completed'],
    scheduled: ['blue', 'Scheduled'],
    present: ['green', 'Present'],
    absent: ['red', 'Absent'],
    excused: ['amber', 'Excused'],
    exact: ['red', 'Exact Repeat'],
    similar: ['amber', 'Similar'],
    new: ['green', 'Fresh'],
  };
  const [color, label] = map[value] || ['gray', value];
  return <Badge color={color} dot>{label}</Badge>;
}
