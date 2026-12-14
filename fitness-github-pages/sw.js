const cacheName='fitness-shell-v1';
const shell=['./','./index.html','./style.css','./app.js','./plan.js','./db.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('fitness-shell-')&&key!==cacheName) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  const asset=shell.find(path=>new URL(path,self.registration.scope).pathname===url.pathname);
  if(event.request.mode==='navigate' && (asset==='./'||asset==='./index.html')){
    event.respondWith(caches.match('./',{cacheName}).then(hit=>hit||fetch(event.request)));return;
  }
  if(asset)event.respondWith(caches.match(asset,{cacheName}).then(hit=>hit||fetch(event.request)));
});

