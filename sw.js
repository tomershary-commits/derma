// Derma offline cache. Every build has its own cache (VERSION), so what is in it is always this build's.
// Pages, scripts and chapters are served from that cache right away (fast page changes, works offline);
// a chapter not seen yet in this build is fetched once from the server and kept. Anything else: network first.
const VERSION='i510829f43f';
const CACHE='derma-'+VERSION;
const FILES=["./", "derma.js", "fflate.js", "store.js", "sync.js", "qrcode.js", "h2c.js", "jspdf.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "00.html", "152.html", "100.html", "99.html", "101.html", "102.html", "97.html", "98.html", "95.html", "96.html", "93.html", "86.html", "88.html", "94.html", "85.html", "83b.html", "83a.html", "81a.html", "77a.html", "79.html", "78.html", "77b.html", "76.html", "74a.html", "75.html", "74b.html", "71.html", "72.html", "73.html", "70b.html", "70a.html", "68.html", "66.html", "67b.html", "01.html", "02.html", "03.html", "04.html", "05.html", "06.html", "07.html", "08.html", "09.html", "10.html", "11.html", "12.html", "13.html", "14.html", "15.html", "16.html", "17.html", "18a.html", "18b.html", "19.html", "20.html", "21a.html", "21b-d.html", "22.html", "23.html", "24.html", "25.html", "26.html", "27.html", "28.html", "29.html", "30.html", "31.html", "32.html", "33.html", "34.html", "36.html", "37.html", "38a.html", "38b.html", "39.html", "40.html", "41-43.html", "44.html", "45.html", "46.html", "47.html", "48.html", "49.html", "50.html", "51.html", "52.html", "53a.html", "53b.html", "54.html", "55.html", "56.html", "57.html", "58.html", "59.html", "60.html", "61a.html", "64.html", "61b.html", "62.html", "63c.html", "63a.html", "63b.html", "65.html", "67a.html", "69.html", "80.html", "81b.html", "82.html", "84.html", "87.html", "91.html", "92.html", "118.html", "120.html", "path00.html", "path01.html", "path02.html", "path03.html", "path04.html", "review.html", "exam.html", "mine.html", "compare.html", "search.html", "report.html", "status.html", "index.html", "path.html", "data/00.bin", "data/152.bin", "data/100.bin", "data/99.bin", "data/101.bin", "data/102.bin", "data/97.bin", "data/98.bin", "data/95.bin", "data/96.bin", "data/93.bin", "data/86.bin", "data/88.bin", "data/94.bin", "data/85.bin", "data/83b.bin", "data/83a.bin", "data/81a.bin", "data/77a.bin", "data/79.bin", "data/78.bin", "data/77b.bin", "data/76.bin", "data/74a.bin", "data/75.bin", "data/74b.bin", "data/71.bin", "data/72.bin", "data/73.bin", "data/70b.bin", "data/70a.bin", "data/68.bin", "data/66.bin", "data/67b.bin", "data/01.bin", "data/02.bin", "data/03.bin", "data/04.bin", "data/05.bin", "data/06.bin", "data/07.bin", "data/08.bin", "data/09.bin", "data/10.bin", "data/11.bin", "data/12.bin", "data/13.bin", "data/14.bin", "data/15.bin", "data/16.bin", "data/17.bin", "data/18a.bin", "data/18b.bin", "data/19.bin", "data/20.bin", "data/21a.bin", "data/21b-d.bin", "data/22.bin", "data/23.bin", "data/24.bin", "data/25.bin", "data/26.bin", "data/27.bin", "data/28.bin", "data/29.bin", "data/30.bin", "data/31.bin", "data/32.bin", "data/33.bin", "data/34.bin", "data/36.bin", "data/37.bin", "data/38a.bin", "data/38b.bin", "data/39.bin", "data/40.bin", "data/41-43.bin", "data/44.bin", "data/45.bin", "data/46.bin", "data/47.bin", "data/48.bin", "data/49.bin", "data/50.bin", "data/51.bin", "data/52.bin", "data/53a.bin", "data/53b.bin", "data/54.bin", "data/55.bin", "data/56.bin", "data/57.bin", "data/58.bin", "data/59.bin", "data/60.bin", "data/61a.bin", "data/64.bin", "data/61b.bin", "data/62.bin", "data/63c.bin", "data/63a.bin", "data/63b.bin", "data/65.bin", "data/67a.bin", "data/69.bin", "data/80.bin", "data/81b.bin", "data/82.bin", "data/84.bin", "data/87.bin", "data/91.bin", "data/92.bin", "data/118.bin", "data/120.bin", "data/path00.bin", "data/path01.bin", "data/path02.bin", "data/path03.bin", "data/path04.bin", "data/review.bin", "data/exam.bin", "data/mine.bin", "data/compare.bin", "data/search.bin", "data/report.bin", "data/status.bin", "data/index.bin", "data/path.bin"];
const CORE=FILES.filter(f=>!f.startsWith('data/')||f==='data/index.bin');
const BASE=new URL(self.registration.scope).pathname;
self.addEventListener('install',e=>{
  // 'reload' skips the browser's HTTP cache, so a freshly published build is not mixed with the previous one
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('derma-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
const net=req=>fetch(req.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(ca=>ca.put(req,c))}return r});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const path=u.pathname.startsWith(BASE)?u.pathname.slice(BASE.length):u.pathname;
  const mine=path===''||FILES.includes(path);
  if(mine){
    e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(hit=>hit||
      fetch(new Request(u.pathname,{cache:'reload',credentials:'same-origin'})).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(ca=>ca.put(e.request,c))}return r})
        .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./')))));
    return;
  }
  e.respondWith(net(e.request).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./'))));
});
