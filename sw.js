/* Guarda o app no tablet para funcionar sem internet. Troque VERSAO a cada publicação. */
const VERSAO="cabine-0.2.2";
const ARQS=["./","index.html","app.js","dados.js","manifest.webmanifest","vendor/leaflet.js","vendor/leaflet.css","img/sat.jpg","icons/icon-192.png","icons/icon-512.png","icons/icon-512-maskable.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(VERSAO).then(c=>c.addAll(ARQS)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSAO&&k.startsWith("cabine-")).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET")return;
  if(u.origin===location.origin){ /* arquivos do app: cache primeiro */
    e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));return}
  if(u.hostname.endsWith("arcgisonline.com")){ /* satélite fora da imagem: guarda o que já foi visto */
    e.respondWith(caches.open("cabine-tiles").then(c=>c.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok||res.type==="opaque")c.put(e.request,res.clone());return res}).catch(()=>new Response("",{status:504})))));
  }
});
