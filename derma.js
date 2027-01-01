// Derma: unlock and show an encrypted page. The password never leaves the device;
// only the derived AES key is remembered (localStorage 'derma-key').
(function(){
  // 2026-12-29 (her ask: protect the app, no one-to-one copy): the pages open only on the real address, and not
  // inside a frame of another site. A copy of the files put up elsewhere shows a short note with the real link.
  const HOSTS=['tomershary-commits.github.io','localhost','127.0.0.1','[::1]'];
  let framed=false;try{framed=window.top!==window.self&&window.top.location.hostname!==location.hostname}catch(_){framed=true}
  if(HOSTS.indexOf(location.hostname)<0||framed){
    const note=()=>{document.body.innerHTML='<div class="box" style="display:flex;flex-direction:column;align-items:center;gap:12px;padding:40px 20px;text-align:center"><div class="lg">Derma</div><p>זה לא האתר המקורי. Derma נפתח רק בכתובת שלו.</p><a href="https://tomershary-commits.github.io/derma/" target="_top" rel="noopener">לאתר המקורי</a></div>'};
    if(document.body)note();else document.addEventListener('DOMContentLoaded',note,{once:true});
    return;
  }
  const D=window.DERMA, KEY='derma-key';
  // 2026-12-31 black box (her "the app freezes, everything stops, even scrolling"): a short record of what the page was
  // doing, kept only on this device (localStorage 'derma-diag', last 80 lines). It is added to a 🐞 bug report; nothing is
  // sent by itself. A stall (the page not answering for 3+ s while on screen) and a visit that ended while frozen are noted.
  const DG=window.DermaDiag=(()=>{const K='derma-diag',HB='derma-diag-hb';let ph='open',tr=['open'],hid=false,last=Date.now(),lastVis=true,rn=0,rw=Date.now();
    const rd=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(_){return null}};
    const log=m=>{try{const L=rd(K)||[];L.push(new Date().toISOString().slice(5,19)+' '+(D&&D.page||'')+' '+m);localStorage.setItem(K,JSON.stringify(L.slice(-80)))}catch(_){}};
    const beat=x=>{try{localStorage.setItem(HB,JSON.stringify({t:Date.now(),p:D&&D.page,ph,h:x?1:0}))}catch(_){}};
    {const o=rd(HB);if(o&&!o.h&&Date.now()-o.t<12*3600e3)log('previous visit ended while on screen (frozen or closed): '+o.p+' during '+o.ph+', '+Math.round((Date.now()-o.t)/1000)+' s ago')}
    const vis=()=>{const h=document.visibilityState==='hidden';if(h){hid=true;beat(1)}else beat(0)};
    const wire=()=>{document.addEventListener('visibilitychange',vis);addEventListener('pagehide',()=>beat(1))};wire();
    setInterval(()=>{const now=Date.now(),v=document.visibilityState!=='hidden';
      if(v&&lastVis&&!hid&&now-last>3000)log('stall '+Math.round((now-last)/100)/10+' s during '+tr.join(', then '));
      if(v)hid=false;lastVis=v;last=now;tr=[ph];if(v)beat(0)},1000);
    return {log,wire,phase(x){ph=x;if(tr[tr.length-1]!==x)tr.push(x);if(tr.length>8)tr.splice(1,tr.length-8);beat(0)},
      render(ms,info){rn++;if(ms>300)log('ink render '+ms+' ms '+(info||''));if(Date.now()-rw>60e3){if(rn>30)log('ink redrawn '+rn+' times in a minute');rn=0;rw=Date.now()}},
      get(){try{return localStorage.getItem(K)||''}catch(_){return ''}}}})();
  const $=id=>document.getElementById(id);
  // the key is kept in localStorage AND in a cookie: when the site's storage is full (lots of handwriting),
  // localStorage refuses new items and the password would otherwise be asked again on every page
  const CK='derma_key',P=location.pathname.replace(/[^/]*$/,'');
  const getKey=()=>{let v=null;try{v=localStorage.getItem(KEY)}catch(_){}if(v)return v;const m=document.cookie.match(/(?:^|; )derma_key=([^;]+)/);return m?decodeURIComponent(m[1]):null};
  const setKey=v=>{try{localStorage.setItem(KEY,v)}catch(_){}try{document.cookie=CK+'='+encodeURIComponent(v)+';path='+P+';max-age=31536000;samesite=strict;secure'}catch(_){}};
  const dropKey=()=>{try{localStorage.removeItem(KEY)}catch(_){}try{document.cookie=CK+'=;path='+P+';max-age=0'}catch(_){}};
  const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const toB64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));

  if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update();autoUpdate(r)}).catch(()=>{})}

  // A new version of the site (2026-12-25: her phone kept showing chapters up to 102 for hours). The offline copy is
  // replaced only when the service worker checks for a new one, and that used to happen only when a page was loaded.
  // The installed app on iPhone/iPad/Mac is usually resumed, not reloaded, so it could stay on the old copy for hours.
  // Now: check again every time the app comes back to the screen (and every 30 min while open). When the new copy has
  // taken over: the library and tool pages reload by themselves (not while she is typing); a chapter page only shows a
  // small "new version" bar, so nothing reloads under her pen. Timers and the service-worker event are used because the
  // page's own window/document listeners are cleared when the decrypted page is written in.
  function autoUpdate(reg){
    const sw=navigator.serviceWorker,had=!!sw.controller,chapter=/^(\d|path\d)/.test(String(D.page||''));
    let last=Date.now(),wasHidden=false,ready=false,asked=false;
    setInterval(()=>{const vis=document.visibilityState==='visible';
      if(!vis){wasHidden=true;return}
      if(wasHidden||Date.now()-last>30*60e3){wasHidden=false;last=Date.now();reg.update().catch(()=>{})}
      if(ready)apply()},4000);
    sw.addEventListener('controllerchange',()=>{if(!had)return;ready=true;apply()});
    function busy(){const a=document.activeElement;return !!(a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.isContentEditable))||!!document.querySelector('.ob-wrap,#ds-panel:not([hidden])')}
    function apply(){if(document.visibilityState!=='visible')return;
      if(!chapter&&!busy()){ready=false;location.reload();return}
      if(asked||document.getElementById('derma-upd'))return;asked=true;
      const b=document.createElement('div');b.id='derma-upd';b.setAttribute('role','status');b.dir='rtl';
      b.style.cssText='position:fixed;z-index:2147483500;top:max(10px,env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;background:#7d2350;color:#fff;font:600 15px/1.3 system-ui,-apple-system,sans-serif;padding:8px 10px 8px 14px;border-radius:999px;box-shadow:0 4px 16px rgba(0,0,0,.3);max-width:calc(100vw - 24px)';
      b.innerHTML='<span>יש גרסה חדשה של האתר</span><button type="button" style="font:inherit;border:0;border-radius:999px;background:#fff;color:#7d2350;padding:6px 12px;min-height:36px;cursor:pointer">לרענן</button><button type="button" aria-label="סגירה" style="font:inherit;border:0;background:none;color:#fff;min-width:32px;min-height:36px;cursor:pointer">✕</button>';
      const bt=b.querySelectorAll('button');bt[0].onclick=()=>location.reload();bt[1].onclick=()=>b.remove();
      document.body.appendChild(b)}
  }

  async function derive(pw){
    const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:b64(D.salt),iterations:D.iter},base,256);
    return toB64(bits);
  }
  async function decrypt(rawB64,buf){
    const key=await crypto.subtle.importKey('raw',b64(rawB64),'AES-GCM',false,['decrypt']);
    const data=new Uint8Array(buf);
    let plain;
    try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.slice(12))}catch(e){throw new Error('pw')}
    if(typeof DecompressionStream!=='undefined'){
      try{const stream=new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));return await new Response(stream).text()}catch(e){}
    }
    // older browsers (iOS before 16.4, some in-app browsers): unzip with fflate, loaded only when needed
    if(!window.fflate)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='fflate.js';s.onload=ok;s.onerror=()=>no(new Error('fetch'));document.head.appendChild(s)});
    return new TextDecoder().decode(window.fflate.gunzipSync(new Uint8Array(plain)));
  }
  let payload=null;
  async function getPayload(){
    if(payload)return payload;
    const r=await fetch('data/'+D.page+'.bin',{cache:'no-cache'});
    if(!r.ok)throw new Error('fetch');
    // show how much of the chapter has arrived (the bar at the top of the loading screen)
    const n=+r.headers.get('content-length')||0,fill=$('lfill');
    if(n&&r.body&&r.body.getReader&&fill){const rd=r.body.getReader(),parts=[];let got=0;
      for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;fill.style.width=Math.max(8,Math.min(92,got/n*92))+'%'}
      const out=new Uint8Array(got);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return payload=out.buffer}
    return payload=await r.arrayBuffer();
  }
  // Small fixes applied to a page after it is decrypted, so every chapter gets them without rebuilding its encrypted file.
  // Each pair is [old text, new text]; a page that already has the new code (or never had the old) is left as it is.
  // 2026-12-27: "↩️ אחורה" in the chapter flashcards and in the "פרק ב-30 דקות" cards (undoes the last grade).
  // 2026-12-28: writing on an opened picture with the Apple Pencil: no iPad share/save menu or drag on long press, a resting palm no longer moves or swipes the picture (arrows shown instead on a pencil device).
  // 2026-12-28: erasing part of a marker with the pencil (or "remove marker from the text") takes out exactly what the eraser passed over; a lone letter no longer stays stuck, and a word after "ו-" is no longer marked again
  // 2026-12-29: a sticky note no longer jumps sideways when the tool or colour changes while the page is zoomed (its place is saved once, a redraw keeps it).
  // 2026-12-29: the pen no longer joins letters when the lift of the pencil is missed (hover between letters ended the line)
  // 2026-12-31: black box timings in the ink drawing and sync (see DermaDiag above), and the record goes with a 🐞 bug report
  // 2027-01-01: the black box is shown on the bug-report page with a copy button (her report could not be sent: Load failed)
  const FIX=[["function startRound(){order=CARDS.map((_,i)=>i).sort((a,b)=>pri(a)-pri(b)||Math.random()-.5);pos=0;right=0;wrong=0;show()}", "let fcH=[],fcF=false;\nfunction fcBack(){const b=el('button','tbtn','↩️ אחורה');b.type='button';b.title='חזרה לכרטיסייה הקודמת. הסימון שנתת לה (ידעתי / לא ידעתי) מתבטל ואפשר לענות מחדש';b.onclick=fcGo;return b}\nfunction fcGo(){const h=fcH.pop();if(!h)return;if(fcF){sessions=sessions.slice(0,-1);fcF=false}const s={...stats};if(h.prev)s[h.i]=h.prev;else delete s[h.i];stats=s;right=h.right;wrong=h.wrong;pos=h.pos;show();saveQ()}\nfunction startRound(){order=CARDS.map((_,i)=>i).sort((a,b)=>pri(a)-pri(b)||Math.random()-.5);pos=0;right=0;wrong=0;fcH=[];fcF=false;show()}"], ["b.onclick=startRound;t.appendChild(b);box.appendChild(t);\n    sessions=[...sessions,{date:new Date().toISOString(),score:right,total:order.length}].slice(-50);saveQ();return}", "b.onclick=startRound;t.appendChild(b);if(fcH.length)t.appendChild(fcBack());box.appendChild(t);\n    sessions=[...sessions,{date:new Date().toISOString(),score:right,total:order.length}].slice(-50);fcF=true;saveQ();return}"], ["const row=el('div','brow');const r=el('button','tbtn','הצגת התשובה');", "const row=el('div','brow');if(fcH.length)row.appendChild(fcBack());const r=el('button','tbtn','הצגת התשובה');"], ["const mark=ok=>{const s=Object.assign({ok:0,bad:0},stats[i]);", "const mark=ok=>{fcH.push({pos,i,prev:stats[i],right,wrong});const s=Object.assign({ok:0,bad:0},stats[i]);"], ["function cards(){const P=S.path;if(!P.deck){P.deck=deck();P.di=0;save()}", "// ↩️ back: each graded card keeps a copy of the progress before it, so going back undoes that grade\nlet PH=[];\nfunction pathBack(){const h=PH.pop();if(!h)return;S=JSON.parse(h.s);S.res=S.res||{};S.mis=S.mis||{};\n  if(h.srs){const srs=LS.get('derma-srs',{});if(h.srs[1])srs[h.srs[0]]=h.srs[1];else delete srs[h.srs[0]];LS.set('derma-srs',srs)}save();stage()}\nfunction pathBackBtn(){const b=el('button','dc-btn sec','↩️ אחורה');b.type='button';b.title='חזרה לכרטיסייה הקודמת. הסימון שנתת לה (ידעתי / לא ידעתי) מתבטל ואפשר לענות מחדש';b.onclick=pathBack;return b}\nfunction cards(){const P=S.path;if(!P.deck){P.deck=deck();P.di=0;PH=[];save()}"], ["  function grade(ok){P.score.f[1]++;", "  function grade(ok){const sid=c.ci!=null&&CFG.ch?CFG.ch+':'+c.ci:null;PH.push({s:JSON.stringify(S),srs:sid?[sid,LS.get('derma-srs',{})[sid]]:null});\n    P.score.f[1]++;"], ["  const r=el('div','dc-row');const x=el('button','dc-btn sec','⏸️ להמשיך אחר כך');", "  const r=el('div','dc-row');if(PH.length)r.appendChild(pathBackBtn());const x=el('button','dc-btn sec','⏸️ להמשיך אחר כך');"], ["  const r=el('div','dc-row');\n  const a=el('button','dc-btn','🩺 לכל המקרים המלאים');", "  const r=el('div','dc-row');if(PH.length)r.appendChild(pathBackBtn());\n  const a=el('button','dc-btn','🩺 לכל המקרים המלאים');"],["#dz[hidden]{display:none!important}\n", "#dz[hidden]{display:none!important}\n#dz,#dz *,img.dz-ok{-webkit-touch-callout:none}\n"],["<img alt=\"\"><div class=\"dz-hint\">", "<img alt=\"\" draggable=\"false\"><div class=\"dz-hint\">"],["addEventListener('resize',()=>{if(opened){clamp();apply(false)}});", "addEventListener('resize',()=>{if(opened){clamp();apply(false)}});\nstage.addEventListener('touchstart',e=>{if(e.target.closest&&e.target.closest('button'))return;if(e.cancelable)e.preventDefault()},{passive:false});"],["  else if(!g.pinch){const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)+Math.abs(dy)>8)g.moved=true;\n", "  else if(!g.pinch){if(inkOn&&e.pointerType==='touch')return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)+Math.abs(dy)>8)g.moved=true;\n"],["  if(gg.moved&&(penDown||Date.now()-penAt<900)){apply(true);return}\n", "  if(gg.moved&&(penDown||Date.now()-penAt<900)){apply(true);return}\n  if(inkOn&&e.pointerType==='touch'){apply(true);return}\n"],["let penAt=0,penDown=false,inkOn=false;\n", "let penAt=0,penDown=false,inkOn=false;\nconst PS=()=>{try{return localStorage.getItem('derma-dz-pen')==='1'}catch(_){return false}};addEventListener('pointerdown',e=>{if(e.pointerType==='pen'&&!PS()){try{localStorage.setItem('derma-dz-pen','1')}catch(_){}box.classList.add('pen')}},true);\n"],["box.hidden=false;opened=true;", "box.classList.toggle('pen',PS());box.hidden=false;opened=true;"],["else if(list.length>1){im.style.transition='none';im.style.transform='translate('+dx+'px,0)'}}});", "else if(list.length>1&&!(PS()&&e.pointerType==='touch')){im.style.transition='none';im.style.transform='translate('+dx+'px,0)'}}});"],["if(list.length>1&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)){", "if(list.length>1&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)&&!(PS()&&e.pointerType==='touch'&&Date.now()-gg.t>350)){"],["@media (hover:none){#dz .dz-nav{display:none}}", "@media (hover:none){#dz .dz-nav{display:none}#dz.pen .dz-nav{display:block}}"],["function selMenu(k,s,e,rect){\n", "/* hl-cut 2026-12-28: removing or recolouring part of a marker cuts out only that part; the rest of it stays */\nfunction hlCut(L,s,e,k){const it=byKey[k],t=it?tnodes(it).map(n=>n.data).join(''):'',ok=x=>x.e>x.s&&(!t||/[\\p{L}\\p{N}]/u.test(t.slice(x.s,x.e)));\n  const tr=x=>{if(t){while(x.s<x.e&&/\\s/.test(t[x.s]))x.s++;while(x.e>x.s&&/\\s/.test(t[x.e-1]))x.e--}return x};\n  return (L||[]).flatMap(h=>h.e<=s||h.s>=e?[h]:[h.s<s?tr(Object.assign({},h,{e:s})):null,h.e>e?tr(Object.assign({},h,{s:e})):null].filter(x=>x&&ok(x)))}\nwindow.DermaHLcut=(k,R)=>{if(!byKey[k]||!R||!R.length)return false;setItem(k,x=>{let L=x.hl||[];for(const[s,e] of R)L=hlCut(L,s,e,k);x.hl=L});return true};\nlet hlRaw=null;\nfunction selMenu(k,s,e,rect){\n"],["{x.hl=(x.hl||[]).filter(h=>h.e<=s||h.s>=e);x.hl.push(", "{x.hl=hlCut(x.hl,s,e,k);x.hl.push("],["()=>{setItem(k,x=>{x.hl=(x.hl||[]).filter(h=>h.e<=s||h.s>=e)});window.getSelection().removeAllRanges();bar.hidden=true},'rmbtn')", "()=>{const q=hlRaw&&hlRaw.k===k&&hlRaw.s<e&&hlRaw.e>s?hlRaw:{s,e};setItem(k,x=>{x.hl=hlCut(x.hl,q.s,q.e,k)});window.getSelection().removeAllRanges();bar.hidden=true},'rmbtn')"],["\n  if(isW(so)&&isW(so-1))while(so>0&&isW(so-1))so--;", "\n  hlRaw={k:ia.dataset.k,s:so,e:eo};\n  if(isW(so)&&isW(so-1))while(so>0&&isW(so-1))so--;"],["function eraseText(x,y){const t=document.elementFromPoint(x,y);if(!t)return;if(t.closest('mark.hl')){const r=caretAt(x,y);if(r){if(!eraseTxt)eraseTxt={a:r,b:r};else eraseTxt.b=r}}}", "function eraseText(x,y){const t=document.elementFromPoint(x,y);if(!t)return;const m=t.closest('mark.hl');if(!m)return;\n  if(!(window.DermaEraseM&&window.DermaHLcut)){const r=caretAt(x,y);if(r){if(!eraseTxt)eraseTxt={a:r,b:r};else eraseTxt.b=r}return}\n  // 2026-12-28: every word the eraser passes over (and the gap between two samples on one line), plus the marks it touched\n  const item=m.closest('[data-k]');if(!item)return;if(!eraseTxt)eraseTxt={M:new Map()};if(!eraseTxt.M)return;\n  let o=eraseTxt.M.get(item);if(!o){o={R:[],mk:new Set(),pv:null};eraseTxt.M.set(item,o)}o.mk.add(m);\n  const r=caretAt(x,y);if(!r||!item.contains(r.startContainer))return;const v=offOf(item,r.startContainer,r.startOffset);if(v==null)return;\n  const txt=tn(item).map(n=>n.data).join(''),W=/[\\p{L}\\p{N}]/u;let a=v,b=v;while(a>0&&W.test(txt[a-1]))a--;while(b<txt.length&&W.test(txt[b]))b++;if(b>a)o.R.push([a,b]);\n  if(o.pv&&Math.abs(o.pv.y-y)<8&&o.pv.v!==v)o.R.push([Math.min(o.pv.v,v),Math.max(o.pv.v,v)]);o.pv={v,y}}"],["function finishEraseText(){\n  const t=eraseTxt;eraseTxt=null;if(!t)return;\n", "function finishEraseText(){\n  const t=eraseTxt;eraseTxt=null;if(!t)return;\n  if(t.M){if(!window.DermaHLcut)return;const W=/[\\p{L}\\p{N}]/u;\n    for(const[item,o] of t.M){if(!item.isConnected)continue;const R=o.R.slice();\n      // a mark that is only a letter or two, or only punctuation, goes as a whole once the eraser touches it\n      for(const m of o.mk){if(!m.isConnected)continue;const f=tn(m)[0];if(!f)continue;const s0=offOf(item,f,0),tx=m.textContent;if(s0==null)continue;\n        if((!W.test(tx)||tx.trim().length<=3)&&!R.some(([a,b])=>a<s0+tx.length&&b>s0))R.push([s0,s0+tx.length])}\n      if(R.length)window.DermaHLcut(item.dataset.k,R)}\n    return}\n"],["function stateOf(k){", "window.DermaEraseM=1;\nfunction stateOf(k){"],["function trErase(st,L,E,R){const item=main.querySelector('[data-k=\"'+CSS.escape(st.tr.k)+'\"]');if(!item)return null;let cuts=[];", "const trBox=new WeakMap();\nfunction trErase(st,L,E,R){const item=main.querySelector('[data-k=\"'+CSS.escape(st.tr.k)+'\"]');if(!item)return null;\n  // 2026-12-28: hit test on each letter's own box. The old caret test could land just beside a lone letter, which then stayed stuck\n  {let C=trBox.get(st);if(!C){C=[];let pos=0;for(const n of tn(item)){const a=pos,b=pos+n.data.length;pos=b;const s=Math.max(st.tr.s,a),e=Math.min(st.tr.e,b);\n      for(let i=s;i<e;i++){if(!n.data[i-a].trim())continue;const r=document.createRange();r.setStart(n,i-a);r.setEnd(n,i-a+1);\n        for(const q of r.getClientRects())if(q.width>.3&&q.height>2)C.push([i,q.left+scrollX,q.top+scrollY,q.right+scrollX,q.bottom+scrollY])}}trBox.set(st,C)}\n   if(C.length){const hit=new Set();for(const c of C){if(hit.has(c[0]))continue;if(E.some(e=>e[0]>=c[1]-R&&e[0]<=c[3]+R&&e[1]>=c[2]-R&&e[1]<=c[4]+R))hit.add(c[0])}\n    if(!hit.size)return null;const txt=tn(item).map(n=>n.data).join(''),W=/[\\p{L}\\p{N}]/u,parts=[];let a=-1;\n    for(let i=st.tr.s;i<=st.tr.e;i++){if(i===st.tr.e||hit.has(i)){if(a>=0){parts.push([a,i]);a=-1}}else if(a<0)a=i}\n    return parts.filter(([a,b])=>W.test(txt.slice(a,b))).map(([a,b],i)=>Object.assign({},st,{id:st.id+'.'+Date.now().toString(36)+i,tr:{k:st.tr.k,s:a,e:b}}))}}\n  let cuts=[];"],["c.appendChild(el('div','cq',CARDS[i][0]));const ans=el('div','cans',CARDS[i][1]);", "c.appendChild(fcEl('cq',CARDS[i][0]));const ans=fcEl('cans',CARDS[i][1]);"],["function show(){box.textContent='';", "const fcR=/[A-Za-z0-9α-ωΑ-Ω][A-Za-z0-9α-ωΑ-Ω\\-–\\/.+’'%]*(?:[ ]+[A-Za-z0-9α-ωΑ-Ω(][A-Za-z0-9α-ωΑ-Ω\\-–\\/.+’'%()]*)*/g;\n// 2026-12-28: each English term of a card in its own bdi, so a Hebrew answer keeps its order (same as fmt() of the clinical cases)\nfunction fcFmt(s){const E={'&':'\\uE000','<':'\\uE001','>':'\\uE002','\"':'\\uE003'};\n  const W=m=>{if(!/[A-Za-zα-ω]/.test(m))return /\\d%?\\s?[–—]\\s?\\d/.test(m)?'<bdi dir=\"ltr\" style=\"white-space:nowrap\">'+m+'</bdi>':m;let tail='';const t=m.match(/[.,:;)]+$/);if(t&&!/\\([^)]*$/.test(m.slice(0,-t[0].length))){tail=t[0];m=m.slice(0,-tail.length)}return '<bdi>'+m+'</bdi>'+tail};\n  return String(s).replace(/[&<>\"]/g,c=>E[c]).replace(fcR,m=>m.split(/([.,;:] +)/).map((x,i)=>i%2||!x?x:W(x)).join('')).replace(/<\\/bdi>(, )<bdi>/g,'$1').replace(/\\uE000/g,'&amp;').replace(/\\uE001/g,'&lt;').replace(/\\uE002/g,'&gt;').replace(/\\uE003/g,'&quot;')}\nfunction fcEl(c,s){const e=el('div',c);e.innerHTML=fcFmt(s);return e}\nfunction show(){box.textContent='';"],["\"87% furrow, lattice או fibrillar. 0.5% PRP. 12% דפוס הומוגני. לא נמצאה אף מלנומה.\"", "\"ב-87% מהנגעים דפוס furrow, lattice או fibrillar, ב-0.5% PRP וב-12% דפוס הומוגני. לא נמצאה אף מלנומה.\""],["function renderNotes(){", "// 2026-12-29: a new note opens inside the part of the page she sees (also when pinch-zoomed) and that place is saved,\n// so a redraw (tool or colour change, sync) never moves it sideways\nfunction noteL(L){const vw=document.documentElement.clientWidth,W=Math.min(NW,vw-24),v=window.visualViewport,pl=v?v.pageLeft:scrollX,pw=v?v.width:vw;\n  L=Math.max(pl+4,Math.min(L,pl+pw-W-4));return Math.max(4,Math.min(L,vw-W-4))}\nfunction renderNotes(){"],["L=Math.max(scrollX+4,Math.min(L,scrollX+vw-(n.min?44:W)-4));", "L=Math.max(4,Math.min(L,vw-(n.min?44:W)-4));"],["const n={id:'n'+Date.now().toString(36),a:key,w:Math.round(b.w),x:+(e.clientX+scrollX-b.x-120).toFixed(1),", "const n={id:'n'+Date.now().toString(36),a:key,w:Math.round(b.w),x:+(noteL(e.clientX+scrollX-120)-b.x).toFixed(1),"],["body._n=n;body._sv=sv;d.appendChild(body);", "body._n=n;body._sv=sv;d.appendChild(body);if(cur&&cur.note&&cur.note.id===n.id&&cur.nb!==body){cur.note=n;cur.nb=body;if(cur.path)sv.appendChild(cur.path)}"],
    ["document.addEventListener('pointermove',e=>{\n  if(cur&&cur.pid!==undefined&&e.pointerId!==undefined&&e.pointerId!==cur.pid)return;", "document.addEventListener('pointermove',e=>{\n  if(cur&&cur.pid!==undefined&&e.pointerId!==undefined&&e.pointerId!==cur.pid)return;\n  // 2026-12-29 her \"letters join together\": a pen (or mouse) moving with nothing pressed is not writing. If its lift was\n  // missed, the hover between letters used to be added to the line and joined the letters. Now that move ends the line.\n  if(cur&&(e.pointerType==='pen'||e.pointerType==='mouse')&&e.buttons===0&&!e.pressure){end(e);return}"],
        ["addEventListener('storage',e=>{if(e.key===KEY){const pend=svDue,mine=data;data=LS.get();", "addEventListener('storage',e=>{if(e.key===KEY){window.DermaDiag&&DermaDiag.phase('ink sync');const pend=svDue,mine=data;data=LS.get();"],
    ["'מכשיר':r.dev})})", "'מכשיר':r.dev,'קופסה שחורה':(window.DermaDiag&&DermaDiag.get())||''})})"],
    ["function render(){mgC=new Map();", "function render(bg){const _t0=Date.now(),_g=++rGen;RC={t:new Map(),fs:new Map(),km:null,g:_g};setTimeout(()=>{if(RC&&RC.g===_g)RC=null},0);window.DermaDiag&&DermaDiag.phase('ink render');mgC=new Map();"],
    ["  svg.textContent='';const frag=document.createDocumentFragment();\n  let up=fixed;lastInk=null;\n  try{if(convertOld())up=true}catch(e){}\n  for(const st of data.s){\n    try{const p=pathFor(st);if(p)frag.appendChild(p)}catch(e){}}\n  lastInk=null;\n  const ims=document.createDocumentFragment();for(const im of data.im)if(!im.pg){const B=imgBox(im);if(B)ims.appendChild(imgEl(im,B))}\n  svg.appendChild(ims);svg.appendChild(frag);\n  if(up)setTimeout(save,0);if(sel)renderSel();\n  try{drawTags()}catch(e){}\n  try{dispatchEvent(new Event('derma-ink-render'))}catch(e){}\n}", "  // 2027-01-01 (her phone froze 15-26 s on ch 08, 3,913 strokes): when the page opens or its text moves (bg), a page with\n  // many strokes is drawn in slices of ~24 ms, so scrolling and taps keep working; the old drawing stays until the new one is\n  // complete (the first drawing appears slice by slice). A redraw she starts herself (undo, colour, delete...) is drawn at once, as before.\n  const frag=document.createDocumentFragment(),S=data.s,BG=!!bg&&S.length>300;\n  let up=fixed;lastInk=null;\n  try{if(convertOld())up=true}catch(e){}\n  const mkIms=()=>{const ims=document.createDocumentFragment();for(const im of data.im)if(!im.pg){const B=imgBox(im);if(B)ims.appendChild(imgEl(im,B))}return ims};\n  const prog=BG&&!svg.querySelector('path');\n  if(!BG||prog){svg.textContent='';if(prog)svg.appendChild(mkIms())}\n  let i=0,mx=0,JR=null;\n  const fin=()=>{lastInk=null;RC=null;\n    if(!BG){svg.appendChild(mkIms());svg.appendChild(frag)}\n    else{if(!prog){const ims=mkIms();svg.textContent='';svg.appendChild(ims);svg.appendChild(frag)}\n      // strokes written or erased while it was being drawn: the drawing ends up exactly the strokes she has now\n      const ids=new Set();for(const q of data.s)ids.add(String(q.id));const seen=new Set();\n      for(const e of [...svg.children]){if(e.tagName!=='path'||!e.dataset.id)continue;const id=e.dataset.id;if(!ids.has(id)||seen.has(id))e.remove();else seen.add(id)}\n      for(const q of data.s)if(!seen.has(String(q.id))){try{const p=pathFor(q);if(p)svg.appendChild(p)}catch(e){}}}\n    if(up)setTimeout(save,0);if(sel)renderSel();\n    try{drawTags()}catch(e){}\n    try{dispatchEvent(new Event('derma-ink-render'))}catch(e){}\n    try{window.DermaDiag&&(DermaDiag.render(Date.now()-_t0,'s'+data.s.length+' n'+(data.n||[]).length+' pg'+(data.pg||[]).length+' im'+(data.im||[]).length+(BG?' in slices, longest '+Math.round(mx)+' ms':'')),DermaDiag.phase('reading'))}catch(e){}\n  };\n  const step=()=>{if(_g!==rGen)return;\n    if(BG&&cur){setTimeout(step,200);return}\n    if(BG)RC=JR||(JR={t:new Map(),fs:new Map(),km:null});\n    const t=performance.now();\n    while(i<S.length){const st=S[i++];try{const p=pathFor(st);if(p)(prog?svg:frag).appendChild(p)}catch(e){}if(BG&&performance.now()-t>24)break}\n    const d=performance.now()-t;if(d>mx)mx=d;\n    if(i<S.length){RC=null;setTimeout(step,16);return}\n    fin()};\n  step();\n}"],
    ["function findAnchor(a){\n  if(a==='main')return main;\n  if(a.startsWith('k:'))return main.querySelector('[data-k=\"'+CSS.escape(a.slice(2))+'\"]');", "// 2027-01-01: while the ink is drawn (RC set), a paragraph, its text pieces and its text size are looked up once, not once per stroke\nlet RC=null,rGen=0;\nfunction kq(k){if(!RC)return main.querySelector('[data-k=\"'+CSS.escape(k)+'\"]');if(!RC.km){RC.km=new Map();for(const e of main.querySelectorAll('[data-k]')){const v=e.dataset.k;if(!RC.km.has(v))RC.km.set(v,e)}}return RC.km.get(k)||null}\nfunction findAnchor(a){\n  if(a==='main')return main;\n  if(a.startsWith('k:'))return kq(a.slice(2));"],
    ["function charBox(ca){\n  const item=main.querySelector('[data-k=\"'+CSS.escape(ca.k)+'\"]');if(!item||item.offsetParent===null)return null;", "function charBox(ca){\n  const item=kq(ca.k);if(!item||item.offsetParent===null)return null;"],
    ["fs:parseFloat(getComputedStyle(item).fontSize)||16,item};", "fs:(()=>{if(RC&&RC.fs.has(item))return RC.fs.get(item);const v=parseFloat(getComputedStyle(item).fontSize)||16;if(RC)RC.fs.set(item,v);return v})(),item};"],
    ["function tn(item){const out=[];", "function tn(item){if(RC){const c=RC.t.get(item);if(c)return c}const out=[];"],
    ["return NodeFilter.FILTER_ACCEPT}});let n;while(n=w.nextNode())out.push(n);return out}", "return NodeFilter.FILTER_ACCEPT}});let n;while(n=w.nextNode())out.push(n);if(RC)RC.t.set(item,out);return out}"],
    ["const f1=n=>n.toFixed(1);", "// 2027-01-01: same numbers as toFixed(1) (to 0.1 px), about 3 times faster: drawing thousands of strokes spent a third of its time here\nconst f1=n=>''+Math.round(n*10)/10;"],
    ["if(dCache.size>4000)dCache.clear();", "if(dCache.size>40000)dCache.clear();"],
    ["const later=()=>{clearTimeout(rt);rt=setTimeout(()=>{if(cur&&!dropStale()){later();return}render()},150)};", "const later=()=>{clearTimeout(rt);rt=setTimeout(()=>{if(cur&&!dropStale()){later();return}render(1)},150)};"],
    ["norm();sel=null;render()}else if", "norm();sel=null;render(1)}else if"],
    ["setTimeout(render,600);addEventListener('load',()=>setTimeout(render,300));", "setTimeout(()=>render(1),600);addEventListener('load',()=>setTimeout(()=>render(1),300));"],
    ["    <p class=\"sub\">פרטי המכשיר והדפדפן שלמעלה נשלחים יחד עם הדיווח, כדי שיהיה קל לשחזר את הבאג.</p>", "    <p class=\"sub\">פרטי המכשיר והדפדפן שלמעלה נשלחים יחד עם הדיווח, כדי שיהיה קל לשחזר את הבאג.</p>\n    <details id=\"dg-box\" style=\"margin:8px 0\"><summary>🗃️ קופסה שחורה (מה האתר עשה לאחרונה במכשיר הזה)</summary>\n      <p class=\"sub\">אם השליחה נכשלת: ללחוץ \"העתקה\" ולהדביק בשיחה עם Claude.</p>\n      <textarea id=\"dg-t\" readonly dir=\"ltr\" style=\"width:100%;min-height:9em;font:12px/1.4 ui-monospace,Menlo,monospace\"></textarea>\n      <div class=\"row\"><button type=\"button\" class=\"btn\" id=\"dg-c\">העתקה</button></div></details>\n    <script>(function(){const t=document.getElementById('dg-t'),c=document.getElementById('dg-c');let v='';try{v=(window.DermaDiag&&DermaDiag.get())||localStorage.getItem('derma-diag')||''}catch(e){}\n      try{v=JSON.parse(v||'[]').join('\\n')}catch(e){}t.value=v||'(ריק)';\n      c.onclick=async()=>{try{await navigator.clipboard.writeText(t.value);c.textContent='הועתק ✓'}catch(e){t.focus();t.select();try{document.execCommand('copy');c.textContent='הועתק ✓'}catch(_){c.textContent='לסמן ולהעתיק ידנית'}}}})()</script>"]];
  // 2027-01-01: built in one pass (a 10 MB chapter such as 08 used to be copied once per pair, ~36 copies, heavy on a phone).
  // Same result as applying the pairs one by one (checked on all 215 pages); a pair that overlaps another or needs the
  // text of an earlier pair is applied afterwards, one by one as before.
  function fixPage(h){const R=[],late=[];
    for(const [a,b] of FIX){const i=h.indexOf(a);if(i<0){late.push([a,b]);continue}if(h.indexOf(b)>=0)continue;R.push([i,i+a.length,b,a])}
    R.sort((x,y)=>x[0]-y[0]);const out=[];let p=0;
    for(const r of R){if(r[0]<p){late.push([r[3],r[2]]);continue}out.push(h.slice(p,r[0]),r[2]);p=r[1]}
    out.push(h.slice(p));h=out.join('');
    for(const [a,b] of late){const i=h.indexOf(a);if(i>=0&&h.indexOf(b)<0)h=h.slice(0,i)+b+h.slice(i+a.length)}return h}
  function show(html){DG.phase('write '+Math.round(html.length/1e5)/10+' MB');const tw=Date.now();html=fixPage(html);const fx='<style>[hidden]{display:none!important}</style>';const dt=/^\s*<!doctype[^>]*>/i;html=dt.test(html)?html.replace(dt,m=>m+fx):fx+html;document.open();document.write(html);document.close();DG.wire();DG.log('page written in '+(Date.now()-tw)+' ms');DG.phase('reading')}
  // wait briefly for the newest marks from the owner's other devices (only on a device linked to sync)
  // (short: marks that arrive later are applied by sync.js while reading, without a reload)
  const ready=()=>(window.DermaStore?window.DermaStore.ready.catch(()=>{}):Promise.resolve()).then(()=>window.DermaSync?window.DermaSync.ready(600).catch(()=>{}):null);
  function gate(msg){
    $('loading').hidden=true;$('gate').hidden=false;const lb=$('lbar');if(lb)lb.hidden=true;$('err').textContent=msg||'';
    if(approval()){acctGate('',true);return}
    setTimeout(()=>$('pw').focus(),50);
  }

  // ---------- approved accounts only (active once the users' project is configured, see sync.js) ----------
  // The page key comes from the signed-in account when the owner has approved it; the owner can still type her password.
  const approval=()=>!!(window.DERMA_FB2&&window.DERMA_FB2.apiKey&&window.DermaSync&&window.DermaSync.access);
  const MSG={out:'כדי לפתוח את האתר צריך משתמש אישי, ומנהלת האתר מאשרת כל משתמש חדש.',
    pending:'⏳ הבקשה שלך נשלחה וממתינה לאישור. אחרי האישור האתר ייפתח כאן.',rejected:'הבקשה לגישה לא אושרה.',
    revoked:'הגישה לאתר בוטלה.',offline:'אין חיבור לאינטרנט כרגע. נסי שוב כשיש חיבור.',owner:'המפתח עוד לא פורסם לחשבון. להיכנס עם סיסמת הבעלים.'};
  function acctGate(why,pwLink){
    $('loading').hidden=true;$('gate').hidden=false;const lb=$('lbar');if(lb)lb.hidden=true;
    const S=window.DermaSync,f=$('f');let a=$('acct');
    const sub=document.querySelector('#gate > p');if(sub)sub.textContent='סיכומי רפואת עור למחלקה.';
    if(!a){a=document.createElement('div');a.id='acct';a.style.cssText='width:100%;display:flex;flex-direction:column;gap:10px';f.parentNode.insertBefore(a,f)}
    if(!why)why=S.linked()?'pending':'out';
    const signedIn=S.linked(),em=S.email&&S.email();
    a.innerHTML='<p>'+MSG[why]+'</p>'+(signedIn&&em?'<p style="font-size:.85rem">מחובר: <bdi></bdi></p>':'')+
      (why==='out'?'<button type="button" id="ac-in">כניסה או הרשמה</button>':'')+
      (why==='pending'||why==='offline'?'<button type="button" id="ac-re">לבדוק שוב</button>':'')+
      (signedIn?'<button type="button" id="ac-out" style="background:var(--surface);color:var(--fg);border:1px solid var(--line)">יציאה מהמשתמש</button>':'')+
      '<button type="button" id="ac-pw" style="background:none;color:var(--accent);text-decoration:underline;font-weight:400;padding:4px">יש לי סיסמת בעלים</button>';
    if(signedIn&&em)a.querySelector('bdi').textContent=em;
    f.hidden=why!=='owner';
    const on=(id,fn)=>{const b=a.querySelector('#'+id);if(b)b.onclick=fn};
    on('ac-in',()=>S.panel(true));on('ac-re',()=>location.reload());
    on('ac-out',async()=>{try{await S.signOut()}catch(_){}location.reload()});
    on('ac-pw',()=>{f.hidden=false;setTimeout(()=>$('pw').focus(),50)});
  }
  async function viaAccount(){
    const S=window.DermaSync;if(!S.linked()){acctGate('out');return null}
    $('lmsg').textContent='בודקת את הגישה שלך…';
    await S.ready(5000).catch(()=>{});
    const r=await S.access.key().catch(()=>({why:'offline'}));
    if(r.k)return r.k;
    if(r.why==='out'){acctGate('out');return null}
    if(r.why==='none'){let nm='';try{nm=localStorage.getItem('derma-acc-name')||''}catch(_){}
      try{await S.access.request(nm);acctGate('pending')}catch(_){acctGate('offline')}return null}
    acctGate(r.why);return null;
  }

  $('f').addEventListener('submit',async e=>{
    e.preventDefault();$('go').disabled=true;$('err').textContent='';
    try{
      if(!window.crypto||!crypto.subtle){$('err').textContent='הדפדפן הזה לא יכול לפתוח את האתר. פתחו את הקישור ב-Safari או ב-Chrome (לא מתוך WhatsApp או Instagram).';$('go').disabled=false;return}
      const raw=await derive($('pw').value.trim());
      let html;
      try{html=await decrypt(raw,await getPayload())}
      catch(err){if(err&&err.message==='fetch')throw err;
        $('err').textContent=(err&&err.message==='pw')?'הסיסמה לא נכונה. נסו שוב (אותיות קטנות באנגלית, בלי רווחים).':'הדפדפן לא הצליח לפתוח את העמוד. נסו לעדכן אותו או לפתוח ב-Safari או ב-Chrome.';$('go').disabled=false;return}
      setKey(raw);
      await ready();show(html);
    }catch(err){$('err').textContent='אין חיבור לאינטרנט כרגע. נסי שוב כשיש חיבור.';$('go').disabled=false}
  });

  (async()=>{
    let raw=getKey();
    if(!raw){if(!approval()){gate();return}raw=await viaAccount();if(!raw)return}
    let buf;DG.phase('fetch');
    try{buf=await getPayload()}catch(_){$('lmsg').textContent='אין חיבור לאינטרנט, והעמוד הזה עוד לא נשמר במכשיר. נסי שוב כשיש חיבור.';return}
    let html;DG.phase('decrypt');const td=Date.now();
    try{html=await decrypt(raw,buf)}
    catch(_){dropKey();
      if(!approval()){gate('הסיסמה השתנתה. הקלידי את הסיסמה החדשה.');return}
      // the key changed (approval mode switched on, or a new key): ask the account for the current one
      const k=await viaAccount();if(!k)return;
      try{html=await decrypt(k,buf);raw=k}catch(_){acctGate('owner');return}}
    setKey(raw);DG.log('opened: decrypt '+(Date.now()-td)+' ms');DG.phase('sync wait');await ready();show(html);
  })();
})();
