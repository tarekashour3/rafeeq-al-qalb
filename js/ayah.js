/* رَفِيقُ الْقَلْبِ — ayah.js : نافذة الآية (تفسير حقيقي + شريط الإجراءات) مشتركة بين المصحف وصفحة المكتبة */
(function(){
"use strict";
const AR=n=>String(n).replace(/[0-9]/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const ED=[['ar.muyassar','التفسير الميسر'],['ar.jalalayn','الجلالين']];
/* قائمة القراء لها بديل مضمون: لو ملف القراء لم يُحمَّل لأي سبب،
   لا يسقط الاختيار كله على العفاسي ويختفي الشريط. */
const REC=(window.RECITERS&&window.RECITERS.length)?window.RECITERS:[['ar.alafasy',128,'مشاري العفاسي']];
const COLORS=['rgba(52,168,83,.32)','rgba(59,130,246,.30)','rgba(236,72,153,.28)','rgba(245,158,11,.32)',null];
const LS=(k,v)=>v===undefined?JSON.parse(localStorage.getItem('rq_'+k)||'null'):localStorage.setItem('rq_'+k,JSON.stringify(v));
let TF={}; /* تفسير محفوظ داخل التطبيق: ed -> {"s:a": text} */
let Q=null,cur=null,ed=(['ar.muyassar','ar.jalalayn'].includes(LS('tafsir_ed'))?LS('tafsir_ed'):'ar.muyassar'),built=false,audio=null,nativePlaying=false;
function paintTabs(){document.querySelectorAll('#shTabs button').forEach(b=>b.classList.toggle('on',b.dataset.ed===ed))}
function globalNo(s,a){let n=0;for(let i=0;i<s-1;i++)n+=Q.surahs[i].count;return n+a}
function build(){
  if(built) return; built=true;
  const ic=n=>`<svg viewBox="0 0 24 24">${RQ.I[n]}</svg>`;
  document.body.insertAdjacentHTML('beforeend',`
<div class="sheet-back" id="shBack"></div>
<div class="sheet" id="sheet" role="dialog" aria-label="تفسير الآية">
 <div class="grab"></div>
 <div class="acardh"><div class="t"><b id="shRef"></b><span id="shPg"></span></div><div class="q" id="shQ"></div></div>
 <div class="tabs" id="shTabs">${ED.map(e=>`<button data-ed="${e[0]}">${e[1]}</button>`).join('')}</div>
 <button class="recpill" id="shRec" aria-haspopup="dialog"><span>القارئ: <b id="shRecName"></b></span><svg viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6"/></svg></button>
 <div class="sbody" id="shBody"></div>
 <div id="shNoteBox" class="hidden" style="margin-top:8px"><input type="text" id="shNote" placeholder="اكتب ملاحظتك على الآية"><button class="btn" id="shNoteSave" style="margin:6px 0 0">حفظ الملاحظة</button></div>
 <div id="shMsg" class="faint" style="display:none;margin:6px 0;line-height:1.8"></div>
 <div id="shCache" class="faint" style="display:none;margin:6px 0;line-height:1.8"></div>
 <div class="bar">
  <button id="bListen">${ic('playtri')}استماع</button>
  <button id="bRec" aria-haspopup="dialog">${ic('users')}القارئ</button>
  <button id="bSave">${ic('bookmark')}حفظ</button>
  <button id="bCopy">${ic('copy')}نسخ الآية</button>
  <button id="bColor">${ic('drop')}تلوين</button>
  <button id="bNote">${ic('note')}ملاحظة</button>
  <button id="bShare">${ic('share')}مشاركة</button>
 </div>
</div>
<div class="recback" id="recBack"></div>
<div class="recpick" id="recPick" role="dialog" aria-label="اختيار القارئ">
 <div class="grab"></div>
 <div class="rechead"><b>اختيار القارئ</b><span>يُحفظ اختيارك ويُطبَّق على كل آية</span></div>
 <div class="reclist" id="recList"></div>
</div>`);
  const $=id=>document.getElementById(id);
  $('shBack').onclick=close;
  document.querySelectorAll('#shTabs button').forEach(b=>b.onclick=()=>{ed=b.dataset.ed;LS('tafsir_ed',ed);paintTabs();load()});
  $('shRec').onclick=openRec; $('recBack').onclick=closeRec;
  $('bListen').onclick=listen; $('bRec').onclick=openRec; $('bSave').onclick=save; $('bCopy').onclick=copy; $('bColor').onclick=color; $('bNote').onclick=()=>{$('shNoteBox').classList.toggle('hidden')}; $('bShare').onclick=share;
  $('shNoteSave').onclick=()=>{const n=LS('notes')||{};n[cur.s+':'+cur.a]=$('shNote').value;LS('notes',n);toast('تم حفظ الملاحظة');$('shNoteBox').classList.add('hidden')};
}
/* التلاوة تُبثّ من الإنترنت: إن لم يوجد اتصال ولا نسخة منزَّلة فلا بد أن نقولها
   بوضوح بدل أن يبقى الزر على «إيقاف» بلا صوت. */
const NEED_NET='التلاوة تحتاج اتصالًا بالإنترنت، ولا توجد نسخة منزَّلة على هذا الجهاز.';
function say(t,withLink){
  const m=document.getElementById('shMsg'); if(!m) return;
  if(!t){ m.style.display='none'; m.innerHTML=''; return; }
  m.innerHTML=t+(withLink?' <a href="offline.html" style="color:var(--gold);text-decoration:underline">نزّل التلاوات لتعمل بلا إنترنت</a>':'');
  m.style.display='block';
}
function toast(m){let el=document.querySelector('.toast');if(!el){el=document.createElement('div');el.className='toast';document.body.appendChild(el)}
 el.textContent=m;el.classList.add('show');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('show'),1800)}
/* التفسير محفوظ داخل التطبيق (data/tafsir-*.json) فيُقرأ بلا إنترنت */
async function tafsirLocal(s,a){
  const key=s+':'+a;
  if(TF[ed]) return TF[ed][key]||null;
  try{
    const r=await fetch('data/tafsir-'+ed.replace('ar.','')+'.json');
    if(!r.ok) return null;
    TF[ed]=await r.json();
    return TF[ed][key]||null;
  }catch(e){ return null; }
}
async function load(){
  const b=document.getElementById('shBody'); paintTabs();
  const key=ed+':'+cur.s+':'+cur.a; const cache=LS('tcache')||{};
  b.style.direction='rtl'; b.style.textAlign='right';
  if(cache[key]){b.textContent=cache[key];return}
  b.textContent='جارٍ التحميل…';
  /* أولًا من الملف المحفوظ داخل التطبيق */
  const loc=await tafsirLocal(cur.s,cur.a);
  if(loc){ b.textContent=loc; return; }
  const url=`https://api.alquran.cloud/v1/ayah/${cur.s}:${cur.a}/${ed}`;
  try{
    let j=null;
    /* داخل التطبيق: الطلب عبر الطبقة الأصلية، فشبكة الويب فيو على أجهزة كثيرة
       تبقى معلقة بلا نتيجة. في المتصفح نستخدم fetch بمهلة بدل انتظار بلا نهاية. */
    if(window.rqHttpGet){
      const nr=await window.rqHttpGet(url);
      if(nr&&nr.ok&&nr.body){ try{j=JSON.parse(nr.body)}catch(e){j=null} }
    }
    if(!j){
      const ac=new AbortController(); const tid=setTimeout(()=>ac.abort(),12000);
      try{ const r=await fetch(url,{signal:ac.signal}); j=await r.json(); } finally { clearTimeout(tid); }
    }
    if(!j||!j.data||!j.data.text) throw new Error('empty');
    b.textContent=j.data.text;
    const c=LS('tcache')||{}; const ks=Object.keys(c); if(ks.length>150) delete c[ks[0]]; c[key]=j.data.text; LS('tcache',c);
  }catch(e){
    b.innerHTML='تعذّر تحميل التفسير. يتطلب هذا الجزء اتصالًا بالإنترنت، وسيظهر مباشرة عند عودة الاتصال. <div style="margin-top:8px"><button class="btn ghost" id="shRetry" style="margin:0">إعادة المحاولة</button></div>';
    document.getElementById('shRetry').onclick=load;
  }
}
function refresh(){const sv=(LS('saved')||[]).includes(cur.s+':'+cur.a);document.getElementById('bSave').classList.toggle('on',sv);
 const n=(LS('notes')||{})[cur.s+':'+cur.a]||'';document.getElementById('shNote').value=n}
/* ---------- حفظ تلاوة السورة للاستماع بلا إنترنت ----------
   طلب طارق: «أول ما أفتح السورة تنزل، وبعدها تشتغل بدون نت».
   نفعلها على الواي فاي تلقائيًا وبسطر ظاهر مع زر إيقاف، والسور الكبيرة نسأله
   أولًا بدل أن نستهلك بياناته بلا علمه. */
const AVG_B={64:130134,128:258705};
function plugin(){try{return (window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.RqAdhan)||null}catch(e){return null}}
function dlBit(){try{const v=localStorage.getItem('rq_dl_bit');if(v)return +v||64}catch(e){}return 64}
function wifiOnlyPref(){try{const v=localStorage.getItem('rq_dl_wifi');return v===null?true:JSON.parse(v)!==false}catch(e){return true}}
function estMB(cnt,bit){const b=(AVG_B[bit]||AVG_B[64])*cnt/1048576;return b>=10?Math.round(b):Math.round(b*10)/10}
function cacheLine(html){const c=document.getElementById('shCache');if(!c)return;if(!html){c.style.display='none';c.innerHTML='';return}c.innerHTML=html;c.style.display='block'}
let cacheWatch=null;
function stopWatch(){if(cacheWatch){clearInterval(cacheWatch);cacheWatch=null}}
function watchCache(s,r,bit,cnt){
  stopWatch();
  const P=plugin(); if(!P||!P.dlStatus) return;
  cacheWatch=setInterval(()=>{
    P.dlStatus().then(st=>{
      if(!st||!st.running){
        stopWatch();
        let done='';
        if(st&&st.error==='space') done='الذاكرة لا تكفي لحفظ السورة. الفراغ أقل من ٢٥ ميجا.';
        else if(st&&st.error==='net') done='انقطع الحفظ. سيُستأنف عند أول اتصال.';
        else done='سورة '+RQ.plainName(Q.surahs[s-1].name)+' محفوظة للاستماع بلا إنترنت ✓';
        cacheLine(done);
        const mine=done;
        setTimeout(()=>{const c=document.getElementById('shCache');if(c&&c.innerText===mine)cacheLine('')},6000);
        return;
      }
      cacheLine('يُحفظ للاستماع بلا إنترنت: '+AR(st.done||0)+'/'+AR(st.total||cnt)+
        ' <button class="chip" style="padding:2px 10px;margin-inline-start:6px" onclick="AyahSheet.stopCache()">إيقاف</button>');
    }).catch(()=>{});
  },1500);
}
function startCache(s,from,to,cnt,auto){
  const P=plugin(); if(!P||!P.dlStart) return;
  const r=REC[recIdx()], bit=dlBit();
  P.dlStart({reciter:r[0],bitrate:bit,from:from,to:to,wifi:auto?wifiOnlyPref():false}).then(res=>{
    const e=(res&&res.error)||'';
    if(e==='wifi'){ if(auto) cacheLine('السورة كاملة تحتاج واي فاي (حوالي '+AR(estMB(cnt,bit))+' ميجا). شغّل الواي فاي أو نزّلها من صفحة «الاستماع بدون إنترنت».'); return; }
    if(e==='running'){ return; }
    if(e==='space'){ cacheLine('الذاكرة لا تكفي لحفظ السورة.'); return; }
    if(e){ return; }
    watchCache(s,r,bit,cnt);
  }).catch(()=>{});
}
function cacheSurah(s){
  const P=plugin(); if(!P||!P.dlHave||!P.dlStart) return;
  if(!Q||!Q.surahs||!Q.surahs[s-1]) return;
  if(navigator.onLine===false) return;
  const r=REC[recIdx()], bit=dlBit();
  const cnt=Q.surahs[s-1].count||0; if(!cnt) return;
  const from=globalNo(s,1), to=from+cnt-1;
  P.dlHave({reciter:r[0],bitrate:bit,from:from,to:to}).then(h=>{
    if(h&&h.count>=cnt) return;                       /* محفوظة كاملة */
    const mb=estMB(cnt,bit);
    if(mb>15){
      cacheLine('سورة '+RQ.plainName(Q.surahs[s-1].name)+' غير محفوظة للاستماع بلا إنترنت (حوالي '+AR(mb)+' ميجا). '+
        '<button class="chip" style="padding:2px 10px;margin-inline-start:6px" onclick="AyahSheet.cacheNow('+s+')">احفظها</button>');
      return;
    }
    startCache(s,from,to,cnt,true);
  }).catch(()=>{});
}
/* على بيانات الموبايل: نحفظ الآية التي سمعها فقط، بلا أي تنزيل إضافي للسورة */
function keepOne(s,a){
  const P=plugin(); if(!P||!P.dlStart||!P.dlHave) return;
  const r=REC[recIdx()], bit=dlBit(), n=globalNo(s,a);
  P.dlHave({reciter:r[0],bitrate:bit,from:n,to:n}).then(h=>{
    if(h&&h.count>0) return;
    P.dlStart({reciter:r[0],bitrate:bit,from:n,to:n,wifi:false}).catch(()=>{});
  }).catch(()=>{});
}
function cacheNow(s){
  const cnt=Q.surahs[s-1].count||0, from=globalNo(s,1);
  startCache(s,from,from+cnt-1,cnt,false);
}
function open(o){ // o:{s,a,text,name,page,juz,el}
  if(!Q){ fetch('data/quran.json').then(r=>r.json()).then(q=>{Q=q;open(o)}); return }
  build(); cur=o;
  document.querySelectorAll('.ayah-tap.sel').forEach(e=>e.classList.remove('sel')); if(o.el)o.el.classList.add('sel');
  document.getElementById('shRef').textContent='سورة '+RQ.plainName(o.name)+' • آية ('+AR(o.a)+')';
  document.getElementById('shPg').textContent='صفحة '+AR(o.page)+' • جزء '+AR(o.juz);
  document.getElementById('shQ').textContent='﴿ '+o.text+' ﴾';
  document.getElementById('bListen').innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.playtri}</svg>استماع`;
  updateRec();
  stopAyah();
  refresh(); load();
  cacheLine(''); try{ cacheSurah(o.s) }catch(e){}
  document.getElementById('shBack').classList.add('open'); document.getElementById('sheet').classList.add('open');
}
function close(){document.getElementById('sheet').classList.remove('open');document.getElementById('shBack').classList.remove('open');closeRec();stopAyah()}
function recIdx(){const s=LS('reciter');const i=REC.findIndex(r=>r[0]===s);return i<0?0:i}
function audioUrl(s,a){const r=REC[recIdx()];return `https://cdn.islamic.network/quran/audio/${r[1]}/${r[0]}/${globalNo(s,a)}.mp3`}
function updateRec(){const n=document.getElementById('shRecName');if(n)n.textContent=REC[recIdx()][2];paintRecs()}
function paintRecs(){const l=document.getElementById('recList');if(!l)return;const c=recIdx();
 l.innerHTML=REC.map((r,i)=>`<button class="recrow${i===c?' on':''}" data-i="${i}"><span class="rn">${r[2]}</span><span class="rk">✓</span></button>`).join('');
 l.querySelectorAll('.recrow').forEach(b=>b.onclick=()=>pickRec(+b.dataset.i))}
function openRec(){paintRecs();document.getElementById('recBack').classList.add('open');document.getElementById('recPick').classList.add('open')}
function closeRec(){const b=document.getElementById('recBack'),p=document.getElementById('recPick');if(b)b.classList.remove('open');if(p)p.classList.remove('open')}
function pickRec(i){
  const playing=!!(nativePlaying||(audio&&!audio.paused));
  LS('reciter',REC[i][0]);
  if(playing)stopAyah();
  updateRec(); closeRec();
  if(playing) playAyah();
  toast('القارئ: '+REC[i][2]);
}
function stopAyah(){
  nativePlaying=false;
  try{ if(window.rqWatchStop) window.rqWatchStop(); }catch(e){}
  try{ if(window.rqStopAudio) window.rqStopAudio(); }catch(e){}
  if(audio){try{audio.pause()}catch(e){};audio=null}
  const b=document.getElementById('bListen');
  if(b) b.innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.playtri}</svg>استماع`;
}
function playAyah(){
  const b=document.getElementById('bListen');
  const url=audioUrl(cur.s,cur.a);
  const go=(src)=>{
    const remote=/^https?:/i.test(String(src));
    if(remote&&navigator.onLine===false){ say(NEED_NET,true); return; }
    if(remote) try{ keepOne(cur.s,cur.a) }catch(e){}
    /* داخل التطبيق: مشغّل أندرويد الأصلي، لأن مشغّل الويب فيو قد لا يصدر صوتًا */
    if(window.rqPlay&&window.rqPlay(src,100)){
      nativePlaying=true; say('');
      b.innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.pause}</svg>إيقاف`;
      /* الطبقة الأصلية قد تفشل بصمت (لا شبكة، أو ملف تالف)، فنسألها عن النتيجة */
      setTimeout(function(){
        const r=window.__rqLastPlay&&window.__rqLastPlay.result;
        if(r&&r.ok===false){
          nativePlaying=false;
          const bb=document.getElementById('bListen');
          if(bb) bb.innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.playtri}</svg>استماع`;
          say(NEED_NET,true);
        }
      },2200);
      /* انتهاء التلاوة في الطبقة الأصلية يعيد الزر إلى «استماع» */
      if(window.rqWatchPlayback) window.rqWatchPlayback(function(st){
        nativePlaying=false;
        const bb=document.getElementById('bListen');
        if(bb) bb.innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.playtri}</svg>استماع`;
        if(st==='error') say(NEED_NET,true);
      });
      return;
    }
    audio=new Audio(src);
    b.innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.pause}</svg>إيقاف`;
    audio.onended=()=>{b.innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.playtri}</svg>استماع`;audio=null};
    audio.onerror=()=>{b.innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.playtri}</svg>استماع`;audio=null;say(NEED_NET,true)};
    audio.play().then(()=>say('')).catch(()=>{b.innerHTML=`<svg viewBox="0 0 24 24">${RQ.I.playtri}</svg>استماع`;audio=null;say(NEED_NET,true)});
  };
  /* الملف المنزَّل أولًا، والبث فقط إذا لا يوجد نسخة على الهاتف */
  let P=null;
  try{ P=(window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.RqAdhan)||null; }catch(e){ P=null; }
  if(P&&P.dlPath){
    const n=globalNo(cur.s,cur.a), r=REC[recIdx()];
    let dlBit=64;
    try{ const v=localStorage.getItem('rq_dl_bit'); if(v) dlBit=+v||64; }catch(e){}
    const ask=(bit)=>P.dlPath({reciter:r[0],bitrate:bit,n:n}).then(x=>(x&&x.path)||'').catch(()=>'');
    ask(dlBit).then(p=>{
      if(p){ go(p); return; }
      if(dlBit===r[1]){ go(url); return; }
      ask(r[1]).then(p2=>go(p2||url)).catch(()=>go(url));
    }).catch(()=>go(url));
    return;
  }
  go(url);
}
function listen(){
  const b=document.getElementById('bListen');
  if(nativePlaying){stopAyah();return}
  if(audio&&!audio.paused){stopAyah();return}
  playAyah();
}
function save(){const k=cur.s+':'+cur.a;let l=LS('saved')||[];if(l.includes(k)){l=l.filter(x=>x!==k);toast('أُزيلت من المحفوظات')}else{l.push(k);toast('تم حفظ الآية')}LS('saved',l);refresh()}
function ayahLink(){
  const base=(window.RQ_BASE?RQ_BASE():location.origin+location.pathname.replace(/[^/]*$/,''))+'mushaf.html';
  return base+'?a='+cur.s+':'+cur.a+(cur.page?'#p'+cur.page:'');
}
async function copy(){const t='﴿'+cur.text+'﴾ ['+RQ.plainName(cur.name)+': '+cur.a+']\n'+ayahLink();
 try{await navigator.clipboard.writeText(t);toast('تم نسخ الآية')}catch(e){const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');toast('تم نسخ الآية')}catch(x){toast('تعذّر النسخ')}ta.remove()}}
function color(){const k=cur.s+':'+cur.a;const m=LS('colors')||{};const i=COLORS.indexOf(m[k]||null);const nx=COLORS[(i+1)%COLORS.length];
 if(nx)m[k]=nx;else delete m[k];LS('colors',m);applyColors();toast(nx?'تم تلوين الآية':'أُزيل التلوين')}
async function share(){const t='﴿'+cur.text+'﴾ ['+RQ.plainName(cur.name)+': '+cur.a+']\n— رَفِيقُ الْقَلْبِ\n'+ayahLink();const r=await RQ.shareText(t);toast(r==='copied'?'تم نسخ النص للمشاركة':r?'تمت المشاركة':'تعذّرت المشاركة')}
function applyColors(){const m=LS('colors')||{};document.querySelectorAll('.ayah-tap').forEach(e=>{const c=m[e.dataset.s+':'+e.dataset.a];e.style.background=e.classList.contains('sel')&&!c?'':(c||'')})}
window.AyahSheet={open,close,applyColors,cacheNow,stopCache:()=>{try{plugin().dlCancel()}catch(e){}stopWatch();cacheLine('')},globalNo:(s,a)=>Q?globalNo(s,a):0};
})();
