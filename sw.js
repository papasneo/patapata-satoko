// ぱたぱたさとこ - オフライン用サービスワーカー（このフォルダだけを担当）
// 起動はキャッシュから一瞬で。裏で最新版を取りにいき、次に開いたときに新しくなる。
const CACHE='pps-v19';
const CORE=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('pps-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin)return;
  if(url.pathname.endsWith('/version.json'))return; // 更新チェックは毎回ネットから
  const isPage=req.mode==='navigate'||url.pathname.endsWith('/')||url.pathname.endsWith('/index.html');
  const key=isPage?new URL('./',self.registration.scope).href:req;
  e.respondWith(caches.open(CACHE).then(c=>c.match(key).then(hit=>{
    const net=fetch(req,{cache:'no-store'}).then(r=>{if(r.ok)c.put(key,r.clone());return r;});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit;}
    return net;
  })));
});
