/* رَفِيقُ الْقَلْبِ — reminders.js v2 : المحرك الكامل للتذكيرات والإشعارات
   أقسام: تذكيرات نصية بالأذكار (٢٥) · إشعارات «اقرأ ولو آية» · تذكيرات صوتية (١١ ذكرًا TTS)
   + نمط التنبيه + ساعات الهدوء + تنبيهات الأذان */
(function(){
"use strict";
const DEFAULTS={
 master:true, pattern:'sound_vibrate',
 quiet:{on:false,from:'23:00',to:'04:00'},
 dhikr:{on:true,every:60,adhkar:null},
 ayah:{on:true,every:60,method:'random'},
 voice:{on:false,every:15,adhkar:[1,2,3,4,5,6,7,8,9,10,11]},
 adhanx:{post:true,after:true},
 smart:{sabah:true,duha:true,masa:true,noom:true,qiyam:true,jumua:true,istijaba:true,siyam:true}
};
/* القائمة النهائية للتذكيرات الصوتية (١١ ذكرًا) كما اعتمدها طارق:
   t = النص كما ورد، c = التصنيف، f = المقطع المسجَّل داخل التطبيق. */
const DHIKR11=[
 {id:1, c:"استغفار", t:"أستغفر الله العظيم وأتوب إليه", f:"audio/voice/dhikr/h1.mp3"},
 {id:2, c:"حمد وشكر", t:"الحمد لله كما ينبغي لجلال وجهه وعظيم سلطانه", f:"audio/voice/dhikr/h2.mp3"},
 {id:3, c:"تكبير", t:"الله أكبر", f:"audio/voice/dhikr/h3.mp3"},
 {id:4, c:"صلاة على النبي ﷺ", t:"اللهم صلِّ على نبينا محمد عدد كل شيء وملء كل شيء", f:"audio/voice/dhikr/h4.mp3"},
 {id:5, c:"صلاة على النبي ﷺ", t:"إنَّ الله وملائكته يصلون على النبيّ يا أيها الذين آمنوا صلوا عليه وسلموا تسليما", f:"audio/voice/dhikr/h5.mp3"},
 {id:6, c:"تسبيح", t:"سبحان الله وبحمده، سبحان الله العظيم", f:"audio/voice/dhikr/h6.mp3"},
 {id:7, c:"آية كريمة", t:"قال تعالى: ﴿فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ﴾", f:"audio/voice/dhikr/h7.mp3"},
 {id:8, c:"تهليل", t:"لا إله إلا الله عدد ما في الأرض والسماء", f:"audio/voice/dhikr/h8.mp3"},
 {id:9, c:"تهليل", t:"لا إله إلا الله وحده لا شريك له", f:"audio/voice/dhikr/h9.mp3"},
 {id:10, c:"تذكير بالصلاة على النبي ﷺ", t:"لا تنس الصلاة على الحبيب المصطفى ﷺ", f:"audio/voice/dhikr/h10.mp3"},
 {id:11, c:"حوقلة", t:"لا حول ولا قوة إلا بالله العلي العظيم", f:"audio/voice/dhikr/h11.mp3"}
];
/* تذكيرات الأوقات الثابتة: كل واحد له مقعد إشعار وأيقونة مستقلين،
   والوقت يُحسب هنا من مواقيت المستخدم ثم يُجدول في أندرويد. */
const SMART_ITEMS=[
 {id:'sabah',time:'06:30',title:'أذكار الصباح',body:'حان وقت أذكار الصباح — حصّن يومك بذكر الله'},
 {id:'duha',time:'09:30',title:'صلاة الضحى',body:'وقت صلاة الضحى — ركعتان تجزئان صدقة عن مفاصلك'},
 {id:'masa',time:'16:45',title:'أذكار المساء',body:'حان وقت أذكار المساء — اختم نهارك بالذكر'},
 {id:'noom',time:'22:30',title:'أذكار النوم وسورة الملك',body:'حصنك قبل النوم: أذكار النوم وسورة الملك'},
 {id:'qiyam',third:true,title:'قيام الليل والتهجد',body:'دخل الثلث الأخير من الليل — وقت النزول الإلهي واستجابة الدعاء'},
 {id:'jumua',time:'09:00',days:[5],title:'سنن الجمعة وسورة الكهف',body:'قراءة الكهف، الغسل، التبكير، والإكثار من الصلاة على النبي ﷺ'},
 {id:'istijaba',rel:'maghrib',offset:-60,days:[5],title:'ساعة الاستجابة يوم الجمعة',body:'آخر ساعة قبل المغرب — أكثر من الدعاء فهي ساعة إجابة'},
 {id:'siyam',rel:'maghrib',days:[0,3],title:'تذكير صيام الإثنين والخميس',body:'غداً صوم مستحب — لا تنسَ نية الصيام'}
];
/* اسم قصير ورمز وصفحة لكل تذكير ذكي: يستخدمها الإشعار في التطبيق
   ليعرض الصف كما في المرجع، وليفتح صفحته عند الضغط. */
const SMETA={
 sabah:{n:'أذكار الصباح',e:'\u2600\ufe0f',d:'حصّن يومك',pg:'adhkar.html#morning'},
 duha:{n:'صلاة الضحى',e:'\u2600\ufe0f',d:'ركعتان تجزئان',pg:'index.html'},
 masa:{n:'أذكار المساء',e:'🌙',d:'اختم نهارك بالذكر',pg:'adhkar.html#evening'},
 noom:{n:'أذكار النوم',e:'🌙',d:'حصنك قبل النوم',pg:'adhkar.html#sleep'},
 qiyam:{n:'قيام الليل',e:'🌌',d:'الثلث الأخير',pg:'dua.html'},
 jumua:{n:'سنن الجمعة',e:'🕌',d:'الكهف والصلاة على النبي',pg:'mushaf.html'},
 istijaba:{n:'ساعة الاستجابة',e:'\u23f0',d:'آخر ساعة قبل المغرب',pg:'dua.html'},
 siyam:{n:'صيام الغد',e:'🌿',d:'الإثنين والخميس والبيض',pg:'taqweem.html'}
};
function smartPlan(c){
 const out=[];
 if(!c.smart) return out;
 const now=Date.now();
 const base=new Date(); base.setHours(0,0,0,0);
 for(let d=0;d<14;d++){
  const day=new Date(base.getTime()+d*86400000);
  let pt=null, ptOk=false;
  /* الأيام البيض: تنبيه مساء اليوم السابق لها (١٢ و١٣ و١٤ هجريًا) */
  if(c.smart.siyam){
   let hd=0; try{hd=parseInt(new Intl.DateTimeFormat("en-u-ca-islamic-umalqura",{day:"numeric"}).format(day),10)||0}catch(e){}
   if(hd===12||hd===13||hd===14){
    let ptm=null; try{ptm=RQ.prayerTimes(day)}catch(e){}
    if(ptm&&typeof ptm.maghrib==="number"){
     const atW=day.getTime()+Math.round(ptm.maghrib*3600000);
     if(atW>now+60000) out.push({id:'siyam',t:atW,title:'الأيام البيض',body:'غداً من الأيام البيض (١٣، ١٤، ١٥ هجرياً) — تُسنّ صيامتها',n:'الأيام البيض',e:'🌕',d:'صيام البيض',pg:'taqweem.html'});
    }
   }
  }
  for(const s of SMART_ITEMS){
   if(!c.smart[s.id]) continue;
   if(s.days&&s.days.indexOf(day.getDay())<0) continue;
   let at;
   if(s.third){
    /* الثلث الأخير: من مغرب هذه الليلة إلى فجر اليوم التالي، نقسمه ثلاثًا.
       يتحرك مع الفصول، فيُحسب لكل ليلة من مواقيت المستخدم نفسه. */
    let pt1=null, pt2=null;
    const nx=new Date(day.getTime()+86400000);
    try{pt1=RQ.prayerTimes(day)}catch(e){}
    try{pt2=RQ.prayerTimes(nx)}catch(e){}
    if(!pt1||!pt2||typeof pt1.maghrib!=='number'||typeof pt2.fajr!=='number') continue;
    const mag=day.getTime()+Math.round(pt1.maghrib*3600000);
    const faj=nx.getTime()+Math.round(pt2.fajr*3600000);
    if(!(faj>mag)) continue;
    at=mag+Math.round((faj-mag)*2/3);
   } else if(s.rel){
    if(!ptOk){try{pt=RQ.prayerTimes(day);ptOk=true}catch(e){ptOk=false}}
    if(!pt||typeof pt[s.rel]!=='number') continue;
    at=day.getTime()+Math.round(pt[s.rel]*3600000)+(s.offset||0)*60000;
   } else {
    const p=s.time.split(':');
    at=day.getTime()+(+p[0])*3600000+(+p[1])*60000;
   }
   if(at<=now+60000) continue;
   const M=SMETA[s.id]||{};
   out.push({id:s.id,t:at,title:s.title,body:s.body,n:M.n||s.title,e:M.e||'',d:M.d||'',pg:M.pg||''});
  }
 }
 return out;
}
function cfg(){
 const raw=RQ.LS('reminders2');
 if(!raw) return JSON.parse(JSON.stringify(DEFAULTS));
 const m=Object.assign({},DEFAULTS,raw);
 /* دمج عميق للفروع: الدمج السطحي كان يستبدل {on,every} بكائن ناقص،
    فيبقى every غير معرّف أو صفرًا. */
 m.quiet=Object.assign({},DEFAULTS.quiet,raw.quiet||{});
 m.smart=Object.assign({},DEFAULTS.smart,raw.smart||{});
 m.dhikr=Object.assign({},DEFAULTS.dhikr,raw.dhikr||{});
 m.ayah=Object.assign({},DEFAULTS.ayah,raw.ayah||{});
 m.voice=Object.assign({},DEFAULTS.voice,raw.voice||{});
 m.adhanx=Object.assign({},DEFAULTS.adhanx,raw.adhanx||{});
 /* صفر أو ناقص = قيمة تالفة، نرجّعها للافتراضي. لا نغيّر أي فاصل صحيح. */
 const heal=(o,k,def)=>{ if(!(Number(o[k])>=1)) o[k]=def; };
 heal(m.dhikr,'every',DEFAULTS.dhikr.every);
 heal(m.ayah,'every',DEFAULTS.ayah.every);
 heal(m.voice,'every',DEFAULTS.voice.every);
 return m;
}
/* نكتب القيمة المشفاة مرة واحدة، فلا يبقى صفر في المخزن. */
(function healStore(){
 try{
  const raw=RQ.LS('reminders2'); if(!raw) return;
  const c=cfg(); let dirty=false;
  const chk=(a,b,k)=>{ if(a&&b&&a[k]!==b[k]){ a[k]=b[k]; dirty=true; } };
  if(!raw.dhikr) { raw.dhikr={on:DEFAULTS.dhikr.on,every:DEFAULTS.dhikr.every}; dirty=true; }
  if(!raw.ayah) { raw.ayah={on:DEFAULTS.ayah.on,every:DEFAULTS.ayah.every,method:DEFAULTS.ayah.method}; dirty=true; }
  if(!raw.voice) { raw.voice={on:DEFAULTS.voice.on,every:DEFAULTS.voice.every,adhkar:DEFAULTS.voice.adhkar}; dirty=true; }
  if(raw.dhikr) chk(raw.dhikr,c.dhikr,'every');
  if(raw.ayah) chk(raw.ayah,c.ayah,'every');
  if(raw.voice) chk(raw.voice,c.voice,'every');
  if(dirty) RQ.LS('reminders2',raw);
 }catch(e){}
})();
/* التذكير الصوتي: الافتراضي ١٥ دقيقة بطلب طارق. ترقية مرة واحدة: من كان على ١٠ ينتقل إلى ١٥. */
(function migrateVoice15(){
 try{
  const raw=RQ.LS('reminders2'); if(!raw||raw.voice15===1) return;
  if(raw.voice&&raw.voice.every===10) raw.voice.every=15;
  raw.voice15=1; RQ.LS('reminders2',raw);
 }catch(e){}
})();
/* ساعات الهدوء كانت مفتوحة افتراضيًا في النسخ الأولى. نغلقها مرة واحدة فقط،
   ولمن لم يغيّر نطاقها بنفسه، ثم نضع علامة حتى لا تتكرر مع اختياره لاحقًا. */
(function migrateQuiet(){
 try{
  const c=RQ.LS('reminders2'); if(!c||c.qv) return;
  if(c.quiet&&c.quiet.on&&c.quiet.from==='23:00'&&c.quiet.to==='04:00') c.quiet.on=false;
  c.qv=2; RQ.LS('reminders2',c);
 }catch(e){}
})();
function save(c){RQ.LS('reminders2',c);try{pushNative()}catch(e){}}
/* مفتاح رئيسي واحد لا اثنان: صفحة الإعدادات تكتب rq_reminders2، وصفحة الإشعارات
   تكتب sakinaReminders، فكانا يفترقان فيُطفئ أحدهما كل التذكيرات بلا أن يظهر
   ذلك في الصفحة الأخرى. نوحّدهما مرة واحدة (mm)، وبعدها أي تغيير يكتب في الاثنين. */
(function migMaster(){
 try{
  const c=RQ.LS('reminders2')||{};
  if(c.mm===1) return;
  /* المفتاح كان يبدأ مغلقًا في بناء قديم، وكل تعديل يكتب الحالة كاملة،
     فكان يُطفئ كل التذكيرات بلا قصد. نفتحها مرة واحدة ثم يحكم اختياره. */
  c.master=true; c.mm=1; RQ.LS('reminders2',c);
 }catch(e){}
})();
function masterSet(v){
 const on=!!v;
 const c=cfg(); c.master=on; c.mm=1; c.fold1=1; LS('reminders2',c);
 try{pushNative()}catch(e){}
 return on;
}
let DLIST=null, Q=null, rot={dhikr:-1,voice:-1};
/* اختيار المستخدم من القائمة: مصفوفة فارغة = ألغى الكل بقصد، فلا نذكّره بشيء.
   ومصفوفة قديمة لا تطابق أرقام الأذكار الحالية = نرجع للكل بدل الصمت التام. */
function chosen(sel){
 const all=DLIST?DLIST.map(x=>x.id):[];
 const explicit=Array.isArray(sel);
 const ids=explicit?sel:all;
 const pool=(DLIST||[]).filter(x=>ids.includes(x.id));
 if(pool.length) return pool;
 if(explicit&&ids.length===0) return [];      /* إلغاء الكل: لا شيء */
 return (DLIST||[]).slice();                  /* أرقام قديمة: الكل */
}
/* صفحة الإعدادات لا تحمّل core.js، فلا يوجد RQ. بدائل آمنة حتى تُبنى الخطة وتُدفع. */
function AR(n){ try{ if(window.RQ&&RQ.AR) return window.RQ.AR(n); }catch(e){}
 var d='٠١٢٣٤٥٦٧٨٩'; return String(n).replace(/[0-9]/g,function(c){return d[+c]}); }
function PN(s){ try{ if(window.RQ&&RQ.plainName) return window.RQ.plainName(s); }catch(e){}
 return String(s||'').replace(/^سُورَةُ\s*/,''); }
function LS(k,v){ try{ if(window.RQ&&RQ.LS) return RQ.LS(k,v); }catch(e){}
 try{ if(v===undefined){ var r=localStorage.getItem(k); return r?JSON.parse(r):null; }
  localStorage.setItem(k,JSON.stringify(v)); return v; }catch(_){ return null; } }
let NATIVE=false;   /* true بعد أن يجدول التطبيق التذكيرات بمنبّهات نظام */

function inQuiet(){
 const q=cfg().quiet; if(!q.on) return false;
 const now=new Date(); const cur=now.getHours()*60+now.getMinutes();
 const [fh,fm]=q.from.split(':').map(Number), [th,tm]=q.to.split(':').map(Number);
 const f=fh*60+fm, t=th*60+tm;
 return f<=t ? (cur>=f&&cur<t) : (cur>=f||cur<t);
}
function feedback(){
 const p=cfg().pattern;
 if(p==='sound'||p==='sound_vibrate') beep();
 if((p==='vibrate'||p==='sound_vibrate')&&navigator.vibrate) navigator.vibrate(120);
}
function beep(){try{
 const ctx=new (window.AudioContext||window.webkitAudioContext)();
 const o=ctx.createOscillator(), g=ctx.createGain();
 o.type='sine'; o.frequency.value=880; g.gain.setValueAtTime(.001,ctx.currentTime);
 g.gain.exponentialRampToValueAtTime(.15,ctx.currentTime+.02);
 g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.8);
 o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime+.9);
}catch(e){}}
function toast(html,link){
 let el=document.querySelector('.toast');
 if(!el){el=document.createElement('div');el.className='toast';document.body.appendChild(el)}
 el.innerHTML=html+(link?`<div style="margin-top:6px"><a class="chip" href="${link}" style="display:inline-block">افتح</a></div>`:'');
 el.classList.add('show');
 clearTimeout(el._t); el._t=setTimeout(()=>el.classList.remove('show'),9000);
}
function subEvery(m){
 if(!m||m<1) return '';
 if(m>=1440) return 'كل يوم';
 if(m===60) return 'كل ساعة';
 if(m===120) return 'كل ساعتين';
 return 'كل '+AR(m)+' دقيقة';
}
/* فاصل ثلاث دقائق بين أي تذكيرين: المتأخر يُترك لدورته القادمة
   بدل أن يصل فوق الإشعار السابق. */
function gapBusy(){
 const GAP=3*60000;
 let lastN=0; try{lastN=parseInt(localStorage.getItem('rq_lastNotify')||'0',10)||0}catch(e){}
 return (Date.now()-lastN) < GAP;
}
function notify(title,body,sub){
 try{localStorage.setItem('rq_lastNotify',String(Date.now()))}catch(e){}
 const line=sub?('\n'+sub):'';
 if('Notification' in window && Notification.permission==='granted'){
  try{new Notification(title,{body:body+line});return}catch(e){}
 }
 /* في المتصفح دون إذن إشعارات: نعرض التنبيه على الصفحة ونطلب الإذن بدل الصمت */
 try{toast('<b style="color:var(--gold)">'+title+'</b><br><span class="quran-text" style="font-size:1.05em">'+body+'</span>'+(sub?'<br><span class="faint">'+sub+'</span>':''),'settings.html#reminders')}catch(e){}
 try{if('Notification' in window && Notification.permission==='default')Notification.requestPermission()}catch(e){}
}
function alertMode(){const p=cfg().pattern||'sound_vibrate';return p==='sound'?'sound':(p==='vibrate'?'vibrate':(p==='silent'?'silent':'both'))}
/* سبب امتناع التذكير — يُقال صراحة بدل أن يُبتلع. زر «تجربة» كان لا يقول شيئًا
   لأن كل بوابة هنا كانت return صامتًا. */
function whyOff(kind){
 const c=cfg();
 if(!c.master) return '«التذكيرات العامة» متوقفة — شغّلها من أعلى الصفحة';
 if(kind==='ayah'){ if(!c.ayah.on) return '«اقرأ ولو آية» متوقف — شغّله'; if(!Q) return 'ملف القرآن لم يُحمَّل بعد — أعد فتح الصفحة'; }
 else { if(!c.dhikr.on) return '«ذِكر على الشاشة» متوقف — شغّله'; if(!DLIST) return 'قائمة الأذكار لم تُحمَّل بعد — أعد فتح الصفحة'; }
 return '';
}
function sysState(){
 const st={armed:0,at:0,err:''};
 try{ const r=JSON.parse(localStorage.getItem('rq_planLast')||'null');
      if(r){ st.armed=r.armed||0; st.at=r.at||0; st.err=r.err||''; } }catch(e){}
 return st;
}
/* زر التجربة: يُرسل إشعار نظام حقيقيًا عبر الطبقة الأصلية، ويقول لماذا لم يصل
   إن لم يصل. كان يعرض تنبيه الصفحة فقط، وفي أندرويد لا يوجد Notification في
   صفحة الويب أصلًا، فكان «تجربة» لا يجرّب المسار الذي يصل إليه التذكير فعلًا. */
function testNative(title,body,type,emoji){
 const P=nativePlugin();
 if(!P||!P.notify){
  toast('<b style="color:var(--gold)">تنبيه الصفحة فقط</b><br><span class="faint">إشعارات النظام تعمل داخل التطبيق</span>','settings.html#reminders');
  return false;
 }
 try{
  P.notify({title:title,body:body,type:type||'dhikr',emoji:emoji||'📿'})
   .then(function(){ toast('<b style="color:var(--gold)">أُرسل إشعار تجريبي من النظام</b><br><span class="faint">إن لم يظهر في شريط الإشعارات فالإشعارات ممنوعة من إعدادات الهاتف</span>','settings.html#reminders'); })
   .catch(function(e){ toast('<b style="color:var(--gold)">تعذّر إرسال الإشعار</b><br><span class="faint">'+String((e&&(e.message||e.error))||e).slice(0,90)+'</span>','settings.html#reminders'); });
 }catch(e){
  toast('<b style="color:var(--gold)">تعذّر إرسال الإشعار</b><br><span class="faint">'+String(e&&e.message||e).slice(0,90)+'</span>','settings.html#reminders');
  return false;
 }
 return true;
}
function testNow(kind){
 const why=whyOff(kind);
 if(why){ toast('<b style="color:var(--gold)">لم يُرسل شيء</b><br>'+why,''); return; }
 const txt = kind==='ayah'
   ? '﴿فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ﴾ — إشعار تجريبي'
   : 'سبحان الله وبحمده، سبحان الله العظيم — إشعار تجريبي';
 if(!testNative('رَفِيقُ الْقَلْبِ · تجربة',txt,(kind==='ayah'?'ayah':'dhikr'),(kind==='ayah'?'📖':'📿'))){
  if(kind==='ayah') fireAyah(true); else fireDhikr(true);
 }
}
/* --- تذكير نصي بذكر --- */
function fireDhikr(manual){
 const c=cfg();
 if(!c.master||!c.dhikr.on||!DLIST){ if(manual){const w=whyOff('dhikr'); if(w) toast('<b style="color:var(--gold)">لم يصل التذكير</b><br>'+w,'')} return; }
 if(!manual&&gapBusy()) return;
 const pool=chosen(c.dhikr.adhkar);
 /* «إلغاء الكل» يعني لا تذكير، لا «ذكّره بكل الأذكار» */
 if(!pool.length){ if(manual) toast('<b style="color:var(--gold)">لم يصل التذكير</b><br>كل الأذكار ملغاة في القائمة — فعّل ذكرًا واحدًا على الأقل',''); return; }
 rot.dhikr=(rot.dhikr+1)%pool.length;
 const d=pool[rot.dhikr], txt=d.t.replace(/<[^>]+>/g,'');
 RQ.taaatBump('dhikr_reminders');
 if((d.c||'').indexOf('صلاة على النبي')!==-1){RQ.taaatBump('salawat'); if(RQ.taaatCounter('salawat')>=100)RQ.taaatSet('salawat',1)}
 const sub=(d.c||'ذكر')+' · اليوم '+AR(RQ.taaatCounter('dhikr_reminders'));
 toast('<b style="color:var(--gold)">رَفِيقُ الْقَلْبِ · ذِكر</b><br><span class="quran-text" style="font-size:1.05em">'+txt+'</span><br><span class="faint">'+sub+'</span>','adhkar.html#tasbeeh');
 notify('ذِكرٌ وَتَسْبِيح',txt+' — '+sub);
 feedback();
}
/* --- اقرأ ولو آية --- */
function shortAyahs(){
 if(!Q) return [];
 const out=[];
 for(const s of Q.surahs) for(const a of s.ayahs){
  const clean=a.t.replace(/\s+/g,' ').trim();
  if(clean.length>=20&&clean.length<=110) out.push({t:a.t,s:s.n,name:s.name,a:a.a,p:a.p});
 }
 return out;
}
function fireAyah(manual){
 const c=cfg();
 if(!c.master||!c.ayah.on||!Q){ if(manual){const w=whyOff('ayah'); if(w) toast('<b style="color:var(--gold)">لم يصل التذكير</b><br>'+w,'')} return; }
 if(!manual&&gapBusy()) return;
 const pool=shortAyahs(); if(!pool.length) return;
 let pick;
 if(c.ayah.method==='wird'){
  const k=LS('khatma'); const page=k?(k.read||[]).length+1:1;
  pick=pool.find(x=>x.p===page)||pool[0];
 } else { pick=pool[Math.floor(Math.random()*pool.length)]; }
 const ref=PN(pick.name)+' · آية '+AR(pick.a);
 toast('<b style="color:var(--gold)">رَفِيقُ الْقَلْبِ · اقرأ ولو آية</b><br><span class="quran-text" style="font-size:1.1em">﴿'+pick.t+'﴾</span><br><span class="faint">'+ref+'</span>','mushaf.html#p'+pick.p);
 notify('اقرأ ولو آية','﴿'+pick.t+'﴾ — '+ref);
 feedback();
}
/* --- تذكير صوتي (TTS) --- */
function fireVoice(){
 const c=cfg(); if(!c.master||!c.voice.on||!DLIST) return;
 if(gapBusy()) return;
 const pool=chosen(c.voice.adhkar); if(!pool.length) return;
 rot.voice=(rot.voice+1)%pool.length;
 speak(pool[rot.voice].t, pool[rot.voice].f || "");
}
function speak(txt,file){
 const plain=txt.replace(/<[^>]+>/g,'');
 /* الملف المحفوظ داخل التطبيق أولًا، ثم محرك النطق في أندرويد */
 try{const P=nativePlugin();if(P&&P.playVoice){P.playVoice({file:file||'',text:plain});return}}catch(e){}
 try{const P=nativePlugin();if(P&&P.speak){P.speak({text:plain});return}}catch(e){}
 try{
  const u=new SpeechSynthesisUtterance(plain);
  u.lang='ar-EG'; u.rate=.9;
  const v=speechSynthesis.getVoices().find(v=>v.lang&&v.lang.startsWith('ar'));
  if(v)u.voice=v;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
 }catch(e){}
}
/* --- تنبيه الأذان --- */
let lastAdhan='';
function checkAdhan(){
 /* «لم يفتح الإعدادات» ليس «متوقف»: الاختبار القديم كان يخرج لمن لم يلمس
    المفتاح أبدًا فلا يُنبّه للأذان إطلاقًا. الصريح فقط يُوقف. */
 if(RQ.LS('adhan_alerts')===false) return;
 const t=RQ.prayerTimes(); const now=new Date();
 const cur=now.getHours()+now.getMinutes()/60;
 for(const [k,n] of RQ.PRAYERS){
  if(k==='sunrise')continue;
  if(Math.abs(t[k]-cur)<0.008&&lastAdhan!==k+RQ.dayKey()){
   lastAdhan=k+RQ.dayKey();
   RQ.LS('postadhan',{p:k,at:Date.now(),sent:0});
   /* في التطبيق منبّه النظام هو الذي يعلن الأذان ويشغّل صوته،
      فلا نضيف إشعارًا ثانيًا صامتًا فوقه */
   let nat=false; try{ nat=!!(window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.RqAdhan); }catch(e){}
   if(nat) continue;
   toast('<b style="color:var(--gold)">حان الآن وقت صلاة '+n+'</b>','taaat.html');
   notify('الأذان','حان الآن وقت صلاة '+n);
   feedback();
  }
 }
}
/* --- رسالة ما بعد الأذان وذكر ما بعد الصلاة --- */
const POST_ADHAN_DUA='«اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ» — رواه البخاري ٦١٤';
function firePostAdhan(){
 toast('<b style="color:var(--gold)">رَفِيقُ الْقَلْبِ · بعد الأذان</b><br>'+POST_ADHAN_DUA,'dua.html');
 notify('دعاء بعد الأذان',POST_ADHAN_DUA,'بعد دقيقتين من الأذان');
 feedback();
}
function fireAfterPrayer(){
 toast('<b style="color:var(--gold)">رَفِيقُ الْقَلْبِ · ذكر بعد الصلاة</b><br>أذكار ما بعد الصلاة بانتظارك','adhkar.html#after_prayer');
 notify('أذكار بعد الصلاة','أذكار ما بعد الصلاة بانتظارك','بعد ٢٠ دقيقة من الأذان');
 feedback();
}
/* أطوال أصوات الأذان بالثواني (من ملفات المؤذنين نفسها). كان «دعاء بعد الأذان»
   يُطلق على دقيقتين ثابتتين من بداية الأذان، فيوصل والإمام ما زال يؤذّن:
   العفاسي ٢٤٢ ثانية. نأخذ طول المؤذن المختار + ٥ ثوانٍ بعده، وبحد أدنى دقيقتان
   لو الأذان متوقف أو صامت. */
/* المدد مقيسة من ملفات المؤذنين نفسها (ffprobe). المفاتيح الرقمية أسماء الملفات القديمة،
   وأسماء المؤذنين في القائمة الحالية مربوطة بملفها: عبد الباسط 1026، مكة 4003، المدينة 4005،
   شعيشع 1024، رفعت 1027، الحصري 1030، إسماعيل 4035. */
const ADHAN_SEC={1024:236,1026:200,1027:203,1030:127,4003:246,4005:281,4035:184,
  alafasy1:242,alafasy2:257,alafasy3:215,nafees:213,ozcan:237,tobar:264,zahrani:131,
  abdulbasit:200,makkah:246,madinah:281,shuaisha:236,refaat:203,husary:127,ismail:184};
function postAdhanMs(){
 /* المؤذن المختار محفوظ في إعدادات الأذان (sakinaAdhanV2) لا في إعدادات التذكير،
    فكان الدعاء ينتظر طول أذان العفاسي دائمًا مهما اخترت مؤذنًا أقصر أو أطول. */
 try{
  const c=cfg()||{}; let key=c.muezzin||'';
  if(!key){ try{ key=(JSON.parse(localStorage.getItem('sakinaAdhanV2')||'{}')||{}).muezzin||''; }catch(e){} }
  const s=ADHAN_SEC[key||'alafasy1']||0; return (s>0?s+5:120)*1000;
 }catch(e){ return 120000 }
}
function checkPostAdhan(){
 /* في التطبيق سلسلة ما بعد الأذان وما بعد الصلاة تعمل من منبّهات النظام،
    فلا نكرّرها من الصفحة */
 try{ const P=nativePlugin(); if(P&&P.reminders) return; }catch(e){}
 const m=RQ.LS('postadhan'); if(!m||!m.at) return;
 const age=Date.now()-m.at; const x=cfg().adhanx||{post:true,after:true};
 if(!(m.sent&1)&&age>=postAdhanMs()&&x.post){m.sent|=1;RQ.LS('postadhan',m);firePostAdhan()}
 if(!(m.sent&2)&&age>=20*60000&&x.after){m.sent|=2;RQ.LS('postadhan',m);fireAfterPrayer()}
 if((m.sent&3)===3||age>45*60000)RQ.LS('postadhan',null);
}
function due(key,minutes){
 const last=RQ.LS('rem_'+key)||0, now=Date.now();
 if(now-last>=minutes*60000){RQ.LS('rem_'+key,now);return true}
 return false;
}
/* --- الجدولة الأصلية داخل التطبيق: الأذكار و«اقرأ» تعمل والتطبيق مغلق ---
   نفس المحتوى ونفس الفواصل، لكن المنبّه يضربه نظام أندرويد (AlarmManager)
   بدل مؤقّت الصفحة، ويُعاد جدولته بعد إعادة تشغيل الجهاز. */
function nativePlugin(){
 try{return (window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.RqAdhan)||null}catch(e){return null}
}
function dhikrPool(c){
 if(!DLIST) return [];
 const pool=chosen(c.dhikr.adhkar);
 return pool.map(d=>({
  t:'ذِكرٌ وَتَسْبِيح',
  /* الإشعار يعرض الذكر نفسه فقط، بلا سطر «كل كذا دقيقة» */
  s:'',
  e:'📿',
  pg:'adhkar.html#tasbeeh',
  b:d.t.replace(/<[^>]+>/g,'')+' — '+(d.c||'ذكر')
 }));
}
/* التذكير الصوتي: نفس المقاطع المدمجة اللي بتشتغل في الصفحة، بتروح للمنبّه
   الأصلي مع ملفها، فيشغّلها والتطبيق مقفول. */
function voicePool(c){
 if(!DLIST) return [];
 const vc=c.voice||{};
 const pool=chosen(vc.adhkar);
 return pool.map(d=>({
  t:'ذِكرٌ مَسموع',
  s:'',
  e:'\u{1F50A}',
  d:'تذكير صوتي بذكر الله',
  pg:'settings.html',
  n:(d.c||'ذكر'),
  b:d.t.replace(/<[^>]+>/g,''),
  f:d.f||''
 }));
}
function ayahItem(p,sub){
 const ref=PN(p.name)+' · آية '+AR(p.a);
 return {t:'اقرأ ولو آية', s:sub||'', e:'📖', d:'آية اليوم', pg:'mushaf.html', b:'﴿'+p.t+'﴾ — '+ref};
}
function ayahPool(c,n){
 if(!Q) return [];
 const pool=shortAyahs(); if(!pool.length) return [];
 const out=[], N=Math.min(n,pool.length);
 const per='';
 if(c.ayah.method==='wird'){
  const k=LS('khatma'); const page=k?(k.read||[]).length+1:1;
  const one=pool.find(x=>x.p===page)||pool[0];
  for(let i=0;i<N;i++) out.push(ayahItem(one,per));
 } else {
  for(let i=0;i<N;i++) out.push(ayahItem(pool[Math.floor(Math.random()*pool.length)],per));
 }
 return out;
}
/* مخزن واحد للتذكيرات. كان للمحرك القديم مخزن ثانٍ (sakinaReminders) يكتبه
   المحرك الآخر، فكان مفتاحٌ في صفحة يقرّر ما تراه صفحة أخرى. نطوي القديم في
   الجديد مرة واحدة حتى لا تضيع أي قيمة اختارها المستخدم، ثم لا نقرأه أبدًا. */
(function foldOldStore(){
 try{
  const c=RQ.LS('reminders2')||{};
  if(c.fold1===1) return;
  let o=null; try{o=JSON.parse(localStorage.getItem('sakinaReminders')||'null')}catch(e){}
  if(o&&typeof o==='object'){
   if(c.master===undefined && typeof o.on==='boolean') c.master=o.on;
   c.dhikr=Object.assign({},c.dhikr);
   if(c.dhikr.on===undefined && typeof o.dhikrOn==='boolean') c.dhikr.on=o.dhikrOn;
   if(c.dhikr.every===undefined && typeof o.every==='number' && o.every>0) c.dhikr.every=o.every;
   c.ayah=Object.assign({},c.ayah);
   if(c.ayah.on===undefined && typeof o.ayahOn==='boolean') c.ayah.on=o.ayahOn;
   if(c.ayah.method===undefined && typeof o.ayahMode==='string') c.ayah.method=o.ayahMode;
   if(c.quiet===undefined && typeof o.quietOn==='boolean') c.quiet={on:!!o.quietOn,from:o.quietFrom||'22:00',to:o.quietTo||'06:00'};
   if(c.pattern===undefined && typeof o.style==='string') c.pattern=o.style;
   if(c.smart===undefined && o.smart && typeof o.smart==='object') c.smart=o.smart;
   c.adhanx=Object.assign({},c.adhanx);
   if(c.adhanx.post===undefined && typeof o.afterAdhanOn==='boolean') c.adhanx.post=o.afterAdhanOn;
   if(c.adhanx.after===undefined && typeof o.afterPrayerOn==='boolean') c.adhanx.after=o.afterPrayerOn;
   if(typeof o.salawatOn==='boolean') c.voice=Object.assign({},c.voice,{on:!!o.salawatOn});
  }
  c.fold1=1; RQ.LS('reminders2',c);
 }catch(e){}
})();
function safeCfg(){
 /* صفحة الإعدادات لا تحمّل core.js، فلا يوجد RQ. نبني افتراضًا آمنًا بدل أن يفشل الدفع. */
 try{ return cfg(); }catch(e){
  return {master:true,pattern:'sound_vibrate',
   dhikr:{on:true,every:60},ayah:{on:true,every:60},
   memo:{on:false,every:1440},
   quiet:{on:false,from:"22:00",to:"06:00"},smart:{},
   adhanx:{post:true,after:true}};
 }
}
function pushNative(){
 const P=nativePlugin(); if(!P||!P.reminders) return;
 const c=safeCfg();
 /* مخزن واحد ومفتاح رئيسي واحد: لا شيء يُقرأ من مكان آخر */
 const master = !!c.master;
 /* فاصل كل عائلة من إعدادها هي: «اقرأ ولو آية» كان يأخذ فاصل «ذكر على الشاشة»،
    فيبقى ضبطه (٥ دقائق مثلًا) بلا أثر داخل التطبيق. */
 const every = (c.dhikr && c.dhikr.every>0) ? c.dhikr.every : 60;
 const ayahEvery = (c.ayah && c.ayah.every>0) ? c.ayah.every : 60;
 const dOn = !!(c.dhikr && c.dhikr.on);
 const aOn = !!(c.ayah && c.ayah.on);
 const quiet = c.quiet;
 const smart = c.smart;
 const cc = c;
 const m=c.memo||{};
 const x=c.adhanx||{post:true,after:true};
 const post = x.post!==false;
 const after = x.after!==false;
 let ayahPart={on:!!(master&&aOn),every:ayahEvery,pool:ayahPool(c,40)};
 if(!ayahPart.pool.length){
  /* quran.json لم يصل بعد: لا نرسل خطة بمخزون آيات فارغ فتلغي منبّهات الآية */
  try{ const prev=JSON.parse(localStorage.getItem("rq_planPrev")||"null");
       if(prev&&prev.ayah&&prev.ayah.pool&&prev.ayah.pool.length) ayahPart=prev.ayah; }catch(e){}
 }
 const prevPlan=(function(){ try{ return JSON.parse(localStorage.getItem("rq_planPrev")||"null"); }catch(e){ return null; } })();
 let memoPart={on:!!m.on,every:m.every||1440,pool:[{t:'المذكرة',s:'',e:'📝',d:'مذكرة اليوم',pg:'mizkira.html',b:'افتح المذكرة'}]};
 if(window.__rqPlanOnly && prevPlan && prevPlan.memo) memoPart=prevPlan.memo;
 const dPool=dhikrPool(c), vPool=voicePool(c);
 const plan={extra:{post:post,after:after},
             /* مخزون فاضٍ = المستخدم ألغى الكل، فنُطفئ العائلة بدل ما المنبّه
                يعرض ذكرًا عامًا من عنده */
             dhikr:{on:!!(master&&dOn&&dPool.length),every:every,pool:dPool},
             ayah:ayahPart,
             memo:(master?memoPart:{on:false,every:1440,pool:[]}),
             voice:{on:!!(master&&c.voice&&c.voice.on&&vPool.length),every:(c.voice&&c.voice.every>0?c.voice.every:15),pool:vPool},
             smart:(master?smartPlan(cc):[]),
             quiet:quiet};
 try{
  P.reminders({plan:JSON.stringify(plan),alert:(function(){try{return alertMode()}catch(e){return 'both'}})()})
   .then(function(r){ NATIVE=true;
     try{ localStorage.setItem("rq_planPrev", JSON.stringify(plan)); }catch(e){}
     try{ localStorage.setItem("rq_planLast", JSON.stringify({at:Date.now(),armed:(r&&r.armed)||0,err:""})); }catch(e){}
   })
   .catch(function(e){ NATIVE=false;
     try{ localStorage.setItem("rq_planLast", JSON.stringify({at:Date.now(),armed:0,err:String((e&&(e.message||e.error))||e).slice(0,120)})); }catch(_){}
   });
 }catch(e){
  try{ localStorage.setItem("rq_planLast", JSON.stringify({at:Date.now(),armed:0,err:String(e&&e.message||e).slice(0,120)})); }catch(_){}
 }
}
/* عدّاد اليوم يُكتب في التطبيق من الجهاز لحظة الإشعار، فنقرأه هنا عند الفتح
   حتى لا يبقى الرقم واقفًا عند آخر مرة كانت الصفحة مفتوحة. */
function syncTally(){
 const P=nativePlugin(); if(!P||!P.tally) return;
 try{P.tally().then(function(t){
   if(!t) return;
   const s=RQ.taaatState(); let ch=false;
   if((t.dhikr||0)>(s.counters.dhikr_reminders||0)){s.counters.dhikr_reminders=t.dhikr;ch=true}
   if(ch) RQ.taaatSave(s);
 }).catch(function(){})}catch(e){}
}
function tick(){
 const c=cfg();
 checkAdhan(); checkPostAdhan();
 if(!c.master||inQuiet()) return;
 if(!NATIVE){   /* في التطبيق يتولّاها منبّه النظام، فلا نكرّرها من الصفحة.
    «التذكير الصوتي» كان خارج الشرط، فكان ممكن يشتغل من الصفحة ومن المنبّه
    مع بعض فيسمع الذكر مرتين. */
  if(c.dhikr.on&&due('dhikr',c.dhikr.every)) fireDhikr();
  if(c.ayah.on&&due('ayah',c.ayah.every)) fireAyah();
  if(c.voice.on&&due('voice',c.voice.every)) fireVoice();
 }
}
async function boot(){
 /* الأذكار صارت قائمة ثابتة داخل الكود (١١ ذكرًا) فلا تحتاج ملفًا ولا شبكة */
 DLIST=DHIKR11.slice();
 /* الخطة تُدفع قبل انتظار ملف القرآن: كانت بعده، فلو تعطّل الملف أو تأخر
    لا تُسلَّح منبّهات الذكر أبدًا ولا يبدأ مؤقّت الصفحة — صمت تام بلا رسالة. */
 try{pushNative()}catch(e){}
 if(!window.__rqPlanOnly) setInterval(tick,20000);
 window.dispatchEvent(new CustomEvent('rem:ready'));
 try{syncTally()}catch(e){}
 try{Q=await (await fetch('data/quran.json')).json()}catch(e){Q=null}
 try{pushNative()}catch(e){}   /* بعد وصول الآيات: نضيف مخزون الآية إلى الخطة */
}
window.REM={cfg,save,beep,speak,inQuiet,fireDhikr,fireAyah,fireVoice,firePostAdhan,fireAfterPrayer,push:pushNative,masterSet,testNow,testNative,sysState,whyOff,
 get dlist(){return DLIST}, get q(){return Q}};
document.addEventListener('DOMContentLoaded',boot);
document.addEventListener('visibilitychange',function(){if(!document.hidden){try{pushNative()}catch(e){}}});
})();
