/* رَفِيقُ الْقَلْبِ — feed.js : نفحات وتوجيهات اللحظة
   بطاقات مرتبطة بمواقيت الصلاة المحسوبة واليوم من الأسبوع. كل نص له مصدر مثبت. */
(function(){
"use strict";
const AR=n=>String(n).replace(/[0-9]/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
/* hadith texts verified against Bukhari/Abu Dawud/Tirmidhi/Muslim editions and dorar.net (Kahf) — see ref lines */
const T={
 blessedHour:{h:'ساعة الاستجابة المباركة يوم الجمعة',t:'«فِيهِ سَاعَةٌ لَا يُوَافِقُهَا عَبْدٌ مُسْلِمٌ وَهُوَ قَائِمٌ يُصَلِّي يَسْأَلُ اللَّهَ تَعَالَى شَيْئًا إِلَّا أَعْطَاهُ إِيَّاهُ»',s:'رواه البخاري (٩٣٥). وللعلماء قول بأنها آخر ساعة بعد العصر قبل المغرب.'},
 kahf:{h:'سنّة قراءة سورة الكهف — نور بين الجمعتين',t:'«مَنْ قَرَأَ سُورَةَ الْكَهْفِ فِي يَوْمِ الْجُمُعَةِ أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الْجُمُعَتَيْنِ»',s:'رواه الحاكم (٣٣٩٢) والبيهقي (٦٢٠٩)، وصححه الألباني (صحيح الترغيب ٧٣٦).'},
 salat:{h:'الإكثار من الصلاة على النبي ﷺ',t:'«إِنَّ مِنْ أَفْضَلِ أَيَّامِكُمْ يَوْمَ الْجُمُعَةِ، فِيهِ خُلِقَ آدَمُ، وَفِيهِ قُبِضَ، وَفِيهِ النَّفْخَةُ، وَفِيهِ الصَّعْقَةُ، فَأَكْثِرُوا عَلَيَّ مِنَ الصَّلَاةِ فِيهِ، فَإِنَّ صَلَاتَكُمْ مَعْرُوضَةٌ عَلَيَّ»',s:'رواه أبو داود (١٠٤٧) — صحيح.'},
 afterPrayer:{h:'أذكار ما بعد الصلاة',t:'«أَسْتَغْفِرُ اللَّهَ (ثَلَاثًا)، اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ»',s:'رواه مسلم.'},
 makruh:{h:'وقت كراهة صلاة النافلة المطلقة',t:'«لَا صَلَاةَ بَعْدَ الصُّبْحِ حَتَّى تَرْتَفِعَ الشَّمْسُ، وَلَا صَلَاةَ بَعْدَ الْعَصْرِ حَتَّى تَغِيبَ الشَّمْسُ»',s:'رواه البخاري (٥٨٦). يُستحب اغتنام الوقت بالذكر والاستغفار.'},
 rawatib:{h:'فضل السنن الرواتب — بيت في الجنة',t:'«مَا مِنْ عَبْدٍ مُسْلِمٍ يُصَلِّي لِلَّهِ كُلَّ يَوْمٍ ثِنْتَيْ عَشْرَةَ رَكْعَةً تَطَوُّعًا غَيْرَ فَرِيضَةٍ إِلَّا بَنَى اللَّهُ لَهُ بَيْتًا فِي الْجَنَّةِ»',s:'رواه مسلم.'},
 fastMonThu:{h:'صيام الاثنين والخميس',t:'«تُعْرَضُ الْأَعْمَالُ يَوْمَ الِاثْنَيْنِ وَالْخَمِيسِ، فَأُحِبُّ أَنْ يُعْرَضَ عَمَلِي وَأَنَا صَائِمٌ»',s:'رواه الترمذي (٧٤٧).'}
};
const C={
 gold:'#e0be52',teal:'#2ba89a',amber:'#f59e0b',blue:'#3b82f6',purple:'#8b5cf6',green:'#34a853',pink:'#ec4899'};
/* نفس الألوان في الوضع النهاري بدرجات أغمق لتصل ٤٫٥:١ على الخلفية الفاتحة */
const CL={
 gold:'#6b5314',teal:'#106b60',amber:'#7a4d0a',blue:'#24549c',purple:'#5b2e9e',green:'#1d6b34',pink:'#a3246a'};
function pal(){return document.documentElement.dataset.theme==='light'?CL:C}
function hexA(h,a){const n=parseInt(h.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}
function lastPrayer(cur,t){
  const L=[['fajr','الفجر'],['dhuhr','الظهر'],['asr','العصر'],['maghrib','المغرب'],['isha','العشاء']];
  let r=null; for(const [k,n] of L){ if(cur>=t[k]) r={key:k,name:n,since:cur-t[k]} } return r;
}
function dayOfYear(d){return Math.floor((d-new Date(d.getFullYear(),0,0))/86400000)}
async function jget(u){try{return await (await fetch(u)).json()}catch(e){return null}}
function card(c,tag,color,h,body,src,act,href,extra){
  return `<div class="fcard" style="background:${hexA(color,.07)};border-color:${hexA(color,.4)}"><span class="tag" style="color:${color};border-color:${hexA(color,.55)}">${tag}</span>${extra||''}<h4>${h}</h4><p class="${c||''}">${body}</p><div class="fsrc">${src}</div>${act?`<a href="${href}" class="act" style="color:${color};border-color:${hexA(color,.5)};background:${hexA(color,.12)}">${act} ‹</a>`:''}</div>`;
}
async function build(now,t,forcedCur){
  const cur=forcedCur!=null?forcedCur:(now.getHours()+now.getMinutes()/60);
  const dow=now.getDay(), fri=dow===5, doy=dayOfYear(now);
  const P=pal();
  const lp=lastPrayer(cur,t), cards=[];
  const [adh,naf]=await Promise.all([jget('data/adhkar.json'),jget('data/nafhat.json')]);
  /* الجمعة */
  if(fri&&cur>=t.asr&&cur<t.maghrib) cards.push(card('','🕌 ساعة إجابة وتحرٍّ للدعاء'.replace(/^\S+ /,''),P.gold,T.blessedHour.h,T.blessedHour.t,T.blessedHour.s,'أدعية وتضرع مستجاب','dua.html'));
  /* بعد الفريضة: ٤٠ دقيقة */
  if(lp&&lp.since<=40/60) cards.push(card('','دقائق مباركة بعد الفريضة',P.teal,'أذكار ما بعد صلاة '+lp.name,T.afterPrayer.t,T.afterPrayer.s,'أذكار بعد الصلاة المفروضة','adhkar.html#after_prayer'));
  /* وقت الكراهة */
  if((cur>=t.fajr&&cur<t.sunrise+15/60)||(cur>=t.asr&&cur<t.maghrib)) cards.push(card('','تنبيه فقهي موقوت',P.amber,T.makruh.h,T.makruh.t,T.makruh.s,'الأذكار والاستغفار','adhkar.html'));
  /* أذكار الصباح من البيانات */
  const pick=(id)=>{const g=adh&&adh.find(x=>x.id===id); if(!g) return null; const L=g.items.filter(i=>i.t&&i.t.length<160&&i.s); return L.length?L[doy%L.length]:null};
  if(cur>=t.fajr&&cur<t.dhuhr){const it=pick('morning'); if(it) cards.push(card('quran-text','أذكار موقوتة',P.teal,'أذكار الصباح — بداية يومك بالذكر','«'+it.t+'»',it.s,'قراءة أذكار الصباح','adhkar.html#morning'))}
  /* السنن الرواتب: يوميًا */
  cards.push(card('','اثنتا عشرة ركعة نافلة',P.blue,T.rawatib.h,T.rawatib.t,T.rawatib.s,'السنن الرواتب في طاعات اليوم','taaat.html'));
  /* الاثنين والخميس */
  if(dow===1||dow===4) cards.push(card('','سنّة اليوم',P.green,T.fastMonThu.h+' — اليوم '+(dow===1?'الاثنين':'الخميس'),T.fastMonThu.t,T.fastMonThu.s,'سجّل نيّتك في طاعات اليوم','taaat.html'));
  /* أذكار المساء */
  if(cur>=t.asr||cur<t.fajr-0.5){const it=pick('evening'); if(it) cards.push(card('quran-text','أذكار موقوتة',P.purple,'أذكار المساء — طمأنينة وحفظ','«'+it.t+'»',it.s,'قراءة أذكار المساء','adhkar.html#evening'))}
  /* الجمعة: الكهف ثم الصلاة على النبي */
  if(fri&&cur>=t.fajr&&cur<t.maghrib) cards.push(card('','سنّة يوم الجمعة',P.green,T.kahf.h,T.kahf.t,T.kahf.s,'قراءة سورة الكهف الآن','library.html#s18'));
  if(fri){const n=(window.RQ&&RQ.taaatCounter('salawat'))||0;
    cards.push(card('','خير أيام طلعت عليه الشمس',P.pink,T.salat.h,T.salat.t,T.salat.s,'','', `<span class="chipc" data-bump style="cursor:pointer">صليت: ${AR(n)}</span>`))}
  /* من هدي النبوة: حديث موثق من بيانات التطبيق، يتغير كل يوم */
  const hs=(naf||[]).filter(x=>x.kind==='hadith'); const h=hs.length?hs[doy%hs.length]:{t:'',ref:''};
  const html=cards.join('');
  return {cards,html,hadith:{t:'«'+h.t+'»',ref:h.ref}};
}
window.RQFeed={build,lastPrayer};
})();
