/* رَفِيقُ الْقَلْبِ — service worker: يعمل دون إنترنت، ويجلب الأحدث أولًا عند الاتصال */
const CACHE='rafeeq-v151';
const CORE=["./", "manifest.json", "icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-512-maskable.png", "icons/apple-touch-icon-180.png", "icons/favicon-32.png", "icons/favicon-16.png", "css/style.css", "css/fonts.css", "css/legacy.css", "css/mockup.css", "css/audit-fixes.css", "fonts/amiri-400-arabic.woff2", "fonts/amiri-700-arabic.woff2", "fonts/amiri-400-latin.woff2", "fonts/amiri-700-latin.woff2", "fonts/arefruqaa-700-arabic.woff2", "fonts/arefruqaa-700-latin.woff2", "fonts/tajawal-400-arabic.woff2", "fonts/tajawal-700-arabic.woff2", "fonts/tajawal-800-arabic.woff2", "fonts/tajawal-500-arabic.woff2", "js/norm.js", "js/core.js", "js/legacy.js", "js/share.js", "js/back.js", "js/kids.js", "js/feed.js", "js/reciters.js", "js/ayah.js", "js/reminders.js", "js/native-adhan.js", "js/firstrun.js", "js/tilawa-data.js", "js/tilawa.js", "js/rq-cities.js", "js/home-grid.js", "js/mawsim.js", "js/offline.js", "js/sadaqah-jariya.js", "data/adhkar.json", "data/kids.json", "data/nafhat.json", "data/dhikr25.json", "data/dua.json", "data/asma.json", "data/sifat.json", "data/qisas.json", "data/tawba.json", "data/mawsim.json", "data/tafsir-muyassar.json", "data/tafsir-jalalayn.json", "data/radios.json", "adhan.html", "adhkar.html", "asma.html", "azkar.html", "dua.html", "fiqh.html", "hadith.html", "hajj.html", "hifz.html", "index.html", "khatma.html", "kids-wudu.html", "kids-salah.html", "kids-parents.html", "library.html", "maktaba.html", "listen.html", "mushaf.html", "mizkira.html", "nafha.html", "qibla.html", "qisas.html", "radios.html", "offline.html", "sadaqah.html", "sadaqah-jariya.html", "sections.html", "settings.html","send-wird.html","wird.html","seerah.html","taqweem.html","mawarith.html","kids.html","privacy.html", "taaat.html", "mawsim.html", "tawba.html", "tasbeeh-zakat.html", "zakat.html"];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(u).catch(()=>{})))))});
/* أصوات الأذان: تُحفظ في الخلفية بعد التثبيت، فلا يتأخر أول تشغيل بسببها */
const AUDIO=["audio/adhan-default.mp3","audio/adhans/1024.mp3","audio/adhans/1026.mp3","audio/adhans/1027.mp3","audio/adhans/1030.mp3","audio/adhans/4003.mp3","audio/adhans/4005.mp3","audio/adhans/4035.mp3","audio/adhans/alafasy1.mp3","audio/adhans/alafasy2.mp3","audio/adhans/alafasy3.mp3","audio/adhans/zahrani.mp3","audio/adhans/nafees.mp3","audio/adhans/ozcan.mp3","audio/adhans/tobar.mp3","audio/voice/pre-prayer.mp3","audio/voice/iqama-mid.mp3","audio/voice/dhikr/8.mp3","audio/voice/salawat-habib.mp3","audio/voice/dhikr/h1.mp3","audio/voice/dhikr/h2.mp3","audio/voice/dhikr/h3.mp3","audio/voice/dhikr/h4.mp3","audio/voice/dhikr/h5.mp3","audio/voice/dhikr/h6.mp3","audio/voice/dhikr/h7.mp3","audio/voice/dhikr/h8.mp3","audio/voice/dhikr/h9.mp3","audio/voice/dhikr/h10.mp3","audio/voice/dhikr/h11.mp3","audio/voice/dhikr/6.mp3","audio/voice/fajr-tathweeb.mp3"];
function warmAudio(){var i=0;(function next(){if(i>=AUDIO.length)return;var u=AUDIO[i++];caches.open(CACHE).then(c=>c.match(u).then(h=>h||c.add(u).catch(()=>{}))).catch(()=>{}).then(next)})()}
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k.indexOf('rafeeq-tilawa')!==0).map(k=>caches.delete(k)))).then(()=>clients.claim()).then(()=>{warmAudio()})));
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET')return;
  const url=new URL(r.url);
  if(/\.(mp3|m4a|aac)$/.test(url.pathname)){
    if(/^(cdn\.aladhan\.com|dl2\.islamweb\.net)$/.test(url.hostname)){
      e.respondWith(caches.open(CACHE).then(c=>c.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}))));
    }
    return;
  }
  if(url.hostname.includes('radiojar')||url.hostname.includes('api.alquran.cloud'))return;
  const keep=url.origin===location.origin||url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com';
  e.respondWith(fetch(r).then(res=>{if(res.ok&&keep){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res})
    .catch(()=>caches.match(r,{ignoreSearch:true}).then(h=>{
      if(h)return h;
      /* لا نرجع صفحة HTML مكان ملف JS أو JSON أو صوت: كانت الصفحة تستلم HTML
         فتضيع قائمة القراء والتفسير و«استماع» بلا أي رسالة. HTML لطلبات فتح الصفحة فقط. */
      if(r.mode==='navigate')return caches.match('index.html');
      return new Response('',{status:504,statusText:'offline'});
    })));
});
