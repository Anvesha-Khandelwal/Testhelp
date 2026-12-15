const CACHE_NAME = 'career-line-shell-v1';
const SHELL_URLS = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_URLS).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // Never intercept non-GET or API calls (always hit live database)
  if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return;

  // Network-first for HTML navigation so fresh deploys load right away
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('/').then(cached => cached || new Response(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;text-align:center;padding:48px 20px;color:#172033;background:#F5F7FB"><h2>Career Line Coaching Offline</h2><p style="color:#68758A">Unable to reach the Career Line Coaching server. Check your connection and tap Retry.</p><button onclick="location.reload()" style="padding:12px 24px;background:#2563EB;color:#fff;border:0;border-radius:12px;font-size:15px;font-weight:600">Retry</button></body>',
          { headers: { 'Content-Type': 'text/html' } }
        )))
    );
    return;
  }

  // Cache-first for static assets (/assets/*, icons)
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
