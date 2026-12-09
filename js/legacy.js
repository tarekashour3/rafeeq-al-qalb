/* رَفِيقُ الْقَلْبِ — legacy.js : شريط علوي وسفلي موحّد للصفحات المُعاد تلوينها */
/* المظهر: تتبع الصفحات القديمة المظهر المختار في التطبيق (نفس مفتاح core.js) */
(function(){const K='rq_theme';
 function apply(){let t=null;try{t=JSON.parse(localStorage.getItem(K)||'null')}catch(e){t=localStorage.getItem(K)}
  const P={dark:['#09110e','#0c1713','#101f19','#162921','#d9b44a','#bfa046','#8c6e1e','rgba(217,180,74,.34)','rgba(217,180,74,.14)','#f3efe4','#c2b9a3','217,180,74'],
   night:['#060b16','#091020','#0d172c','#14223e','#9ec5ff','#7aa4e6','#4c6fa8','rgba(158,197,255,.34)','rgba(158,197,255,.14)','#f2f6ff','#bccce8','158,197,255'],
   warm:['#120c07','#191009','#22170e','#2e1f14','#e5b66c','#c79750','#8f6830','rgba(229,182,108,.36)','rgba(229,182,108,.14)','#f8f0e5','#d1c1ab','229,182,108'],
   light:['#f5f1e6','#efe9da','#fffdf7','#f7f2e6','#6b5314','#5b4710','#4a3a0c','rgba(107,83,20,.38)','rgba(116,90,18,.12)','#231d0c','#5c5544','107,83,20']};
  const v=P[String(t).replace(/"/g,'')]||P.dark; const r=document.documentElement.style;
  r.setProperty('--bg',v[0]); r.setProperty('--bg2',v[1]); r.setProperty('--card',v[2]); r.setProperty('--card2',v[3]);
  r.setProperty('--gold',v[4]); r.setProperty('--gold-soft',v[5]); r.setProperty('--gold-deep',v[6]);
  r.setProperty('--gold-line',v[7]); r.setProperty('--gold-faint',v[8]); r.setProperty('--gold-rgb',v[11]);
  r.setProperty('--ink',v[9]); r.setProperty('--ink-dim',v[10]);
  r.setProperty('--silk-black',v[0]); r.setProperty('--silk-card',v[2]); r.setProperty('--silk-elevated',v[3]);
  r.setProperty('--gold-main',v[4]); r.setProperty('--gold-light',v[4]); r.setProperty('--gold-dark',v[6]);
  r.setProperty('--text-cream',v[9]); r.setProperty('--text-muted',v[10]);
  r.setProperty('--emerald-deep',v[1]); r.setProperty('--emerald-banner',v[3]);
  r.setProperty('--mushaf-bg',v[1]); r.setProperty('--mushaf-frame',v[2]);
  const G={dark:['#133827','#194732','#34a86b','21,115,71','#9fd8b8','#d8a0a0','160,60,60','#0b0b0e'],
   night:['#102038','#16304d','#5d8fc4','40,90,150','#a8d8bd','#e0b0b0','170,80,80','#060b16'],
   warm:['#33280f','#3f3416','#b7a45c','120,100,45','#cfe0b8','#e2b3a8','160,70,60','#14100a'],
   light:['#e6efe4','#d3e6d6','#7fae8e','47,122,85','#14603c','#8a3030','150,50,50','#fdfbf3']}[String(t).replace(/"/g,'')]||['#133827','#194732','#34a86b','21,115,71','#9fd8b8','#d8a0a0','160,60,60','#0b0b0e'];
  r.setProperty('--green-deep',G[0]); r.setProperty('--green-hi',G[1]); r.setProperty('--green-line',G[2]);
  r.setProperty('--green-rgb',G[3]); r.setProperty('--ok-text',G[4]); r.setProperty('--warn-text',G[5]);
  r.setProperty('--warn-rgb',G[6]); r.setProperty('--on-gold',G[7]);
  if(t) document.documentElement.dataset.theme=String(t).replace(/"/g,'');}
 apply();
 window.addEventListener('storage',e=>{if(e.key===K)apply()});
 window.addEventListener('rq:themechange',apply);})();
(function(){
const s=document.currentScript;const title=s.dataset.title||'';const active=s.dataset.active||'sections.html';
const I={home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',book:'<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',ring:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',grid:'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>'};
const nav=[['index.html','الرئيسية','home'],['mushaf.html','المصحف','book'],['taaat.html','الطاعات','ring'],['sections.html','الأقسام','grid'],['settings.html','الإعدادات','gear']];
/* الشريط العلوي: نفس نسخة core.js (عنوان + مظهر + ترس).
   كان هنا جرس التذكيرات وزر الرئيسية، وهما مكرران: الشريط السفلي فيه الرئيسية،
   وصفحة الإعدادات صارت المكان الوحيد للتذكيرات. */
const top=document.createElement('div');top.className='rqtop';
top.innerHTML=(window.RQTB&&RQTB.bar)
  ? RQTB.bar('رَفِيقُ الْقَلْبِ',title,{titleClass:'ttl',btnClass:'rqbtn'})
  : '<div class="ttl">رَفِيقُ الْقَلْبِ<small>'+title+'</small></div><a class="rqbtn" href="settings.html" title="الإعدادات"><svg viewBox="0 0 24 24">'+I.gear+'</svg></a>';
document.body.insertBefore(top,document.body.firstChild);
if(window.RQTB&&RQTB.wire) RQTB.wire(top);
const n=document.createElement('nav');n.className='rqnav';
n.innerHTML=nav.map(x=>`<a href="${x[0]}" class="${x[0]===active?'active':''}"><svg viewBox="0 0 24 24">${I[x[2]]}</svg>${x[1]}</a>`).join('');
document.body.appendChild(n);
})();
window.RQEI=function(e){const P={'☀':'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>','🌅':'<path d="M3 17h18M7 17a5 5 0 0 1 10 0M12 6v3M5 10l1.5 1.5M19 10l-1.5 1.5"/>','🌙':'<path d="M20 12.5A8 8 0 1 1 11.5 4 6.5 6.5 0 0 0 20 12.5Z"/>','🌛':'<path d="M20 12.5A8 8 0 1 1 11.5 4 6.5 6.5 0 0 0 20 12.5Z"/>','🏠':'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>','🕌':'<path d="M4 21V12a8 8 0 0 1 16 0v9M2 21h20M12 4V2"/>','🚶':'<circle cx="12" cy="5" r="2"/><path d="M12 8v6l-3 7M12 14l3 7M9 11l3-2 3 2"/>','🤲':'<path d="M4 11c0 5 3 8 8 8s8-3 8-8M8 11V7M12 11V5M16 11V7"/>'};
const k=String(e).replace(/\ufe0f/g,'');return P[k]?`<svg class="ei" viewBox="0 0 24 24">${P[k]}</svg>`:e};

/* Quranic marks (U+0670, U+06D6-06ED) need a font that has them; the UI fonts on some phones do not (shows boxes).
   Any text node holding such marks gets Amiri, which covers every mark used in this app. */
(function(){const RE=/[\u0670\u06D6-\u06ED]/,FF="'Amiri','Scheherazade New',serif",SKIP=/^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION)$/;
function fix(root){try{const w=document.createTreeWalker(root||document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=w.nextNode()){if(!RE.test(n.nodeValue))continue;const p=n.parentElement;if(!p||p.dataset.qf||SKIP.test(p.tagName))continue;
  p.dataset.qf='1';if(getComputedStyle(p).fontFamily.indexOf('Amiri')<0)p.style.fontFamily=FF}}catch(e){}}
let t=null;const run=()=>{clearTimeout(t);t=setTimeout(()=>fix(),60)};
const start=()=>{fix();new MutationObserver(run).observe(document.body,{childList:true,subtree:true,characterData:true})};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();})();

/* Quranic marks (U+0670, U+06D6-06ED) need a font that has them; some phones' UI fonts lack them (boxes).
   Any element holding such marks gets Amiri, which has every mark used in this app. */
(function(){const RE=/[\u0670\u06D6-\u06ED]/,FF="'Amiri','Scheherazade New',serif",SKIP=/^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION)$/;
function fix(){try{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=w.nextNode()){if(!RE.test(n.nodeValue))continue;const p=n.parentElement;if(!p||p.dataset.fontfix||SKIP.test(p.tagName))continue;
  p.dataset.fontfix='1';if(getComputedStyle(p).fontFamily.indexOf('Amiri')<0)p.style.fontFamily=FF}}catch(e){}}
let t=null;const run=()=>{clearTimeout(t);t=setTimeout(fix,60)};
const start=()=>{fix();new MutationObserver(run).observe(document.body,{childList:true,subtree:true,characterData:true})};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();})();

/* مراسي ثابتة للمشاركة: نفس المنطق في core.js */
(function(){function h(t){let x=5381;const s=String(t||'');for(let i=0;i<s.length;i++)x=((x<<5)+x+s.charCodeAt(i))>>>0;return x.toString(36)}
 window.RQAnchor={id:(p,t)=>p+'-'+h(t),link:id=>location.origin+location.pathname+(id?'#'+id:''),
  reveal:function(){const id=location.hash.slice(1);if(!id)return;const go=function(){const el=document.getElementById(id);if(!el)return;
    setTimeout(function(){el.scrollIntoView({block:'center'});el.classList.add('rq-flash');setTimeout(function(){el.classList.remove('rq-flash')},2800)},250)};
    if(document.readyState==='complete')go();else window.addEventListener('load',go)}};
 window.addEventListener('hashchange',window.RQAnchor.reveal);})();
