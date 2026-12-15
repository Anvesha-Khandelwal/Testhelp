// Backend URL resolution:
//   - In browser (served by Express):   uses relative /api  → same origin
//   - In Capacitor mobile app:          reads VITE_API_URL env variable
//     Set it in erp-client/.env.mobile  e.g.  VITE_API_URL=http://192.168.1.100:4000
//     Or override at runtime via sessionStorage key 'API_URL_OVERRIDE' (set by ServerDown.jsx)

const BASE = (
  sessionStorage.getItem('API_URL_OVERRIDE') ||
  import.meta.env.VITE_API_URL ||
  ''
) + '/api';

async function request(path, options = {}) {
  const res = await fetch(BASE + path, {
    credentials: 'include',
    headers: options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
    ...options,
    body: options.body && !(options.body instanceof FormData)
      ? JSON.stringify(options.body)
      : options.body,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  get:    (p)       => request(p),
  post:   (p, body) => request(p, { method: 'POST', body }),
  put:    (p, body) => request(p, { method: 'PUT',  body }),
  patch:  (p, body) => request(p, { method: 'PATCH', body }),
  del:    (p)       => request(p, { method: 'DELETE' }),
  upload: (p, formData) =>
    fetch(BASE + p, { method: 'POST', credentials: 'include', body: formData })
      .then(async r => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Upload failed');
        return d;
      }),
};
