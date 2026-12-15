import React, { useState } from 'react';
import { Icons } from '../ui.jsx';

const DEFAULT_URL = import.meta.env.VITE_API_URL || '';

export default function ServerDown({ onRetry }) {
  const [url, setUrl] = useState(DEFAULT_URL || '');
  const [saved, setSaved] = useState(false);

  const save = () => {
    // Store custom URL in sessionStorage so api.js picks it up after reload
    // (This is a convenience for ad-hoc LAN switching — rebuild with VITE_API_URL for permanent change)
    sessionStorage.setItem('API_URL_OVERRIDE', url.replace(/\/+$/, ''));
    setSaved(true);
    setTimeout(() => { window.location.reload(); }, 500);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden">
        <div className="bg-red-500 px-6 pt-6 pb-5">
          <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center mb-3">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"/>
            </svg>
          </div>
          <h2 className="text-white font-bold text-lg">Cannot reach server</h2>
          <p className="text-white/70 text-sm mt-1">The EduManager server is not responding.</p>
        </div>

        <div className="p-6 space-y-5">
          <div className="bg-slate-50 rounded-2xl p-4 text-sm text-slate-600 space-y-2">
            <p className="font-semibold text-slate-700">What to check:</p>
            <ul className="space-y-1.5 list-none">
              {[
                'Is the server running? (run start.sh on the host machine)',
                'Is your phone on the same Wi-Fi network as the server?',
                'Is the server URL below correct?',
                'Is port 4000 open in your firewall?',
              ].map((t, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-brand-500 font-bold mt-0.5">·</span> {t}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">Server URL</label>
            <input
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              value={url}
              onChange={e => { setUrl(e.target.value); setSaved(false); }}
              placeholder="http://192.168.1.100:4000"
            />
            <p className="text-xs text-slate-400 mt-1">Your computer's local IP — find it in Wi-Fi settings.</p>
          </div>

          <div className="flex gap-3">
            <button onClick={onRetry}
              className="flex-1 flex items-center justify-center gap-2 border border-slate-200 text-slate-700 py-2.5 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors">
              {Icons.refresh('w-4 h-4')} Retry
            </button>
            <button onClick={save}
              className="flex-1 bg-brand-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-brand-700 transition-colors">
              {saved ? 'Reloading…' : 'Save & Reload'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
