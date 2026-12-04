// Service worker of Chess à la Carte: lets the page be installed as an app and opened without a network.
// Network first (a new version of the page is shown as soon as it is online), the cache is the fallback.
const CACHE = 'chessalacarte-v1';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg', 'vendor/peerjs.min.js', 'vendor/nostr.bundle.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return; // analytics, the PeerJS broker, etc. are left alone
  const fresh = r.mode === 'navigate' || /\.html$|\/$/.test(new URL(r.url).pathname);
  e.respondWith(fetch(r, fresh ? { cache: 'no-cache' } : undefined).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(hit => hit || (r.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
