/* رَفِيقُ الْقَلْبِ — norm.js: توحيد النص العربي للبحث فقط (مش للعرض).
   بيشيل التشكيل والتطويل، ويوحّد الهمزات (أ إ آ ٱ → ا)، والواو والياء المهموزتين،
   والتاء المربوطة (ة → ه)، والألف المقصورة (ى → ي)، والأرقام العربية → إنجليزية.
   الهدف: اللي بيكتب «يوسف» أو «اذكار الصباح» من غير تشكيل يلاقي النص المشكّل. */
(function(){
  var DIA=/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u06DF-\u06E8\u08D3-\u08E1\u08E3-\u08FF\uFE70-\uFE7F]/g;
  function norm(s){
    return String(s==null?'':s)
      .replace(DIA,'')
      .replace(/[\u0622\u0623\u0625\u0671]/g,'\u0627')
      .replace(/\u0624/g,'\u0648')
      .replace(/\u0626/g,'\u064A')
      .replace(/\u0649/g,'\u064A')
      .replace(/\u0629/g,'\u0647')
      .replace(/[\u0660-\u0669]/g,function(d){return String(d.charCodeAt(0)-0x0660)})
      .replace(/[\u06F0-\u06F9]/g,function(d){return String(d.charCodeAt(0)-0x06F0)})
      .replace(/\s+/g,' ')
      .trim()
      .toLowerCase();
  }
  window.RQnorm=norm;
  if(window.RQ) window.RQ.norm=norm;
})();
