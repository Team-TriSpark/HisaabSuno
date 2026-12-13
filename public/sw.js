/* HisaabSuno service worker: keeps the app shell on the phone so a meeting survives a dropped network.
 *  - static build assets (/_next/static, fonts, icons): cache first (their names change with every build)
 *  - pages: network first, falling back to the last copy seen, then to the cached home page
 *  - API GET: network first, cached copy only when offline
 *  - API POST (and every other non-GET): never cached, never touched; the page's offline queue handles saves
 *  - 'warm' message from the page (NetworkStatus): fetch and keep the main screens, the open meeting and every passbook
 *    while online, so they open with no network even if they were never visited
 */
const VERSION = 'hs-r3-4';
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const API = `${VERSION}-api`;
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => c.addAll(SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStatic = (url) =>
  url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || /\.(woff2?|ttf|svg|png|ico|css)$/.test(url.pathname);

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function networkFirst(req, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  } catch (e) {
    // ignoreVary: a saved page answers a later visit even if Next's request headers differ
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    if (fallbackUrl) {
      const shell = await cache.match(fallbackUrl);
      if (shell) return shell;
    }
    throw e;
  }
}

const WARM_MAX = 80;
async function warm(urls) {
  const pages = await caches.open(PAGES);
  const api = await caches.open(API);
  const statics = await caches.open(STATIC);
  for (const u of urls.slice(0, WARM_MAX)) {
    try {
      const url = new URL(u, self.location.origin);
      if (url.origin !== self.location.origin) continue;
      const res = await fetch(url.href, { credentials: 'same-origin' });
      if (!res.ok || res.type !== 'basic') continue;
      if (url.pathname.startsWith('/api/')) {
        await api.put(url.href, res);
        continue;
      }
      await pages.put(url.href, res.clone());
      // a page is useless offline without its scripts and styles: keep every /_next/static file it names
      const html = await res.text();
      for (const m of new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])) {
        if (!(await statics.match(m))) {
          const a = await fetch(m).catch(() => null);
          if (a && a.ok) await statics.put(m, a);
        }
      }
    } catch {
      /* offline or a server error: keep the older copy */
    }
  }
}

self.addEventListener('message', (event) => {
  const d = event.data;
  if (d && d.type === 'warm' && Array.isArray(d.urls)) event.waitUntil(warm(d.urls));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // POSTs go straight to the network, never cached
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js' || url.pathname.startsWith('/api/health') || url.pathname.startsWith('/api/bench')) return;
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirst(req, API));
    return;
  }
  if (isStatic(url)) {
    event.respondWith(cacheFirst(req));
    return;
  }
  // pages and React Server Component payloads
  const isNav = req.mode === 'navigate';
  event.respondWith(networkFirst(req, PAGES, isNav ? '/' : undefined));
});
