/* رَفِيقُ الْقَلْبِ — بطاقة الأشهر الحُرُم: مكوّن واحد للأربعة (رجب · ذو القعدة · ذو الحجة · المحرم).
   نص الآية أدناه منسوخ حرفيًا من data/quran.json (سورة إبراهيم، الآية ٥) — لا يُكتب يدويًا ولا يُعدَّل. */
(function(){
  var AYAH="وَذَكِّرْهُم بِأَيَّىٰمِ ٱللَّهِ";
  var SACRED={1:"المحرم",7:"رجب",11:"ذو القعدة",12:"ذو الحجة"};
  var ORDER=[[11,"ذو القعدة"],[12,"ذو الحجة"],[1,"المحرم"],[7,"رجب"]];
  var AR=(window.RQ&&RQ.AR)?RQ.AR:function(n){return String(n)};
  function hijri(d){
    try{
      var f=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'numeric',year:'numeric'});
      var o={};
      f.formatToParts(d).forEach(function(p){ if(p.type==='day'||p.type==='month'||p.type==='year') o[p.type]=parseInt(p.value,10); });
      if(o.day&&o.month&&o.year) return o;
    }catch(e){}
    try{
      var s=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'numeric',year:'numeric'}).format(d);
      var m=s.match(/(\d+)\D+(\d+)\D+(\d+)/);
      if(m) return {month:+m[1],day:+m[2],year:+m[3]};
    }catch(e){}
    return null;
  }
  function greg(d){
    try{ return new Intl.DateTimeFormat('ar-EG',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(d); }
    catch(e){ return ''; }
  }
  var LOGO="<svg viewBox='0 0 48 48' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M5 41h38'/><path d='M14 41V27a10 10 0 0 1 20 0v14'/><path d='M24 13.5V9'/><circle cx='24' cy='7' r='1.4' fill='currentColor' stroke='none'/><path d='M9 41V24'/><path d='M39 41V24'/><path d='M7 24h4'/><path d='M37 24h4'/></svg>";
  var SCENE="<svg viewBox='0 0 358 110' preserveAspectRatio='none' aria-hidden='true'>"
    +"<defs><mask id='ashCr'><rect width='358' height='110' fill='#fff'/><circle cx='86' cy='26' r='14' fill='#000'/></mask></defs>"
    +"<circle cx='96' cy='26' r='16' fill='var(--gold)' opacity='.9' mask='url(#ashCr)'/>"
    +"<g fill='var(--gold)' opacity='.45'><circle cx='292' cy='16' r='1.6'/><circle cx='258' cy='38' r='1.2'/><circle cx='318' cy='46' r='1'/><circle cx='152' cy='10' r='1.1'/><circle cx='206' cy='24' r='1.3'/></g>"
    +"<g fill='var(--gold)' opacity='.34'>"
    +"<path d='M110 108v-22h4v22z'/><path d='M243 108v-22h4v22z'/>"
    +"<path d='M110 86c0-4 2.5-7 2.5-9.5S110 73 110 73s2.5 1 2.5-2.5 2-2.5 2-2.5 2 0 2 2.5S119 73 119 73s-2.5 1.5-2.5 3.5S119 82 119 86z'/>"
    +"<path d='M243 86c0-4 2.5-7 2.5-9.5S243 73 243 73s2.5 1 2.5-2.5 2-2.5 2-2.5 2 0 2 2.5S252 73 252 73s-2.5 1.5-2.5 3.5S252 82 252 86z'/>"
    +"<path d='M128 108v-21c0-13 10-22 22-22s22 9 22 22v21z'/>"
    +"<path d='M150 65c0-3.5 0-6-2-8 2 0 3.5-1.5 3.5-4.5S150 49 150 49s3.5 2 3.5 6-2 5.5-2 10z'/>"
    +"<path d='M196 108v-14c0-9 6-14 13-14s13 5 13 14v14z'/>"
    +"<path d='M128 108h140v-4H128z'/></g></svg>";
  function build(p,now){
    var name=SACRED[p.month];
    var four=ORDER.map(function(x){ return x[0]===p.month?('<b>'+x[1]+'</b>'):x[1]; }).join(' · ');
    return '<div class="rqash"><div class="ash-in">'
      +'<div class="ash-brand"><div><b>رَفِيقُ الْقَلْبِ</b><span>طمأنينة وسكينة</span></div><span class="ic">'+LOGO+'</span></div>'
      +'<div class="ash-scene">'+SCENE+'</div>'
      +'<div class="ash-verse">'+AYAH+'</div><div class="ash-vsrc">سورة إبراهيم — آية ٥</div>'
      +'<div class="ash-rule"></div>'
      +'<div class="ash-month">'+name+'</div>'
      +'<div class="ash-sub">من الأشهر الحُرُم الأربعة</div>'
      +'<div class="ash-four">'+four+'</div>'
      +'<div class="ash-say"><p>الحسنة فيه مُعظَّمة والسيئة فيه مُغلَّظة</p><span class="who">قاله أهل العلم في الأشهر الحُرُم</span></div>'
      +'<div class="ash-note">الأصل: التوبة ٣٦ — تفسير ابن كثير عن ابن عباس وقتادة</div>'
      +'<div class="ash-chip"><span>'+AR(p.day)+' '+name+' '+AR(p.year)+'هـ — '+greg(now)+'</span></div>'
      +'</div></div>';
  }
  function mount(){
    var host=document.getElementById('ashhur');
    if(!host) return;
    var now=new Date(), p=hijri(now);
    if(!p || !SACRED[p.month]){ host.innerHTML=''; host.style.display='none'; return; }
    host.style.display='';
    host.innerHTML=build(p,now);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount); else mount();
})();
