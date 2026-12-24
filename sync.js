window.DERMA_FB={"apiKey": "AIzaSyC1PnMOYCFSO_8BGvyNUJKmJDSpW9if0m0", "authDomain": "derma-32db1.firebaseapp.com", "projectId": "derma-32db1", "storageBucket": "derma-32db1.firebasestorage.app", "messagingSenderId": "785845859487", "appId": "1:785845859487:web:46da8fde5796f029d09eaa"};
window.DERMA_FB2={"apiKey": "AIzaSyCKaQrL9dLDxpKM43BDRQGObhCBSvwvHUU", "authDomain": "derma-users.firebaseapp.com", "projectId": "derma-users", "storageBucket": "derma-users.firebasestorage.app", "messagingSenderId": "1072307854024", "appId": "1:1072307854024:web:90d5b3e5690671638263fd"};
window.DERMA_NOTIFY="548c2e82f0d80925e386ed605c56effc";
// Derma sync: keeps marks, notes, flags, handwriting, reading position and study progress the same on all of the
// owner's devices. She signs in ONCE on each device with an e-mail and password (Firebase Authentication); after that
// every change goes up within a second or two and the other devices get it live.
// Storage: Firestore, one document per localStorage key under users/<uid>/keys. The database rules allow each signed-in
// user to read and write only her own documents, so colleagues who use the site (with or without their own user)
// never see her marks and never write into them. Someone who never signs in keeps working on local storage only:
// the Firebase code is not even downloaded for them.
// Two Firebase projects (2026-12-22, her choice): the owner's account stays in the first project (DERMA_FB) exactly as
// before; everyone who registers since then goes to a separate project (DERMA_FB2, "derma-users"), so other people's
// use can never eat into her free quota or touch her data. Sign-in tries her project first, then the users' one.
// When DERMA_FB2 is set, a personal account is required on every page (the panel cannot be closed; offline, it can be
// skipped for this visit). Local data is never deleted: marks made on a device are merged into the account at sign-in.
// Merge rule: every synced key carries the time it last changed; the newer version wins. On the first sign-in of a
// device, what it already had is merged with what is in the account (nothing is lost).
(function(){
'use strict';
if(window.DermaSync&&window.DermaSync._attach){window.DermaSync._attach();return}   // page re-written by derma.js: same window, just rewire the UI
const SP=Storage.prototype;
if(!window.__dsO)window.__dsO={set:SP.setItem,remove:SP.removeItem};
const O=window.__dsO;
const ST='derma-sync-fb',META='derma-sync-meta',SEEN='derma-sync-seen',SDK='https://www.gstatic.com/firebasejs/10.12.2/';
const EXC=/^(derma-key|derma-sync|derma-theme|derm-fs|derma-say-|derma-pos-)/;
const isSync=k=>typeof k==='string'&&/^(ch\d|derm)/.test(k)&&!EXC.test(k);
const MAXV=900000,PART=400000;   // a Firestore document holds up to 1 MB: bigger values go in parts
const bytes=v=>{if(v==null)return 0;try{return new Blob([v]).size}catch(e){return v.length*2}};
let ls=null;try{ls=window.localStorage}catch(e){}
const rd=(k,d)=>{try{const v=ls.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}};
const wr=(k,v)=>{try{O.set.call(ls,k,JSON.stringify(v))}catch(e){}};
let st=rd(ST,null)||{},meta=rd(META,{}),seen=rd(SEEN,{}),applying=false,pushT=0,be=null,user=null,unsub=null,errShown=0,lastTouch=0,started=null,pendingReload=false,pushing=null;
const dirty=new Set(Array.isArray(st.dirty)?st.dirty:[]),fresh=new Set(),pushedT={},failedK=new Set();
// keys the open page keeps in memory (the chapter's marks); the pen layer reloads its own data on the storage event
const isOpenKey=k=>{const c=window.DERMA_CH&&window.DERMA_CH.ch;return !!c&&(k===c||(k.endsWith('-'+c)&&k.indexOf('derm-ink-')!==0&&k.indexOf('derm-img-')!==0))};
const signed=()=>!!st.uid;
const saveSt=()=>{st.dirty=[...dirty];wr(ST,st)};

// ---------- record every change to a synced key ----------
if(!window.__dsPatched&&ls){window.__dsPatched=true;
  SP.setItem=function(k,v){
    if(this!==ls||applying||!isSync(k))return O.set.call(this,k,v);
    // the open page still holds the older copy (before the other device's update was loaded): add to it, never write over it
    if(fresh.has(k)){try{const cur=ls.getItem(k);if(cur!=null)v=JSON.stringify(deep(JSON.parse(cur),JSON.parse(v)))}catch(e){}}
    let same=false;try{same=ls.getItem(k)===String(v)}catch(e){}
    O.set.call(this,k,v);if(!same)touch(k);
  };
  SP.removeItem=function(k){
    if(this!==ls||applying||!isSync(k))return O.remove.call(this,k);
    const had=ls.getItem(k)!=null;O.remove.call(this,k);if(had)touch(k);
  };
}
// changes go to the other devices ~30 s after the last one (her ask 2026-12-24: no need to be live while writing),
// or at once when a note is closed, the pen is put away, or the page/app is left. Saved on this device at once.
const PUSHWAIT=30000;
function touch(k){meta=rd(META,{});meta[k]=Date.now();wr(META,meta);lastTouch=Date.now();if(!signed())return;dirty.add(k);saveSt();clearTimeout(pushT);pushT=setTimeout(()=>push().catch(()=>{}),PUSHWAIT)}

// values over ~0.9 MB (a chapter full of handwriting) are stored in parts; older app versions ignore these documents
function collect(docs,only){const o={},parts={},big=[];
  for(const x of docs){if(!x||typeof x.k!=='string')continue;
    if(x.k.startsWith('~p:'))parts[x.k.slice(3)+'|'+x.t+'|'+x.i]=x.v;else if(x.k.startsWith('~big:'))big.push(x);else if(!only||only.has(x.k))o[x.k]={t:x.t||0,v:x.v==null?null:x.v,b:x.b}}
  for(const x of big){const k=x.k.slice(5);if(only&&!only.has(k))continue;let v='';for(let i=0;i<x.n;i++){const c=parts[k+'|'+x.t+'|'+i];if(c==null){v=null;break}v+=c}
    if(v!=null&&(!o[k]||(x.t||0)>o[k].t))o[k]={t:x.t||0,v,b:x.b}}
  return o}
// writes grouped in batches under the request size limit; a big value goes with all its parts in one batch
function plan(items){const out=[];let B=[],sz=0;const flush=()=>{if(B.length){out.push(B);B=[];sz=0}};
  for(const[k,r] of items){const L=bytes(r.v);
    if(L>MAXV){flush();const P=[];for(let i=0;i<r.v.length;i+=PART)P.push(r.v.slice(i,i+PART));
      P.forEach((c,i)=>B.push([encodeURIComponent(k)+'~'+i,{k:'~p:'+k,i,t:r.t,v:c}]));B.push([encodeURIComponent(k)+'~m',Object.assign({k:'~big:'+k,t:r.t,n:P.length},r.b!=null?{b:r.b}:{})]);flush();continue}
    if(sz+L>6e6||B.length>=400)flush();B.push([encodeURIComponent(k),Object.assign({k,t:r.t,v:r.v},r.b!=null?{b:r.b}:{})]);sz+=L}
  flush();return out}

// ---------- Firebase (loaded only for a device that signs in) ----------
const BE={};
const hasUsers=()=>!!(window.DERMA_FB2&&window.DERMA_FB2.apiKey);
const proj=()=>st.proj==='u'?'u':'m';
function backend(p){
  p=p||proj();
  if(BE[p])return BE[p];
  if(window.__dermaFbMock)return BE[p]=Promise.resolve(window.__dermaFbMock[p]||window.__dermaFbMock);
  const C=p==='u'?window.DERMA_FB2:window.DERMA_FB;if(!C||!C.apiKey)return Promise.reject(Object.assign(new Error('nocfg'),{code:'nocfg'}));
  const be=BE[p]=(async()=>{
    const [A,U,F]=await Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-auth.js'),import(SDK+'firebase-firestore.js')]);
    const app=p==='u'?A.initializeApp(C,'derma-users'):A.initializeApp(C),auth=U.getAuth(app),db=F.getFirestore(app);
    const col=uid=>F.collection(db,'users',uid,'keys');
    const rec=d=>{const x=d.data();return [x.k,{t:x.t||0,v:x.v==null?null:x.v}]};
    const ref=(uid,id)=>F.doc(db,'users',uid,'keys',id);
    const P=path=>F.doc(db,...path.split('/'));
    const maxS=docs=>{let m=0;for(const d of docs){const x=d.get('s');const t=x&&x.toMillis?x.toMillis():0;if(t>m)m=t}return m};
    if(window.__dermaFbEmu){try{F.connectFirestoreEmulator(db,'127.0.0.1',window.__dermaFbEmu.fs);U.connectAuthEmulator(auth,'http://127.0.0.1:'+window.__dermaFbEmu.auth,{disableWarnings:true})}catch(e){}}
    return {
      onUser:cb=>U.onAuthStateChanged(auth,u=>cb(u?{uid:u.uid,email:u.email}:null)),
      // access approval (2026-12-22, her ask): small documents outside users/<uid>
      me:async()=>{await auth.authStateReady();const u=auth.currentUser;return u?{uid:u.uid,email:u.email,verified:u.emailVerified}:null},
      refresh:async()=>{const u=auth.currentUser;if(!u)return null;await u.reload();await u.getIdToken(true);return {uid:u.uid,email:u.email,verified:u.emailVerified}},
      verify:async()=>{const u=auth.currentUser;if(u){U.useDeviceLanguage(auth);await U.sendEmailVerification(u)}},
      signInOnly:(e,pw)=>U.signInWithEmailAndPassword(auth,e,pw),
      get:async path=>{const d=await F.getDoc(P(path));return d.exists()?d.data():null},
      set:(path,data)=>F.setDoc(P(path),data,{merge:true}),
      del:path=>F.deleteDoc(P(path)),
      list:async path=>{const q=await F.getDocs(F.collection(db,...path.split('/')));return q.docs.map(d=>Object.assign({id:d.id},d.data()))},
      signIn:(e,p)=>U.signInWithEmailAndPassword(auth,e,p),
      signUp:async(e,pw)=>{const r=await U.createUserWithEmailAndPassword(auth,e,pw);try{U.useDeviceLanguage(auth);await U.sendEmailVerification(r.user)}catch(_){}return r},
      reset:e=>U.sendPasswordResetEmail(auth,e),
      signOut:()=>U.signOut(auth),
      async getAll(uid){const s=await F.getDocs(col(uid));const o=collect(s.docs.map(d=>d.data()));try{Object.defineProperty(o,'__max',{value:maxS(s.docs)})}catch(e){}return o},
      async put(uid,items){for(const B of plan(items)){const b=F.writeBatch(db);for(const[id,x] of B)b.set(ref(uid,id),Object.assign({},x,{s:F.serverTimestamp()}));await b.commit()}},
      // only the documents written since a given server time (s), with that time back so the next read can start there
      async since(uid,ms){const s=await F.getDocs(F.query(col(uid),F.where('s','>',F.Timestamp.fromMillis(ms))));return {keys:collect(s.docs.map(d=>d.data())),max:maxS(s.docs)}},
      listen(uid,cb,err,ms){const q=ms!=null?F.query(col(uid),F.where('s','>',F.Timestamp.fromMillis(ms))):col(uid);return F.onSnapshot(q,s=>{const mx=maxS(s.docs);if(mx)cb.max&&cb.max(mx);const ch=new Set();s.docChanges().forEach(c=>{if(c.type==='removed'||(c.doc.metadata&&c.doc.metadata.hasPendingWrites))return;const x=c.doc.data();if(!x||typeof x.k!=='string')return;
        ch.add(x.k.startsWith('~p:')?x.k.slice(3):x.k.startsWith('~big:')?x.k.slice(5):x.k)});if(ch.size)cb(collect(s.docs.map(d=>d.data()),ch))},err)}
    };
  })();
  be.catch(()=>{if(BE[p]===be)delete BE[p]});
  return be;
}

// ---------- merge ----------
const localKeys=()=>{const a=[];try{for(let i=0;i<ls.length;i++){const k=ls.key(i);if(isSync(k))a.push(k)}}catch(e){}return a};
function setLocal(k,v){applying=true;try{v==null?O.remove.call(ls,k):O.set.call(ls,k,v)}catch(e){}applying=false}
// apply what is newer on the other devices; returns the keys that changed here
function applyRemote(keys){
  meta=rd(META,{});seen=rd(SEEN,{});const changed=[];let again=false;
  for(const[k,r] of Object.entries(keys||{})){
    if(!isSync(k)||!r)continue;
    if(pushedT[k]!=null&&r.t===pushedT[k])continue;   // our own write coming back
    const cur=ls.getItem(k);const sn=seen[k]||0;if(r.t!=null)seen[k]=Math.max(sn,r.t);
    if(cur===r.v){meta[k]=Math.max(meta[k]||0,r.t||0);continue}
    // written by a device that had not yet received this device's last version of it (an open page on the computer
    // saving while the iPad's new mark was on its way; the two clocks differ): add both together, never replace
    if(cur!=null&&r.v!=null&&(isInk(k)||(r.b!=null&&sn>r.b))){
      const v=joinStr(k,cur,r.v,r.b!=null&&r.b>=sn);
      if(v!==cur){setLocal(k,v);changed.push(k);if(isOpenKey(k))fresh.add(k)}
      if(v!==r.v){meta[k]=Math.max(Date.now(),(r.t||0)+1);dirty.add(k);again=true}else meta[k]=Math.max(meta[k]||0,r.t||0);
      continue}
    if(dirty.has(k)&&cur!=null&&r.v!=null){
      // both devices changed it: keep both, whatever the clocks say (an opened page may have saved a moment before the news arrived)
      const v=joinStr(k,cur,r.v,r.b!=null&&r.b>=sn);
      if(v!==cur){setLocal(k,v);changed.push(k);if(isOpenKey(k))fresh.add(k)}meta[k]=Math.max(Date.now(),(r.t||0)+1);continue}
    if((r.t||0)>(meta[k]||0)){setLocal(k,r.v);changed.push(k);if(isOpenKey(k))fresh.add(k);meta[k]=r.t}
  }
  wr(META,meta);wr(SEEN,seen);
  if(again&&signed()){saveSt();clearTimeout(pushT);pushT=setTimeout(()=>push().catch(()=>{}),PUSHWAIT)}
  return changed;
}

// handwriting (derm-ink-<ch>): every line, note, page and picture has an id, and the pen records each removal in x
// ({id: time removed}, or -time when it was brought back by undo). Two copies are joined by id: what either side has
// stays, unless the newest record in x says it was removed. A copy from a device that never saw a new line (an old
// app version, a page left open, a stale save) can no longer take that line away.
const ARR=['s','n','pg','im','tg'],XDAYS=90*864e5;
function inkX(a,b){const x={},now=Date.now();for(const o of [a&&a.x,b&&b.x])if(o&&typeof o==='object')for(const id in o){const t=+o[id];if(!t||now-Math.abs(t)>XDAYS)continue;if(!(id in x)||Math.abs(t)>Math.abs(x[id]))x[id]=t}return x}
// Removals made before 21.12.2026 13:40 UTC were not recorded. An item from before then that only ONE copy has is
// kept only when that copy is the up-to-date one (curB: the incoming copy was written knowing this device's latest
// version); otherwise it is something she erased long ago, and a stale copy (a phone opened after days) must not bring it back.
const XSTART=Date.UTC(2026,11,21,13,40);
const idTime=id=>{const S=String(id);for(const o of [0,1]){const t=parseInt(S.slice(o,o+8),36);if(t>1.6e12&&t<Date.now()+864e5)return t}return 0};
function joinArr(A,B,x,newerB,curB){const m=new Map(),out=[],src=new Map();const isO=v=>v&&typeof v==='object'&&v.id!=null;
  for(const v of (Array.isArray(A)?A:[]))if(isO(v)){m.set(String(v.id),v);src.set(String(v.id),'a')}
  for(const v of (Array.isArray(B)?B:[])){if(!isO(v))continue;const id=String(v.id),o=m.get(id);
    if(!o){m.set(id,v);src.set(id,'b');continue}src.set(id,'ab');
    const w=Object.assign({},newerB?v:o),z=newerB?o:v;for(const k of ['s'])if(Array.isArray(w[k])||Array.isArray(z[k]))w[k]=joinArr(newerB?z[k]:w[k],newerB?w[k]:z[k],x,true,curB);m.set(id,w)}
  for(const [id,v] of m){if(x[id]>0)continue;const sd=src.get(id);
    if(sd!=='ab'&&(idTime(id)||0)<XSTART&&((sd==='a')===!!curB))continue;   // old item only in the out-of-date copy
    out.push(v)}
  return out}
function mergeInk(a,b,curB){   // a = this device's copy, b = the incoming one; curB = b knew a's latest version
  if(!a||typeof a!=='object'||Array.isArray(a))return b;if(!b||typeof b!=='object'||Array.isArray(b))return a;
  const newerB=(+b.u||0)>=(+a.u||0),o=Object.assign({},newerB?a:b,newerB?b:a),x=inkX(a,b);
  for(const k of ARR)if(Array.isArray(a[k])||Array.isArray(b[k]))o[k]=joinArr(a[k],b[k],x,newerB,curB);
  if(Object.keys(x).length)o.x=x;else delete o.x;return o}
const isInk=k=>/^derm-ink-/.test(k);
function joinStr(k,cur,rv,curB){try{return JSON.stringify(isInk(k)?mergeInk(JSON.parse(cur),JSON.parse(rv),curB):deep(JSON.parse(rv),JSON.parse(cur)))}catch(e){return cur}}
// first sign-in of this device: keep both sides (objects merged, arrays joined, the account wins on plain values)
function deep(a,b){
  if(Array.isArray(a)&&Array.isArray(b)){
    const idd=x=>x&&typeof x==='object'&&!Array.isArray(x)&&x.id!=null;
    if(a.concat(b).length&&a.concat(b).every(idd)){const m=new Map();for(const x of a)m.set(String(x.id),x);for(const x of b)m.set(String(x.id),x);return [...m.values()]}
    const seen=new Set(a.map(x=>JSON.stringify(x)));return a.concat(b.filter(x=>!seen.has(JSON.stringify(x))))}
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){const o=Object.assign({},a);for(const k of Object.keys(b))o[k]=(k in a)?deep(a[k],b[k]):b[k];return o}
  return b===undefined?a:b;
}
function mergeFirst(keys){
  const now=Date.now();meta=rd(META,{});seen=rd(SEEN,{});const changed=[];
  for(const[k,r] of Object.entries(keys||{})){
    if(!isSync(k)||!r||r.v==null)continue;const cur=ls.getItem(k);let v=r.v;
    if(cur!=null&&cur!==r.v){try{v=JSON.stringify(deep(JSON.parse(cur),JSON.parse(r.v)))}catch(e){v=(meta[k]||0)>(r.t||0)?cur:r.v}}
    if(v!==cur){setLocal(k,v);changed.push(k)}
    if(v!==r.v){meta[k]=now;dirty.add(k)}else meta[k]=r.t||now;
    seen[k]=r.t||0;
  }
  for(const k of localKeys())if(!(keys||{})[k]){meta[k]=meta[k]||now;dirty.add(k)}
  wr(META,meta);wr(SEEN,seen);return changed;
}

// ---------- sync operations ----------
async function push(){
  if(!user||!dirty.size)return;
  if(pushing)return pushing.then(()=>push());
  pushing=(async()=>{
    const B=await backend();meta=rd(META,{});const keys=[...dirty],items=[];
    seen=rd(SEEN,{});for(const k of keys){const v=ls.getItem(k);items.push([k,{t:meta[k]||Date.now(),v,b:seen[k]||0}])}
    let bad=null;
    try{await B.put(user.uid,items);for(const[k,r] of items){pushedT[k]=r.t;seen[k]=r.t;dirty.delete(k);failedK.delete(k)}}
    catch(e){if(e&&(e.code==='permission-denied'||e.code==='unauthenticated'||e.code==='resource-exhausted')){fail(e);bad=e}
      else for(const it of items){try{await B.put(user.uid,[it]);pushedT[it[0]]=it[1].t;seen[it[0]]=it[1].t;dirty.delete(it[0]);failedK.delete(it[0])}catch(e2){bad=e2;failedK.add(it[0])}}}
    wr(SEEN,seen);
    if(!bad)ok_();else if(!(bad.code==='permission-denied'||bad.code==='unauthenticated'||bad.code==='resource-exhausted'))fail(bad);
    saveSt();
  })().finally(()=>{pushing=null});
  return pushing;
}
// Reading costs (2026-12-23, her Firebase console: 60K reads a day against the free 50K): every page used to read ALL
// her documents twice (getAll + a listener on the whole collection). Each written document now carries the server's
// time (s); a device remembers the newest s it has seen (derma-sync-cur, per project and account) and reads only what
// was written after it. A full read still happens on the first sign-in, then at most every 12 hours, which also picks
// up anything written by an older app version (no s).
const CUR='derma-sync-cur',FULLEVERY=12*3600e3;
const curGet=u=>{const c=rd(CUR,{});return c[proj()+':'+u.uid]||null};
const curSet=(u,f)=>{const c=rd(CUR,{}),k=proj()+':'+u.uid;c[k]=Object.assign({},c[k]||{},f(c[k]||{}));wr(CUR,c);return c[k]};
async function initial(B,u){
  const C=curGet(u);
  if(B.since&&C&&C.s&&st.merged===u.uid&&Date.now()-(C.full||0)<FULLEVERY){
    const r=await B.since(u.uid,C.s-2000);const ch=applyRemote(r.keys);meta=rd(META,{});seen=rd(SEEN,{});
    // what changed here since it was last sent (seen = the newest version of the key this device has sent or received)
    for(const[k,t] of Object.entries(meta))if(isSync(k)&&(t||0)>(seen[k]||0))dirty.add(k);
    if(r.max)curSet(u,c=>({s:Math.max(c.s||0,r.max)}));
    saveSt();await push();ok_();return ch}
  const remote=await B.getAll(u.uid);let ch;
  if(B.since){const mx=remote.__max||(Date.now()-6*3600e3);curSet(u,c=>({s:Math.max(mx,(c.s||0)),full:Date.now()}))}   // nothing has a server time yet: six hours back by this clock
  if(st.merged!==u.uid){ch=mergeFirst(remote);st.merged=u.uid}
  else{ch=applyRemote(remote);meta=rd(META,{});
    for(const k of localKeys()){const r=remote[k];if(!r||(meta[k]||0)>(r.t||0))dirty.add(k)}
    for(const[k,t] of Object.entries(meta))if(isSync(k)&&ls.getItem(k)==null&&remote[k]&&remote[k].v!=null&&t>(remote[k].t||0))dirty.add(k)}
  saveSt();await push();ok_();return ch;
}
function chapterKey(){const c=window.DERMA_CH&&window.DERMA_CH.ch;return c||null}
function onRemote(ch){
  if(!ch.length)return;
  toast('✓ עודכן מהמכשיר השני');
  const c=chapterKey();if(!c||document.getElementById('gate'))return;
  // tell the page's own tools (the pen layer listens) right away
  for(const k of ch){try{dispatchEvent(new StorageEvent('storage',{key:k,newValue:ls.getItem(k),storageArea:ls}))}catch(e){}}
  if(!ch.some(k=>k===c||(k.endsWith('-'+c)&&k.indexOf('derm-ink-')!==0&&k.indexOf('derm-img-')!==0)))return;
  // other marks of the open chapter: reload it (same scroll place) once she is not touching the page
  pendingReload=true;idleReload();
}
// marks of the open chapter changed on another device: offer a refresh instead of reloading the page under her
// (an automatic reload of a big chapter, while reading or right when coming back to the app, looked like a freeze)
function idleReload(){
  if(!pendingReload||!document.body)return;let b=document.getElementById('ds-reload');
  if(!b){b=document.createElement('button');b.id='ds-reload';b.type='button';b.textContent='🔄 יש סימונים חדשים מהמכשיר השני. לגעת כדי לרענן';
    b.style.cssText='position:fixed;z-index:2147483000;top:max(10px,env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);font:600 14px system-ui,-apple-system,sans-serif;background:#c4497e;color:#fff;border:0;border-radius:999px;padding:8px 14px;box-shadow:0 3px 12px rgba(0,0,0,.25);direction:rtl';
    b.onclick=()=>{pendingReload=false;b.remove();reloadKeep()};document.body.appendChild(b)}
}
function reloadKeep(){try{sessionStorage.setItem('derma-sync-y',JSON.stringify({p:location.pathname,y:scrollY}))}catch(e){}location.reload()}
function start(){
  if(started)return started;
  started=(window.DermaStore?window.DermaStore.ready.catch(()=>{}):Promise.resolve()).then(()=>backend()).then(B=>new Promise(res=>{
    let first=true;
    B.onUser(async u=>{
      if(unsub){try{unsub()}catch(e){}unsub=null}
      if(!u){user=null;if(st.uid){st.uid=null;st.email=null;saveSt()}updateUI();if(first){first=false;res([])}return}
      user=u;st.uid=u.uid;st.email=u.email;saveSt();
      let ch=[];try{ch=await initial(B,u)}catch(e){fail(e)}
      const C=B.since?curGet(u):null,lcb=keys=>onRemote(applyRemote(keys));
      if(C){let svT=0;lcb.max=mx=>{clearTimeout(svT);svT=setTimeout(()=>curSet(u,c=>({s:Math.max(c.s||0,mx)})),1500)}}
      // listen from the server time last seen (a device whose clock is wrong still gets everything), 
      // when nothing written so far has a server time: six hours back
      unsub=B.listen(u.uid,lcb,e=>fail(e),C?((C.s||Date.now()-6*3600e3)-2000):undefined);
      updateUI();if(first){first=false;res(ch)}
      checkRevoked();
    });
  })).catch(e=>{started=null;if(signed())fail(e);return []});
  started._p=proj();
  return started;
}

// ---------- small UI: toast + settings panel ----------
function toast(msg,bad){
  if(!document.body)return;
  let t=document.getElementById('ds-toast');
  if(!t){t=document.createElement('div');t.id='ds-toast';t.setAttribute('role','status');document.body.appendChild(t)}
  t.textContent=msg;t.className=bad?'bad':'';t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>{t.hidden=true},bad?7000:3000);
}
function fail(e){
  st.err=(e&&(e.code==='permission-denied'||e.code==='unauthenticated'))?'auth':(e&&e.code==='resource-exhausted')?'quota':'net';st.errAt=Date.now();saveSt();
  if(document.body&&Date.now()-errShown>10*60e3){errShown=Date.now();
    toast(st.err==='auth'?'⚠️ צריך להיכנס שוב למשתמש כדי לסנכרן.':st.err==='quota'?'⚠️ הסנכרון עמוס כרגע. הכול נשמר במכשיר הזה ויעלה לחשבון כשיתפנה.':'⚠️ אין חיבור כרגע. הסימונים נשמרו במכשיר הזה ויעלו כשיחזור החיבור.',true)}
  updateUI();
}
function ok_(){st.err='';st.last=Date.now();saveSt();updateUI()}
const CSS='#ds-toast{position:fixed;z-index:2147483600;left:50%;transform:translateX(-50%);bottom:calc(max(22px,env(safe-area-inset-bottom,0px)) + 60px);max-width:min(92vw,28rem);background:#2a1f25;color:#fff;font:15px/1.45 system-ui,-apple-system,sans-serif;padding:10px 14px;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.3);direction:rtl;text-align:right}#ds-toast.bad{background:#8a1c1c}#ds-toast[hidden]{display:none}'+
'#ds-panel{position:fixed;inset:0;z-index:2147483500;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl}#ds-panel[hidden]{display:none}'+
'#ds-panel .ds-box{background:var(--surface,#fff);color:var(--fg,#2a1f25);border-radius:16px;max-width:30rem;width:100%;max-height:90vh;overflow:auto;padding:18px;font:16px/1.55 system-ui,-apple-system,sans-serif;text-align:right;box-shadow:0 10px 40px rgba(0,0,0,.35)}'+
'#ds-panel h3{margin:0 0 8px;font-size:1.15rem;text-decoration:underline;text-underline-offset:.3em}'+
'#ds-panel label{display:block;margin:10px 0 4px;font-weight:600}#ds-panel input{font:16px system-ui,-apple-system,sans-serif;width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--line,#ddd);border-radius:10px;background:var(--bg,#fff);color:inherit;direction:ltr;text-align:left}'+
'#ds-panel .ds-b{font:inherit;font-weight:600;border:1px solid var(--line,#ddd);background:var(--bg,#fafafa);color:inherit;border-radius:10px;padding:8px 14px;min-height:44px;cursor:pointer;margin:8px 0 4px 6px}'+
'#ds-panel .ds-b.pri{background:#c4497e;border-color:#c4497e;color:#fff}#ds-panel .ds-b:disabled{opacity:.6}#ds-panel .ds-m{color:var(--muted,#7a6670);font-size:.9rem}#ds-panel .ds-e{color:#b3261e;font-size:.92rem;min-height:1.2em;margin-top:6px}'+
'#ds-panel .ds-l{background:none;border:0;color:#c4497e;text-decoration:underline;font:inherit;font-size:.92rem;cursor:pointer;padding:4px 0}'+
'@media print{#ds-toast,#ds-panel{display:none!important}}';
function css(){if(!document.getElementById('ds-css')&&document.head){const s=document.createElement('style');s.id='ds-css';s.textContent=CSS;document.head.appendChild(s)}}
const hm=t=>{const d=new Date(t);return d.toLocaleDateString('he-IL',{day:'numeric',month:'numeric'})+' '+d.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'})};
function statusText(){
  if(!signed())return 'לא מחובר. נכנסים פעם אחת עם מייל וסיסמה, ומאז הסימונים מסתנכרנים לבד בין המכשירים שלך.';
  if(st.err==='auth')return '⚠️ צריך להיכנס שוב למשתמש.';
  if(st.err==='quota')return '⚠️ הסנכרון עמוס כרגע'+(st.last?'. סונכרן לאחרונה '+hm(st.last):'')+'. הכול שמור במכשיר הזה ויעלה לבד.';
  if(st.err)return '⚠️ אין חיבור כרגע'+(st.last?'. סונכרן לאחרונה '+hm(st.last):'')+'. ינסה שוב לבד.';
  return '✓ מחובר'+(st.email?' כ-'+st.email:'')+(st.last?' · מסונכרן '+hm(st.last):'')+(dirty.size?' · עוד '+dirty.size+' שינויים ממתינים לשליחה':'')+(failedK.size?' · ⚠️ לא נשלח: '+[...failedK].join(', '):'');
}
function updateUI(){document.querySelectorAll('[data-ds-status]').forEach(e=>{e.textContent=statusText()})}
const ERR={'auth/invalid-credential':'המייל או הסיסמה לא נכונים.','auth/wrong-password':'המייל או הסיסמה לא נכונים.','auth/user-not-found':'אין משתמש עם המייל הזה. אפשר ללחוץ "יצירת משתמש".',
  'auth/invalid-login-credentials':'המייל או הסיסמה לא נכונים.','auth/email-already-in-use':'כבר יש משתמש עם המייל הזה. ללחוץ "כניסה".','auth/weak-password':'הסיסמה צריכה להיות באורך 6 תווים לפחות.',
  'auth/invalid-email':'המייל לא נראה תקין.','auth/missing-password':'צריך להקליד סיסמה.','auth/too-many-requests':'יותר מדי ניסיונות. לחכות כמה דקות ולנסות שוב.',
  'auth/network-request-failed':'אין חיבור לאינטרנט כרגע.','auth/unauthorized-domain':'האתר עוד לא אושר בהגדרות Firebase (Authorized domains).','nocfg':'הסנכרון עוד לא הוגדר באתר.'};
const errText=e=>ERR[e&&e.code]||('לא הצלחתי להתחבר. '+((e&&e.code)||'נסי שוב.'));
// a personal account is required once the separate users' project is configured (her choice, 2026-12-22)
const SKIP='derma-acc-skip';
const mustSign=()=>hasUsers()&&!signed()&&!document.getElementById('gate')&&!(()=>{try{return sessionStorage.getItem(SKIP)}catch(e){return null}})();
const BADPW=new Set(['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/invalid-login-credentials','auth/invalid-email']);
function panel(force){
  css();let p=document.getElementById('ds-panel');
  if(!p){p=document.createElement('div');p.id='ds-panel';p.hidden=true;p.addEventListener('click',e=>{if(e.target===p&&!p.dataset.force)p.hidden=true});document.body.appendChild(p)}
  force=!!force&&!signed();if(force)p.dataset.force='1';else delete p.dataset.force;
  if(!signed()){
    p.innerHTML='<div class="ds-box" role="dialog" aria-modal="true" aria-label="'+(force?'משתמש אישי':'סנכרון בין המכשירים שלי')+'">'+
    (force?'<h3>👋 משתמש אישי באתר</h3><p class="ds-m">כדי להשתמש באתר צריך משתמש אישי עם המייל שלך. הסימונים, הכתיבה בעט, הפתקים וההתקדמות נשמרים בחשבון שלך בלבד, ואף אחד אחר לא רואה אותם. כך הם גם מסתנכרנים בין כל המכשירים שלך.</p>'
      :'<h3>🔄 סנכרון בין המכשירים שלי</h3><p class="ds-m">נכנסים פעם אחת בכל מכשיר (אייפד, פלאפון, מחשב) עם אותו מייל וסיסמה, ומאז מרקר, כתיבה בעט, פתקיות, דגלונים, מקום קריאה וחזרות מתעדכנים לבד בכל המכשירים. כל משתמש רואה רק את הסימונים שלו.</p>')+
    '<form id="ds-f" autocomplete="on">'+(force&&hasUsers()?'<label for="ds-nm">שם מלא (בהרשמה, כדי שידעו מי ביקשה גישה)</label><input id="ds-nm" type="text" autocomplete="name" style="direction:rtl;text-align:right">':'')+'<label for="ds-em">מייל</label><input id="ds-em" type="email" autocomplete="username" autocapitalize="off" spellcheck="false" inputmode="email">'+
    '<label for="ds-pw">סיסמה</label><input id="ds-pw" type="password" autocomplete="current-password">'+
    '<div class="ds-e" id="ds-err"></div>'+
    '<button type="submit" class="ds-b pri" id="ds-in">כניסה</button><button type="button" class="ds-b" id="ds-up">יצירת משתמש</button>'+(force?'':'<button type="button" class="ds-b" id="ds-x">סגירה</button>')+'</form>'+
    '<button type="button" class="ds-l" id="ds-rs">שכחתי סיסמה</button>'+(force?' <button type="button" class="ds-l" id="ds-skip"'+(navigator.onLine===false?'':' hidden')+'>אין חיבור כרגע? להמשיך בינתיים בלי משתמש</button>':'')+
    '<p class="ds-m">בפעם הראשונה: למלא מייל וסיסמה חדשה (6 תווים לפחות) וללחוץ "יצירת משתמש". יישלח אלייך מייל לאימות הכתובת. בשאר המכשירים: אותו מייל וסיסמה, ו"כניסה". הסימונים שכבר יש במכשיר נשמרים ומתאחדים עם החשבון.</p></div>';
    const $=s=>p.querySelector(s),er=$('#ds-err');
    const go=async(fn,msg)=>{const em=$('#ds-em').value.trim(),pw=$('#ds-pw').value;p.querySelectorAll('.ds-b').forEach(b=>b.disabled=true);er.textContent='מתחבר…';
      try{const pj=await fn(em,pw);st.proj=pj;saveSt();if(started&&started._p!==pj)started=null;await start();
        if(!user)await new Promise(r=>{const t0=Date.now(),w=()=>user||Date.now()-t0>8000?r():setTimeout(w,150);w()});
        p.hidden=true;toast(msg);setTimeout(()=>location.reload(),900)}
      catch(e){er.textContent=errText(e);p.querySelectorAll('.ds-b').forEach(b=>b.disabled=false);const sk=$('#ds-skip');if(sk&&e&&e.code==='auth/network-request-failed')sk.hidden=false}};
    // sign in: her (first) project, then the users' project; a new account always goes to the users' project when it exists
    $('#ds-f').onsubmit=e=>{e.preventDefault();go(async(em,pw)=>{
      try{await (await backend('m')).signIn(em,pw);return 'm'}
      catch(e1){if(!hasUsers()||!BADPW.has(e1&&e1.code))throw e1;await (await backend('u')).signIn(em,pw);return 'u'}},'✓ נכנסת. הסימונים מסונכרנים.')};
    $('#ds-up').onclick=()=>go(async(em,pw)=>{const pj=hasUsers()?'u':'m';const nm=$('#ds-nm');if(nm){try{O.set.call(ls,'derma-acc-name',nm.value.trim())}catch(e){}}await (await backend(pj)).signUp(em,pw);return pj},'✓ המשתמש נוצר. נשלח אלייך מייל לאימות הכתובת.');
    if($('#ds-x'))$('#ds-x').onclick=()=>{p.hidden=true};
    if($('#ds-skip'))$('#ds-skip').onclick=()=>{try{sessionStorage.setItem(SKIP,'1')}catch(e){}p.hidden=true;delete p.dataset.force;toast('אפשר להמשיך. הסימונים נשמרים במכשיר הזה, ובפעם הבאה שיהיה חיבור נבקש להיכנס.')};
    $('#ds-rs').onclick=async()=>{const em=$('#ds-em').value.trim();if(!em){er.textContent='להקליד קודם את המייל, ואז ללחוץ "שכחתי סיסמה".';return}
      // the reset goes to every project (the address exists in only one of them; the other quietly sends nothing)
      try{await (await backend('m')).reset(em);if(hasUsers())try{await (await backend('u')).reset(em)}catch(_){}er.textContent='נשלח מייל לאיפוס הסיסמה. לבדוק גם בספאם.'}catch(e){er.textContent=errText(e)}};
  }else{
    p.innerHTML='<div class="ds-box" role="dialog" aria-label="סנכרון בין המכשירים שלי"><h3>🔄 סנכרון בין המכשירים שלי</h3><p data-ds-status></p>'+
    '<button type="button" class="ds-b pri" id="ds-now">לסנכרן עכשיו</button><button type="button" class="ds-b" id="ds-off">יציאה מהמשתמש</button>'+(hasUsers()&&proj()==='m'?'<button type="button" class="ds-b" id="ds-adm">👥 ניהול משתמשים</button>':'')+'<button type="button" class="ds-b" id="ds-x">סגירה</button>'+
    '<p class="ds-m">במכשיר נוסף: נכנסים לאתר, לוחצים כאן "🔄 סנכרון", ומתחברים עם אותו מייל וסיסמה.</p></div>';
    updateUI();
    p.querySelector('#ds-x').onclick=()=>{p.hidden=true};
    if(p.querySelector('#ds-adm'))p.querySelector('#ds-adm').onclick=()=>admin();
    p.querySelector('#ds-now').onclick=async()=>{const b=p.querySelector('#ds-now');b.disabled=true;
      try{await start();const B=await backend();if(!user)throw Object.assign(new Error('auth'),{code:'unauthenticated'});const ch=await initial(B,user);toast(dirty.size?'⚠️ עוד '+dirty.size+' שינויים לא נשלחו'+(st.err?' (אין חיבור)':'')+'. ינסה שוב לבד.':ch.length?'✓ עודכן מהמכשיר השני':'✓ הכול מסונכרן',!!dirty.size);if(ch.length)setTimeout(reloadKeep,900)}catch(e){fail(e)}b.disabled=false;updateUI()};
    p.querySelector('#ds-off').onclick=async()=>{if(!confirm('לצאת מהמשתמש במכשיר הזה? הסימונים יישארו במכשיר, אבל לא יתעדכנו יותר משאר המכשירים עד הכניסה הבאה.'))return;
      await signOutHere();p.hidden=true;updateUI();toast('יצאת מהמשתמש במכשיר הזה');if(mustSign())setTimeout(()=>panel(true),1200)};
  }
  p.hidden=false;return p;
}


// ---------- access approval (2026-12-23, her ask: "אאשר כל משתמש שנרשם") ----------
// When the users' project exists, the pages are encrypted with a key that nobody can work out from a shared password:
// it is kept in config/site, which the database rules let only approved users (and the owner) read. A new user signs
// up, a request goes to requests/<uid>, and the owner approves it from "👥 ניהול משתמשים" (approved/<uid>).
// Revoking removes approved/<uid>: the device then forgets the key the next time it opens a page online.
const esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const siteKey=()=>{let v=null;try{v=ls.getItem('derma-key')}catch(e){}if(v)return v;const m=document.cookie.match(/(?:^|; )derma_key=([^;]+)/);return m?decodeURIComponent(m[1]):null};
function dropSiteKey(){try{ls.removeItem('derma-key')}catch(e){}try{document.cookie='derma_key=;path='+location.pathname.replace(/[^/]*$/,'')+';max-age=0'}catch(e){}}
const access={
  // the site key for the account signed in here: {k} or {why:'none'|'pending'|'rejected'|'revoked'|'owner'|'offline'|'out'}
  async key(){
    if(!signed())return {why:'out'};let B;try{B=await backend()}catch(e){return {why:'offline'}}
    try{const d=await B.get('config/site');if(d&&d.k)return {k:d.k}}catch(e){if(!(e&&e.code==='permission-denied'))return {why:'offline'}}
    if(proj()!=='u')return {why:'owner'};
    try{const r=await B.get('requests/'+st.uid);return {why:r?(r.status||'pending'):'none'}}catch(e){return {why:'offline'}}},
  async request(name){const B=await backend('u');await B.set('requests/'+st.uid,{email:st.email||'',name:String(name||'').slice(0,80),t:Date.now(),status:'pending'});notifyOwner()},
  // false only when the database answers that this account is no longer approved
  async still(){if(!signed()||proj()!=='u')return true;try{const B=await backend();return !!(await B.get('approved/'+st.uid))}catch(e){return true}}
};
// a short e-mail to the owner that a request is waiting (her ask 2026-12-23). It names nobody: the applicant's name
// and e-mail stay in the database, and the owner sees them in her management screen. DERMA_NOTIFY is the
// FormSubmit alias of the bug-report page (not her address), written into this file by build.py.
function notifyOwner(){const to=window.DERMA_NOTIFY;if(!to)return;
  try{fetch('https://formsubmit.co/ajax/'+to,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},
    body:JSON.stringify({_subject:'Derma: בקשת גישה חדשה ממתינה לאישור',_template:'box',_captcha:'false',
      'הודעה':'מישהי נרשמה לאתר ומחכה לאישור שלך. לאישור: לפתוח את האתר, "🔄 סנכרון" ואז "👥 ניהול משתמשים".',
      'קישור':'https://tomershary-commits.github.io/derma/'})}).catch(()=>{})}catch(e){}}
async function checkRevoked(){
  if(!hasUsers()||!signed()||proj()!=='u'||document.getElementById('gate')||navigator.onLine===false)return;
  if(!(await access.still())){dropSiteKey();toast('⚠️ הגישה לאתר בוטלה. אפשר לפנות למנהלת האתר.',true);setTimeout(()=>location.reload(),2500)}
}

// ---------- owner's screen: approve, reject, revoke ----------
// She manages from her own account in the users' project (same e-mail, created once from this screen); the
// database rules name her e-mail as the only one allowed to approve.
async function admin(){
  css();let p=document.getElementById('ds-panel');
  if(!p){p=document.createElement('div');p.id='ds-panel';document.body.appendChild(p);p.addEventListener('click',e=>{if(e.target===p&&!p.dataset.force)p.hidden=true})}
  delete p.dataset.force;p.hidden=false;
  const box=h=>{p.innerHTML='<div class="ds-box" role="dialog" aria-modal="true" aria-label="ניהול משתמשים"><h3>👥 ניהול משתמשים</h3>'+h+'<div class="ds-e" id="ad-err"></div><button type="button" class="ds-b" id="ad-x">סגירה</button></div>';
    p.querySelector('#ad-x').onclick=()=>{p.hidden=true}};
  const err=t=>{const e=p.querySelector('#ad-err');if(e)e.textContent=t};
  let B;try{B=await backend('u')}catch(e){box('<p>'+esc(errText(e))+'</p>');return}
  let me=await B.me().catch(()=>null);
  if(!me){
    box('<p class="ds-m">פעם אחת בכל מכשיר: כניסה לחשבון המנהלת בפרויקט המשתמשים, עם המייל שכתוב בכללי Firebase. בפעם הראשונה ליצור אותו כאן (יישלח מייל אימות).</p>'+
      '<label for="ad-em">מייל</label><input id="ad-em" type="email" autocomplete="username" value="'+esc(st.email||'')+'"><label for="ad-pw">סיסמה</label><input id="ad-pw" type="password" autocomplete="current-password">'+
      '<button type="button" class="ds-b pri" id="ad-in">כניסה</button><button type="button" class="ds-b" id="ad-up">יצירת חשבון מנהלת</button>');
    const go=async up=>{err('מתחבר…');try{const em=p.querySelector('#ad-em').value.trim(),pw=p.querySelector('#ad-pw').value;if(up)await B.signUp(em,pw);else await B.signInOnly(em,pw);admin()}catch(e){err(errText(e))}};
    p.querySelector('#ad-in').onclick=()=>go(false);p.querySelector('#ad-up').onclick=()=>go(true);return}
  if(!me.verified){
    box('<p>נשלח מייל אימות אל <bdi>'+esc(me.email)+'</bdi>. ללחוץ על הקישור במייל (לבדוק גם בספאם), ואז "בדקתי".</p><button type="button" class="ds-b pri" id="ad-ok">בדקתי</button><button type="button" class="ds-b" id="ad-re">לשלוח שוב</button>');
    p.querySelector('#ad-ok').onclick=async()=>{try{await B.refresh()}catch(e){}admin()};
    p.querySelector('#ad-re').onclick=async()=>{try{await B.verify();err('נשלח שוב.')}catch(e){err(errText(e))}};return}
  box('<p class="ds-m">טוען…</p>');
  let reqs,apr,cfg;
  try{[reqs,apr,cfg]=await Promise.all([B.list('requests'),B.list('approved'),B.get('config/site')])}
  catch(e){box('<p>⚠️ אין הרשאת ניהול לחשבון <bdi>'+esc(me.email)+'</bdi>. לבדוק שבכללי Firestore של פרויקט המשתמשים כתוב בדיוק המייל הזה.</p>');return}
  const loc=siteKey(),dt=t=>t?new Date(t).toLocaleDateString('he-IL'):'';
  const isA=new Set(apr.map(a=>a.id)),pend=reqs.filter(r=>!isA.has(r.id)&&(r.status||'pending')==='pending'),other=reqs.filter(r=>!isA.has(r.id)&&r.status&&r.status!=='pending'&&r.status!=='approved');
  const row=(r,btns)=>'<div class="ad-r" style="border-top:1px solid var(--line,#ddd);padding:8px 0"><b>'+esc(r.name||'(בלי שם)')+'</b> <span class="ds-m"><bdi>'+esc(r.email||'')+'</bdi> · '+dt(r.t)+'</span><br>'+btns.map(([a,l,c])=>'<button type="button" class="ds-b'+(c?' pri':'')+'" data-a="'+a+'" data-u="'+esc(r.id)+'">'+l+'</button>').join('')+'</div>';
  let h='';
  if(!loc)h+='<p>⚠️ אין במכשיר הזה מפתח אתר. להיכנס קודם לאתר עם סיסמת הבעלים.</p>';
  else if(!cfg||cfg.k!==loc)h+='<p>🔑 כדי שמי שתאשרי תוכל לפתוח את האתר, צריך לפרסם את מפתח האתר פעם אחת.</p><button type="button" class="ds-b pri" id="ad-key">פרסום מפתח האתר</button>';
  h+='<h3 style="margin-top:14px">ממתינות לאישור ('+pend.length+')</h3>'+(pend.length?pend.map(r=>row(r,[['ok','✓ אישור',1],['no','✕ דחייה']])).join(''):'<p class="ds-m">אין בקשות חדשות.</p>');
  h+='<h3 style="margin-top:14px">מאושרות ('+apr.length+')</h3>'+(apr.length?apr.map(r=>row(r,[['rv','ביטול גישה']])).join(''):'<p class="ds-m">עוד אין.</p>');
  if(other.length)h+='<details style="margin-top:10px"><summary>נדחו או בוטלו ('+other.length+')</summary>'+other.map(r=>row(r,[['ok','✓ אישור']])).join('')+'</details>';
  box(h);
  const all=Object.fromEntries(reqs.concat(apr).map(r=>[r.id,r]));
  if(p.querySelector('#ad-key'))p.querySelector('#ad-key').onclick=async()=>{err('מפרסם…');try{await B.set('config/site',{k:loc,t:Date.now()});
    try{if(proj()==='m'&&signed())await (await backend('m')).set('config/site',{k:loc,t:Date.now()})}catch(e){}admin()}catch(e){err('לא הצלחתי לפרסם: '+((e&&e.code)||''))}};
  p.querySelectorAll('button[data-a]').forEach(b=>b.onclick=async()=>{const u=b.dataset.u,r=all[u]||{};b.disabled=true;
    try{if(b.dataset.a==='ok'){await B.set('approved/'+u,{email:r.email||'',name:r.name||'',t:Date.now()});await B.set('requests/'+u,{status:'approved'})}
      else if(b.dataset.a==='no')await B.set('requests/'+u,{status:'rejected'});
      else{await B.del('approved/'+u);await B.set('requests/'+u,{email:r.email||'',name:r.name||'',t:r.t||Date.now(),status:'revoked'})}
      admin()}catch(e){err('הפעולה לא הצליחה: '+((e&&e.code)||''));b.disabled=false}});
}

async function signOutHere(){try{await push()}catch(e){}try{const B=await backend();await B.signOut()}catch(e){}
  user=null;st={};dirty.clear();saveSt();seen={};wr(SEEN,seen)}
// ---------- page wiring (runs on the login shell and again on every decrypted page) ----------
function attach(){
  if(!document.body){document.addEventListener('DOMContentLoaded',attach,{once:true});return}
  css();updateUI();
  if(mustSign())setTimeout(()=>{if(mustSign())panel(true)},300);
  if(hasUsers()&&signed()&&!document.getElementById('gate'))setTimeout(()=>{Promise.resolve(started||start()).then(checkRevoked).catch(()=>{})},1500);
  // the chapter shell rewrites the page (document.open), which drops every listener: add them again on each attach
  // (the same function is added only once)
  document.addEventListener('visibilitychange',onVis);addEventListener('pagehide',flushNow);addEventListener('derma-flush',flushNow);addEventListener('online',flushNow);
  // back after an update from another device: return to the same place on the page
  try{const y=JSON.parse(sessionStorage.getItem('derma-sync-y')||'null');if(y&&y.p===location.pathname&&!document.getElementById('gate')){sessionStorage.removeItem('derma-sync-y');
    const go=()=>setTimeout(()=>scrollTo(0,y.y),400);document.readyState==='complete'?go():addEventListener('load',go,{once:true})}}catch(e){}
}
// send now: the page is hidden or left, back online, or the pen page asks (a sticky note was closed, the pen was put away)
function flushNow(){if(user&&dirty.size){clearTimeout(pushT);push().catch(()=>{})}}
function onVis(){if(document.hidden)flushNow();else if(pendingReload&&!document.getElementById('gate'))idleReload()}
addEventListener('pagehide',flushNow);addEventListener('derma-flush',flushNow);addEventListener('online',flushNow);
window.DermaSync={_t:{collect,plan,deep,mergeInk},
  linked:signed,panel,status:statusText,push,_attach:attach,
  email:()=>signed()&&st.email||'',access,admin,signOut:signOutHere,project:()=>signed()?proj():'',required:hasUsers,
  // the login shell waits for this (at most a few seconds) so the page opens with the newest marks
  ready(ms){if(!signed())return Promise.resolve();return Promise.race([start(),new Promise(r=>setTimeout(r,ms||2500))])}
};
if(signed())start();
attach();
})();
