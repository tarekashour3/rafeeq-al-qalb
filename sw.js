/* رَفِيقُ الْقَلْبِ — service worker للعمل دون إنترنت */
const CACHE='rafeeq-v1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  const isFont=url.origin==='https://fonts.googleapis.com'||url.origin==='https://fonts.gstatic.com';
  e.respondWith(
    caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{
      if(r.ok&&(url.origin===location.origin||isFont)){
        const copy=r.clone(); caches.open(CACHE).then(c=>c.put(e.request,copy));
      }
      return r;
    }).catch(()=>caches.match('index.html')))
  );
});
