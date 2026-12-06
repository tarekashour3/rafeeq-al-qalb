/* رَفِيقُ الْقَلْبِ — kids.js : نجوم وشارات وسلسلة أيام لركن الطفل
   كل شيء في localStorage على هذا الجهاز. لا حساب، لا شبكة، لا خصم نجوم. */
(function(){
"use strict";
const LSK='rq_kids_';
const get=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(LSK+k));return v==null?d:v}catch(e){return d}};
const set=(k,v)=>localStorage.setItem(LSK+k,JSON.stringify(v));
const today=()=>window.RQ?RQ.dayKey():new Date().toISOString().slice(0,10);
const yday=()=>{const d=new Date();d.setDate(d.getDate()-1);return window.RQ?RQ.dayKey(d):d.toISOString().slice(0,10)};
const MAXDAY=10;

let DEFS=[];                 // تعريفات الشارات من data/kids.json
let lastNew=[];              // شارات فُتحت للتوّ

function stars(){
  let s=get('stars',null)||{total:0,today:0,day:today(),log:{}};
  if(s.day!==today()){s.day=today();s.today=0}
  if(!s.log)s.log={};
  return s;
}
function total(){return stars().total||0}
function todayStars(){const s=stars();return s.day===today()?(s.today||0):0}

function streak(){
  let s=get('streak',null)||{cur:0,best:0,last:null};
  if(s.last&&s.last!==today()&&s.last!==yday()){s.cur=0}   // انقطاع بلا لوم: نبدأ من جديد بهدوء
  return s;
}
function touch(){
  const s=streak(), t=today();
  if(s.last===t) return s;
  s.cur=(s.last===yday())?(s.cur||0)+1:1;
  s.best=Math.max(s.best||0,s.cur); s.last=t; set('streak',s); return s;
}
function counters(){return get('c',{})}
function bump(c,n){const x=counters();x[c]=(x[c]||0)+(n||1);set('c',x);return x[c]}
function earned(){return get('badges',[])}
function setDefs(list){DEFS=list||[];return DEFS}

function check(){
  const have=earned(), out=[];
  DEFS.forEach(b=>{
    if(have.indexOf(b.id)>=0) return;
    let v=0;
    if(b.c==='streak') v=streak().cur||0;
    else if(b.c==='wuduDays') v=(get('wuduDays',[])||[]).length;
    else if(b.c==='prayersDay') v=(get('bestPrayersDay',0)||0);
    else v=counters()[b.c]||0;
    if(v>=(b.n||1)){have.push(b.id);out.push(b)}
  });
  if(out.length){set('badges',have);lastNew=out}
  return out;
}

function award(kind,why,count){
  const s=stars();
  if((s.day===today()?s.today:0)>=MAXDAY) return {ok:false,reason:'limit'};
  s.total=(s.total||0)+1; s.day=today(); s.today=(s.today||0)+1;
  s.log[s.day]=s.log[s.day]||[]; s.log[s.day].push({k:kind||'act',w:why||''});
  set('stars',s); touch();
  if(kind) bump(kind,count||1);
  const nb=check();
  return {ok:true,total:s.total,today:s.today,newBadges:nb};
}
function takeNew(){const n=lastNew;lastNew=[];return n}

/* الوضوء: يسجّل يومًا كاملًا مرة واحدة في اليوم */
function wuduDone(){
  const d=today(), days=get('wuduDays',[])||[];
  const first=days.indexOf(d)<0;
  if(first){days.push(d);set('wuduDays',days)}
  return first?award('wudu','وضوء كامل'):{ok:false,reason:'already'};
}

/* الصلوات: خمس خانات مربوطة بمواقيت الصلاة، تُفتح بعد دخول الوقت */
function prayers(){
  let p=get('prayers',null)||{day:today(),done:[]};
  if(p.day!==today()){p={day:today(),done:[]};set('prayers',p)}
  return p;
}
function markPrayer(key){
  const p=prayers();
  if(p.done.indexOf(key)>=0) return {ok:false,reason:'already'};
  p.done.push(key); set('prayers',p);
  const n=p.done.length;
  if(n>(get('bestPrayersDay',0)||0)) set('bestPrayersDay',n);
  return award('salah','صلاة '+key);
}

function reset(){
  ['stars','badges','streak','c','wuduDays','prayers','bestPrayersDay','name'].forEach(k=>localStorage.removeItem(LSK+k));
  lastNew=[];
}

function report(){
  const s=stars(),st=streak(),p=prayers();
  return 'هذا الأسبوع في ركن الطفل:\n'+
    '• نجوم: '+RQ.AR(s.total||0)+'\n'+
    '• أيام متتابعة: '+RQ.AR(st.cur||0)+' (أفضل سلسلة: '+RQ.AR(st.best||0)+')\n'+
    '• صلوات اليوم: '+RQ.AR(p.done.length)+' من '+RQ.AR(5)+'\n'+
    '• شارات: '+RQ.AR(earned().length)+' من '+RQ.AR(DEFS.length)+'\n— رَفِيقُ الْقَلْبِ';
}

window.RQKids={total,todayStars,streak,award,wuduDone,prayers,markPrayer,reset,report,setDefs,earned,takeNew,today,counters};
})();
