// Immer zuerst das Netz fragen, damit Updates sofort ankommen; ohne Netz geht das Üben weiter.
const C = 'ladenschluss';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/ws/')) return;
  const key = u.origin + u.pathname;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(key, k))); } return r; }).catch(async () => (await caches.match(key)) || Response.error()));
});
