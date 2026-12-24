// Derma: handwriting and pictures are kept in IndexedDB, not in localStorage. Safari gives a site only ~5 MB of
// localStorage, and a few chapters of handwriting filled it ("the writing was not saved, storage is full").
// The other scripts keep calling localStorage as before: for these keys getItem/setItem/removeItem/key/length are
// answered from an in-memory copy that is loaded from IndexedDB before the page is shown and written back to it.
// Without IndexedDB (rare private modes) everything stays in localStorage as before.
(function(){if(window.DermaStore)return;
let ls=null;try{ls=window.localStorage}catch(e){}
if(!ls||!window.indexedDB){window.DermaStore={ready:Promise.resolve(false),on:false};return}
const SP=Storage.prototype,G=SP.getItem,S=SP.setItem,R=SP.removeItem,K=SP.key,LD=Object.getOwnPropertyDescriptor(SP,'length');
const M=new Map(),W=new Set(),pend=new Map();let db=null,on=true,ok=false,kc=null;
const BIG=(k,v)=>typeof k==='string'&&(/^derm-(ink|img)-/.test(k)||(v!=null&&String(v).length>150000));
const isQ=e=>e&&(e.name==='QuotaExceededError'||e.code===22||e.code===1014);
function put1(k,v){return new Promise(res=>{try{const tx=db.transaction('kv','readwrite'),s=tx.objectStore('kv');v==null?s.delete(k):s.put(v,k);tx.oncomplete=()=>res(true);tx.onerror=tx.onabort=()=>res(false)}catch(e){res(false)}})}
function openDb(){return new Promise(res=>{let r;try{r=indexedDB.open('derma-store',1)}catch(e){res(null);return}
  r.onupgradeneeded=()=>{try{r.result.createObjectStore('kv')}catch(e){}};r.onsuccess=()=>res(r.result);r.onerror=r.onblocked=()=>res(null);setTimeout(()=>res(null),4000)})}
// Safari can drop the page's connection to IndexedDB after the app was open a long time (2026-12-22: her last 10 minutes
// of writing were missing after the iPad reloaded the page, and came back only from the synced copy). A failed write
// now reconnects and tries again with the newest value; if that fails too, the value goes to localStorage
// (listed in derma-store-fb, preferred over IndexedDB at the next start) and she is warned.
const FBK='derma-store-fb';let fb=[];try{fb=JSON.parse(G.call(ls,FBK)||'[]')||[]}catch(e){fb=[]}
function warn(){try{const t='⚠️ הכתיבה האחרונה לא נשמרה במכשיר הזה. אם הסנכרון מחובר היא שמורה בחשבון. כדאי לסגור ולפתוח את האפליקציה.';let w=document.getElementById('warn');
  if(!w){w=document.createElement('div');w.id='derma-store-warn';w.style.cssText='position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:99999;background:#fff3cd;color:#664d03;border:1px solid #e0c36a;border-radius:10px;padding:8px 12px;font:600 14px system-ui;direction:rtl';(document.body||document.documentElement).appendChild(w)}
  w.textContent=t;w.hidden=false}catch(e){}}
let healing=null;
// values whose IndexedDB write has not finished yet; flush() copies them to localStorage when the page is left, because
// a write still running then can be cut off (2026-12-24 test: a stroke saved just before leaving the chapter was lost)
const inflight=new Map();
async function put(k,v){if(!ok){pend.set(k,v);return true}
  inflight.set(k,v);const r=await put0(k,v);if(inflight.get(k)===v)inflight.delete(k);return r}
async function put0(k,v){
  if(await put1(k,v)){if(fb.includes(k)&&M.get(k)===(v==null?undefined:v)){fb=fb.filter(x=>x!==k);try{fb.length?S.call(ls,FBK,JSON.stringify(fb)):R.call(ls,FBK)}catch(e){}try{R.call(ls,k)}catch(e){}}return true}
  if(!healing)healing=openDb().then(d=>{healing=null;if(d){try{db.close()}catch(e){}db=d}return !!d});await healing;
  const cur=M.has(k)?M.get(k):null;   // the newest value, not the one that failed
  if(await put1(k,cur))return true;
  try{if(cur==null)R.call(ls,k);else S.call(ls,k,cur);if(!fb.includes(k)){fb.push(k);S.call(ls,FBK,JSON.stringify(fb))}return true}catch(e){}
  warn();return false}
function keep(k,v){v=String(v);M.set(k,v);W.add(k);kc=null;return put(k,v)}
SP.getItem=function(k){if(this===ls&&on&&M.has(k))return M.get(k);return G.call(this,k)};
SP.setItem=function(k,v){
  if(this===ls&&on&&BIG(k,v)){keep(k,v);if(ok&&!fb.includes(k)){try{R.call(ls,k)}catch(e){}}return}
  try{if(this===ls&&M.has(k)){M.delete(k);kc=null;put(k,null)}return S.call(this,k,v)}
  catch(e){if(this===ls&&on&&isQ(e)){keep(k,v);try{R.call(ls,k)}catch(_){}return}throw e}};
SP.removeItem=function(k){if(this===ls&&M.has(k)){M.delete(k);W.add(k);kc=null;put(k,null)}return R.call(this,k)};
function keys(){if(kc)return kc;const a=[],n=LD.get.call(ls);for(let i=0;i<n;i++){const k=K.call(ls,i);if(k!=null&&!M.has(k))a.push(k)}for(const k of M.keys())a.push(k);return kc=a}
SP.key=function(i){if(this===ls&&on&&M.size)return keys()[i]??null;return K.call(this,i)};
try{Object.defineProperty(SP,'length',{configurable:true,enumerable:true,get(){if(this===ls&&on&&M.size)return keys().length;return LD.get.call(this)}})}catch(e){}
const ready=new Promise(res=>{let r;try{r=indexedDB.open('derma-store',1)}catch(e){res(null);return}
    r.onupgradeneeded=()=>{try{r.result.createObjectStore('kv')}catch(e){}};r.onsuccess=()=>res(r.result);r.onerror=r.onblocked=()=>res(null);setTimeout(()=>res(null),4000)})
  .then(d=>new Promise(res=>{if(!d){res(false);return}db=d;
    try{const tx=d.transaction('kv','readonly'),q=tx.objectStore('kv').openCursor();
      q.onsuccess=()=>{const c=q.result;if(c){if(!W.has(c.key))M.set(c.key,c.value);c.continue()}else res(true)};q.onerror=()=>res(false)}catch(e){res(false)}}))
  .then(async good=>{
    if(!good){on=false;for(const[k,v] of pend)try{v==null?R.call(ls,k):S.call(ls,k,v)}catch(e){}pend.clear();M.clear();kc=null;return false}
    ok=true;for(const[k,v] of pend)await put(k,v);pend.clear();
    // move what is already in localStorage (removed there only after IndexedDB confirmed the copy)
    const mv=[];const n=LD.get.call(ls);for(let i=0;i<n;i++){const k=K.call(ls,i);if(k==null)continue;const v=G.call(ls,k);if(BIG(k,v))mv.push([k,v])}
    for(const[k,v] of mv){if(fb.includes(k)){M.set(k,v);kc=null;if(await put(k,v))try{R.call(ls,k)}catch(e){}}else if(!M.has(k)){M.set(k,v);kc=null;if(await put(k,v))try{R.call(ls,k)}catch(e){}}else try{R.call(ls,k)}catch(e){}}
    for(const k of M.keys())if(G.call(ls,k)!=null&&!fb.includes(k))try{R.call(ls,k)}catch(e){}
    kc=null;return true});
function flush(){const todo=[...pend,...inflight];if(!todo.length)return;let ch=false;
  for(const[k,v] of todo){try{if(v==null)R.call(ls,k);else S.call(ls,k,v);if(!fb.includes(k)){fb.push(k);ch=true}}catch(e){}}
  if(ch)try{S.call(ls,FBK,JSON.stringify(fb))}catch(e){}}
window.DermaStore={ready,flush,get on(){return on},size(){let n=0;for(const v of M.values())n+=v.length;return n}};
})();
