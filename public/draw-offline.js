// Keeps the drawing tool working without the internet, after it has been opened once.
// Only /draw/ is looked after. Everything else on the site goes to the network as usual.
const NAME = 'qutlas-draw-1';
const lasting = (url) => url.origin === location.origin && (url.pathname.startsWith('/_next/static/') || url.pathname === '/icon_logo.png');

self.addEventListener('install', (event) => event.waitUntil((async () => {
  const store = await caches.open(NAME);
  const page = await fetch('/draw/', { cache: 'no-cache' });
  if (!page.ok) throw new Error('not now');
  const html = await page.clone().text();
  await store.put('/draw/', page);
  const parts = [...new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s)]+/g)].map((found) => found[0]))];
  await Promise.all(parts.map((part) => store.add(part).catch(() => {})));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('qutlas-draw-') && name !== NAME) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && url.origin === location.origin && url.pathname.startsWith('/draw')) {
    // The newest page when there is internet, the kept one when there is not.
    event.respondWith((async () => {
      const store = await caches.open(NAME);
      try {
        const fresh = await fetch(request);
        if (fresh.ok && !fresh.redirected) await store.put('/draw/', fresh.clone());
        return fresh;
      } catch { return (await store.match('/draw/')) ?? Response.error(); }
    })());
  } else if (lasting(url)) {
    // These files never change once made, so the kept one is always right.
    event.respondWith((async () => {
      const store = await caches.open(NAME);
      const kept = await store.match(request, { ignoreSearch: true });
      if (kept) return kept;
      const fresh = await fetch(request);
      if (fresh.ok) await store.put(request, fresh.clone());
      return fresh;
    })());
  }
});
