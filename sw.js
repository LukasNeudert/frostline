/* EMBERAIL — service worker: the game opens instantly the second time and works without signal.
   Pages are fetched fresh when online (so updates arrive at once); scripts, styles and pictures come from the cache
   and are refreshed in the background. Files carry ?v= versions, so a new release never mixes with an old one. */
const CACHE = 'stoker-v2';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'play.html', 'manifest.webmanifest', 'assets/icon-192.png']).catch(() => {}))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
/* push notifications planned by the game (see push.js) */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Emberail', { body: d.body || '', tag: d.tag || 'stoker', renotify: true, icon: 'assets/icon-192.png', badge: 'assets/icon-192.png' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { for (const c of cs) if ('focus' in c) return c.focus(); return self.clients.openWindow('./play.html'); }));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    /* the landing page (/) and the game (/play) are kept for offline starts; other pages (privacy…) are not */
    const key = /\/(index\.html)?$/.test(url.pathname) ? 'index.html' : /\/play(\.html)?$/.test(url.pathname) ? 'play.html' : null;
    e.respondWith(fetch(req).then(r => { if (key && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return r; }).catch(() => (key ? caches.match(key).then(h => h || caches.match('play.html')) : caches.match(req))));
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => {
    const net = fetch(req).then(r => {
      if (r && r.ok) {
        c.put(req, r.clone());
        /* drop older ?v= copies of the same file so the cache never piles up */
        if (url.search) c.keys().then(ks => ks.forEach(k => { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k); }));
      }
      return r;
    }).catch(() => hit);
    return hit || net;
  })));
});
