// Network-first so updates show up; cached copy keeps the app working offline at the gym.
const C='gym-v1';
self.addEventListener('fetch',e=>e.respondWith(
  fetch(e.request).then(r=>{const c=r.clone();caches.open(C).then(k=>k.put(e.request,c));return r})
    .catch(()=>caches.match(e.request))));
