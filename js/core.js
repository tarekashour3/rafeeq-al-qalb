/* رَفِيقُ الْقَلْبِ — core.js : theme, chrome, prayer times (Egyptian Authority), hijri, taa'at engine, qibla */
(function(){
"use strict";
const LS=(k,v)=>v===undefined?JSON.parse(localStorage.getItem('rq_'+k)||'null'):localStorage.setItem('rq_'+k,JSON.stringify(v));
const AR=n=>String(n).replace(/[0-9]/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const ARD=s=>String(s).replace(/[0-9]/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);

/* ---------- theme ---------- */
function theme(){return LS('theme')||'dark'}
function applyTheme(){document.documentElement.dataset.theme=theme()==='light'?'light':'dark'}
function toggleTheme(){LS('theme',theme()==='light'?'dark':'light');applyTheme()}
applyTheme();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))}

/* ---------- icons (inline svg) ---------- */
const I={
 home:'<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
 volume:'<path d="M4 10v4h3l5 4V6l-5 4H4z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/>',
 headphones:'<path d="M4 14a8 8 0 0116 0"/><rect x="3" y="14" width="4" height="6" rx="2"/><rect x="17" y="14" width="4" height="6" rx="2"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
 smile:'<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.2 2.2 1.8 3.5 1.8s2.5-.6 3.5-1.8"/><path d="M9 9.5h.01M15 9.5h.01"/>',
 book:'<path d="M4 19V5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19a2 2 0 002 2h13"/><path d="M9 7h6"/>',
 book2:'<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/><path d="M9 7h7M9 11h5"/>',
 scroll:'<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
 ring:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
 bell:'<path d="M6 9a6 6 0 0112 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2.2 2.2 0 004 0"/>',
 moon:'<path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
 mosque:'<path d="M12 3c2.5 2 4 3.5 4 6H8c0-2.5 1.5-4 4-6z"/><path d="M4 21v-9h16v9"/><path d="M2 21h20"/><path d="M9 21v-5h6v5"/>',
 hands:'<path d="M7 11V6a2 2 0 014 0v5"/><path d="M11 11V4a2 2 0 014 0v7"/><path d="M15 11V7a2 2 0 014 0v6c0 4-2.5 8-7 8s-7-4-7-8v-1a2 2 0 014 0"/>',
 star:'<path d="M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z"/>',
 beads:'<circle cx="6" cy="6" r="2.5"/><circle cx="12" cy="4.5" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="19" cy="12" r="2.5"/><circle cx="17" cy="18" r="2.5"/><circle cx="12" cy="20" r="2.5"/><circle cx="7" cy="18" r="2.5"/><circle cx="5" cy="12" r="2.5"/>',
 shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
 bed:'<path d="M3 18v-8"/><path d="M3 14h18v4"/><path d="M3 18h18"/><circle cx="7" cy="11" r="1.6"/>',
 homeAlt:'<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>',
 heart:'<path d="M12 20s-7-4.5-7-9.5A3.8 3.8 0 0112 7a3.8 3.8 0 017 3.5C19 15.5 12 20 12 20z"/>',
 kaaba:'<rect x="5" y="7" width="14" height="13" rx="1"/><path d="M5 10h14"/><path d="M12 3l7 4H5z"/>',
 radio:'<rect x="3" y="8" width="18" height="11" rx="2"/><circle cx="8.5" cy="13.5" r="2.5"/><path d="M14 12h5M14 15.5h5M6 8l11-5"/>',
 book2:'<path d="M12 6c-2-1.5-4.5-2-8-2v14c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2V4c-3.5 0-6 .5-8 2z"/><path d="M12 6v14"/>',
 scale:'<path d="M12 3v18M8 21h8"/><path d="M7 7l-4 7a3.5 3.5 0 007 0zM17 7l-4 7a3.5 3.5 0 007 0z"/><path d="M5 7h14"/>',
 story:'<path d="M4 5h16v14H4z"/><path d="M4 9h16M9 9v10"/>',
 play:'<circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/>',
 pause:'<circle cx="12" cy="12" r="9"/><path d="M9.5 8.5v7M14.5 8.5v7"/>',
 back:'<path d="M15 5l-7 7 7 7"/>',
 share:'<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
 download:'<path d="M12 4v11M7.5 11L12 15.5 16.5 11"/><path d="M4 19h16"/>',
 pin:'<path d="M12 21s-6-5.2-6-10a6 6 0 0112 0c0 4.8-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>',
 bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 012-2h10"/>',
 note:'<path d="M5 3h10l4 4v14H5z"/><path d="M12 11v6M9 14h6"/>',
 drop:'<path d="M12 3l7 8a7 7 0 11-14 0z"/>',
 list:'<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
 playtri:'<path d="M7 4l13 8-13 8z"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0112 0"/><path d="M16 5.5a3 3 0 010 5"/><path d="M18 20a6 6 0 00-3-5.2"/>',
 cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
 flag:'<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 sunrise:'<path d="M3 18h18M7 18a5 5 0 0110 0M12 6v3M4.5 11l1.8 1.8M19.5 11l-1.8 1.8"/>',
 library:'<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="M16 5l4 1-3 14-4-1z"/>',
 wifioff:'<path d="M3 3l18 18M8.5 16.5a5 5 0 017 0M5 12.5a10 10 0 015-2.6M19 12.5a10 10 0 00-3.6-2.3"/><path d="M12 20h.01"/>'
};
function icon(n,cls){return `<span class="ic ${cls||''}"><svg viewBox="0 0 24 24">${I[n]||''}</svg></span>`}

/* ---------- chrome ---------- */
const NAV=[['index.html','الرئيسية','home'],['mushaf.html','المصحف','book'],['taaat.html','الطاعات','ring'],['sections.html','الأقسام','grid'],['settings.html','الإعدادات','gear']];
function chrome(active,title,sub){
  const nav=NAV.map(([h,t,ic])=>`<a href="${h}" class="${active===h?'active':''}"><svg viewBox="0 0 24 24">${I[ic]}</svg>${t}</a>`).join('');
  document.body.insertAdjacentHTML('beforeend',`<nav class="bottomnav">${nav}</nav>`);
  const tb=document.querySelector('.topbar');
  if(tb){tb.innerHTML=`<div class="title${title.indexOf('رَفِيقُ')===0?' wm':''}">${title}${sub?`<small>${sub}</small>`:''}</div>`+
    `<a class="iconbtn" href="qibla.html" title="القبلة"><svg viewBox="0 0 24 24">${I.compass}</svg></a>`+
    `<a class="iconbtn" href="settings.html" title="الإعدادات"><svg viewBox="0 0 24 24">${I.gear}</svg></a>`+
    `<a class="iconbtn" href="settings.html#reminders" title="التذكيرات"><svg viewBox="0 0 24 24">${I.bell}</svg></a>`+
    `<button class="iconbtn" id="themeBtn" title="الوضع الليلي"><svg viewBox="0 0 24 24">${I.moon}</svg></button>`;
    tb.querySelector('#themeBtn').onclick=toggleTheme;}
}
/* mushaf font scale */
function fontScale(){return LS('fontscale')||1}
function applyFontScale(){document.documentElement.style.setProperty('--qfs',fontScale())}
applyFontScale();

/* ---------- prayer times (Egyptian General Authority: Fajr 19.5°, Isha 17.5°) ---------- */
const PT=(function(){
  const rad=Math.PI/180;
  function jd(y,m,d){ if(m<=2){y-=1;m+=12} const A=Math.floor(y/100),B=2-A+Math.floor(A/4);
    return Math.floor(365.25*(y+4716))+Math.floor(30.6001*(m+1))+d+B-1524.5}
  function sunPos(j){const D=j-2451545.0;
    const g=(357.529+0.98560028*D)%360, q=(280.459+0.98564736*D)%360;
    const L=(q+1.915*Math.sin(g*rad)+0.020*Math.sin(2*g*rad))%360;
    const e=23.439-0.00000036*D;
    let RA=Math.atan2(Math.cos(e*rad)*Math.sin(L*rad),Math.cos(L*rad))/rad/15; RA=(RA+24)%24;
    const decl=Math.asin(Math.sin(e*rad)*Math.sin(L*rad))/rad;
    let eqt=q/15-RA; eqt=((eqt+12)%24+24)%24-12;
    return {decl, eqt};}
  function midDay(j,t){return (12 - sunPos(j+t).eqt + 24)%24}
  function angleTime(angle,j,t,lat,dir){const d=sunPos(j+t).decl;
    const c=(-Math.sin(angle*rad)-Math.sin(d*rad)*Math.sin(lat*rad))/(Math.cos(d*rad)*Math.cos(lat*rad));
    if(c<-1||c>1) return NaN;
    const T=Math.acos(c)/rad/15; return midDay(j,t)+(dir==='ccw'?-T:T)}
  function asrT(factor,j,t,lat){const d=sunPos(j+t).decl;
    const angle=-Math.atan(1/(factor+Math.tan(Math.abs(lat-d)*rad)))/rad;
    return angleTime(angle,j,t,lat,'cw')}
  function compute(date,lat,lon,tz){
    const y=date.getFullYear(),m=date.getMonth()+1,d=date.getDate();
    const j=jd(y,m,d)-lon/(15*24);
    let t={fajr:5/24,sunrise:6/24,dhuhr:12/24,asr:13/24,sunset:18/24,maghrib:18/24,isha:18/24};
    for(let i=0;i<1;i++){
      t.fajr=angleTime(19.5,j,t.fajr,lat,'ccw')/24;
      t.sunrise=angleTime(0.833,j,t.sunrise,lat,'ccw')/24;
      t.dhuhr=midDay(j,t.dhuhr)/24;
      t.asr=asrT(1,j,t.asr,lat)/24;
      t.sunset=angleTime(0.833,j,t.sunset,lat,'cw')/24;
      t.maghrib=t.sunset;
      t.isha=angleTime(17.5,j,t.isha,lat,'cw')/24;}
    // high latitudes: when the sun never reaches the Fajr/Isha angle (or the gap is
    // unrealistically long) use the angle-based rule (aladhan default): angle/60 of the night
    let sr=t.sunrise*24, ss=t.sunset*24; const dh=t.dhuhr*24;
    if(isNaN(sr)||isNaN(ss)){sr=dh-6;ss=dh+6;t.sunrise=sr/24;t.sunset=ss/24;t.maghrib=t.sunset} // polar day/night fallback
    const night=((sr-ss)%24+24)%24||0.0001;
    const diff=(a,b)=>((b-a)%24+24)%24;
    let fa=t.fajr*24, is=t.isha*24;
    const pf=19.5/60*night, pi=17.5/60*night;
    if(isNaN(fa)||diff(fa,sr)>pf) fa=sr-pf;
    if(isNaN(is)||diff(ss,is)>pi) is=ss+pi;
    t.fajr=fa/24; t.isha=is/24;
    const out={};
    for(const k of ['fajr','sunrise','dhuhr','asr','maghrib','isha']){
      let h=t[k]*24+tz-lon/15; h=(h+24)%24; out[k]=h;}
    return out;}
  return {compute};
})();
function fmtTime(h){ // h float hours -> هـ:دد ص/م
  if(isNaN(h)) return '--:--';
  let hh=Math.floor(h), mm=Math.round((h-hh)*60); if(mm===60){hh=(hh+1)%24;mm=0}
  const ap=hh>=12?'م':'ص'; let h12=hh%12; if(h12===0)h12=12;
  return AR(h12)+':'+AR(String(mm).padStart(2,'0'))+' '+ap;
}
function loc(){return LS('loc')||{lat:30.0444,lon:31.2357,city:'القاهرة'}}
function tzOffset(date){const d=date||new Date();return -new Date(d.getFullYear(),d.getMonth(),d.getDate(),12).getTimezoneOffset()/60} // offset of the date being calculated (DST-safe)
function prayerTimes(date){const l=loc();const d=date||new Date();return PT.compute(d,l.lat,l.lon,tzOffset(d))}
const PRAYERS=[['fajr','الفجر'],['sunrise','الشروق'],['dhuhr','الظهر'],['asr','العصر'],['maghrib','المغرب'],['isha','العشاء']];
function nextPrayer(now,t){
  const order=['fajr','dhuhr','asr','maghrib','isha'];
  const cur=now.getHours()+now.getMinutes()/60+now.getSeconds()/3600;
  for(const k of order){ if(t[k]>cur) return {key:k, at:t[k]} }
  return {key:'fajr', at:t.fajr+24, tomorrow:true};
}
function hijri(){try{
  const f=new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura',{day:'numeric',month:'long',year:'numeric'});
  return f.format(new Date());}catch(e){return ''}}

/* ---------- qibla ---------- */
function qiblaBearing(){const l=loc(),rad=Math.PI/180;
  const la=l.lat*rad, lo=l.lon*rad, kA=21.4225*rad, kO=39.8262*rad;
  const b=Math.atan2(Math.sin(kO-lo), Math.cos(la)*Math.tan(kA)-Math.sin(la)*Math.cos(kO-lo));
  return ((b/rad)+360)%360}

/* ---------- taa'at (17 items) ---------- */
const TAAAT=[
 {id:'fajr',n:'صلاة الفجر',g:'الصلوات'},{id:'dhuhr',n:'صلاة الظهر',g:'الصلوات'},{id:'asr',n:'صلاة العصر',g:'الصلوات'},
 {id:'maghrib',n:'صلاة المغرب',g:'الصلوات'},{id:'isha',n:'صلاة العشاء',g:'الصلوات'},
 {id:'adhkar_sabah',n:'أذكار الصباح',g:'الأذكار',auto:'adhkar:morning'},{id:'adhkar_masaa',n:'أذكار المساء',g:'الأذكار',auto:'adhkar:evening'},
 {id:'adhkar_after',n:'أذكار بعد الصلاة',g:'الأذكار',auto:'adhkar:after_prayer'},{id:'adhkar_nawm',n:'أذكار النوم',g:'الأذكار',auto:'adhkar:sleep'},
 {id:'wird',n:'الورد اليومي',g:'القرآن',auto:'wird'},{id:'kahf',n:'سورة الكهف (الجمعة)',g:'القرآن'},
 {id:'rawatib',n:'السنن الرواتب',g:'السنن'},{id:'duha',n:'صلاة الضحى',g:'السنن'},{id:'qiyam',n:'قيام الليل والوتر',g:'السنن'},
 {id:'salawat',n:'الصلاة على النبي ﷺ (١٠٠)',g:'السنن',auto:'salawat100'},{id:'dua',n:'ورد الدعاء',g:'السنن'},
 {id:'sadaqah',n:'صدقة اليوم',g:'زيادة',auto:'sadaqah'}];
function dayKey(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
function taaatState(){const s=LS('taaat')||{}; if(s.day!==dayKey()) return {day:dayKey(),done:{},counters:{}}; return s}
function taaatSave(s){LS('taaat',s)}
function taaatDone(id){const s=taaatState();return !!s.done[id]}
function taaatSet(id,v){const s=taaatState();s.done[id]=v?1:0;taaatSave(s)}
function taaatCount(){const s=taaatState();return TAAAT.filter(t=>s.done[t.id]).length}
function taaatCounter(k){const s=taaatState();return s.counters[k]||0}
function taaatBump(k,n){const s=taaatState();s.counters[k]=(s.counters[k]||0)+(n||1);taaatSave(s);return s.counters[k]}

/* ---------- smart card ---------- */
function smartCard(){
  const h=new Date().getHours(), t=prayerTimes();
  const cur=t.fajr&& (new Date().getHours()+new Date().getMinutes()/60);
  if(cur<t.fajr) return {k:'قبل الفجر',v:'قيام الليل والوتر — خير الدقائق ما قبل الفجر',link:'taaat.html'};
  if(cur<t.sunrise) return {k:'حان وقت',v:'أذكار الصباح — حصّن يومك',link:'adhkar.html#morning'};
  if(cur<t.dhuhr) return {k:'وقت الضحى',v:'صلاة الضحى — صدقة عن كل مفصل منك',link:'taaat.html'};
  if(cur<t.asr) return {k:'كمّل وردك',v:'ورد اليوم من القرآن في انتظارك',link:'mushaf.html'};
  if(cur<t.maghrib) return {k:'بعد العصر',v:'أذكار المساء تبدأ مع العصر',link:'adhkar.html#evening'};
  if(cur<t.isha) return {k:'حان وقت',v:'أذكار المساء — اختم نهارك بالحصن',link:'adhkar.html#evening'};
  return {k:'قبل النوم',v:'أذكار النوم — لتبيت على ذكر',link:'adhkar.html#sleep'};
}

/* ---------- share / copy ---------- */
async function shareText(t){ if(navigator.share){try{await navigator.share({text:t});return true}catch(e){return false}}
  try{await navigator.clipboard.writeText(t);return 'copied'}catch(e){return false}}

function setSw(el,on){el.checked=!!on;el.toggleAttribute('checked',!!on)}
/* surah-name display without quranic annotation marks (for plain-UI contexts: notifications etc.) */
function plainName(n){return String(n).replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08E1\u08E3-\u08FF]/g,'').replace(/\u0671/g,'\u0627').replace(/\u0649/g,'\u064A')}

/* ---------- sections (shared by home + sections page): ONE list, so both grids always match ---------- */
/* ---------- sections (shared by home + sections page): ONE list, so both grids always match ---------- */
const SECTIONS=[
['adhkar.html','الأذكار','beads','#c98a2e'],
  ['hadith.html','الأحاديث','scroll','#8b5cf6'],
  ['mushaf.html','القرآن','book','#2eb8a0'],
  ['seerah.html','السيرة','flag','#e5484d'],
  ['fiqh.html','الفقه','shield','#14b8a6'],
  ['adhan.html','الأذان والصلاة','clock','#3b82f6'],
  ['hajj.html','الحج والعمرة','kaaba','#2dd4bf'],
  ['qisas.html','القصص','story','#b45309'],
  ['dua.html','الدعاء','hands','#a855f7'],
  ['taqweem.html','التقويم','cal','#3b82f6'],
  ['send-wird.html','مشاركة الأجر','share','#f97316'],
  ['taaat.html','الإنجاز اليومي','ring','#22d3ee'],
  ['kids.html','الطفل المسلم','smile','#a855f7'],
  ['mawarith.html','حاسبة المواريث','scale','#14b8a6'],
  ['zakat.html','الزكاة والصدقات','heart','#f59e0b'],
  ['khatma.html','مخطط الختمة','bookmark','#22c55e'],
  ['radios.html','إذاعات القرآن','radio','#3b82f6'],
  ['library.html','المكتبة الإسلامية','library','#2dd4bf'],
  ['nafha.html','نفحات اليوم','sun','#fbbf24'],
  ['asma.html','أسماء الله الحسنى','star','#facc15'],
  ['hifz.html','تحفيظ القرآن','mic','#d4af37'],
  ['tasbeeh-zakat.html','المسبحة','beads','#34d399'],
  ['kids-companions.html','الصحبة الصالحة','users','#f472b6'],
  ['azkar.html','الأذكار الشاملة','shield','#a3e635'],
  ['qibla.html','القبلة','compass','#f59e0b']
];
function hexA(h,a){const n=parseInt(h.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}
function gridHtml(){return SECTIONS.map(([h,t,ic,c])=>`<a class="g3" href="${h}"><span class="gic" style="background:${hexA(c,.14)};border-color:${hexA(c,.45)};color:${c}"><svg viewBox="0 0 24 24">${I[ic]||''}</svg></span><b>${t}</b></a>`).join('')}
window.RQ={SECTIONS,hexA,gridHtml,LS,AR,ARD,I,icon,chrome,theme,toggleTheme,fontScale,applyFontScale,prayerTimes,PRAYERS,nextPrayer,fmtTime,hijri,loc,qiblaBearing,
 TAAAT,taaatState,taaatSave,taaatDone,taaatSet,taaatCount,taaatCounter,taaatBump,smartCard,shareText,dayKey,setSw,plainName};
})();

/* Quranic marks (U+0670, U+06D6-06ED) need a font that has them; some phones' UI fonts lack them (boxes).
   Any element holding such marks gets Amiri, which has every mark used in this app. */
(function(){const RE=/[\u0670\u06D6-\u06ED]/,FF="'Amiri','Scheherazade New',serif",SKIP=/^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION)$/;
function fix(){try{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=w.nextNode()){if(!RE.test(n.nodeValue))continue;const p=n.parentElement;if(!p||p.dataset.fontfix||SKIP.test(p.tagName))continue;
  p.dataset.fontfix='1';if(getComputedStyle(p).fontFamily.indexOf('Amiri')<0)p.style.fontFamily=FF}}catch(e){}}
let t=null;const run=()=>{clearTimeout(t);t=setTimeout(fix,60)};
const start=()=>{fix();new MutationObserver(run).observe(document.body,{childList:true,subtree:true,characterData:true})};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();})();
