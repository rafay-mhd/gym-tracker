// Cache-first so the app opens instantly with no signal. Every open also re-checks each file
// with the server; when one changed, the page is told and reloads itself (see app.js).
// Bump C when the file list changes.
const C = 'gym-v4', FILES = ['./', 'style.css', 'body.js', 'app.js', 'manifest.json', 'icon.png'];
// cache:'reload' / 'no-cache' bypass the browser's 10-minute HTTP cache, which otherwise re-serves old files.
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; // never touch the Google script calls
  e.respondWith((async () => {
    const c = await caches.open(C), hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request.url, { cache: 'no-cache' }).then(async r => {
      if (r.ok) {
        const tag = r.headers.get('etag'), changed = hit && tag && hit.headers.get('etag') !== tag;
        await c.put(e.request, r.clone());
        if (changed) (await self.clients.matchAll()).forEach(x => x.postMessage('updated'));
      }
      return r;
    }).catch(() => hit);
    if (!hit) return net;
    e.waitUntil(net);
    return hit;
  })());
});
