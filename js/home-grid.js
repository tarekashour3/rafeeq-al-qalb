/* رَفِيقُ الْقَلْبِ — شبكة الصفحة الرئيسية: تسعة أبواب فقط.
   بقية الأقسام (الأذان والصلاة، الفقه، الحج، التقويم، الزكاة، المواريث، الطفل، المكتبة، الختمة، الإنجاز، مشاركة الأجر)
   تبقى في صفحة «الأقسام» وحدها. لا يُحذف شيء. */
(function () {
  "use strict";
  var HOME = [
    ['mushaf.html', 'القرآن', 'book', '#2eb8a0'],
    ['hadith.html', 'الأحاديث', 'scroll', '#8b5cf6'],
    ['adhkar.html', 'الأذكار', 'beads', '#c98a2e'],
    ['tawba.html', 'باب التوبة', 'drop', '#0ea5e9'],
    ['qisas.html', 'قصص الأنبياء', 'story', '#b45309'],
    ['tasbeeh-zakat.html', 'المسبحة', 'ring', '#34d399'],
    ['hifz.html', 'محفظ القرآن', 'mic', '#d4af37'],
    ['radios.html', 'إذاعات القرآن', 'radio', '#3b82f6'],
    ['dua.html', 'الدعاء', 'hands', '#a855f7'],
    ['seerah.html', 'السيرة', 'flag', '#e5484d']
  ];
  function html() {
    return HOME.map(function (t) {
      return '<a class="g3" href="' + t[0] + '"><span class="gic" style="background:' + RQ.hexA(t[3], .14) +
        ';border-color:' + RQ.hexA(t[3], .45) + ';color:' + t[3] + '"><svg viewBox="0 0 24 24">' +
        (RQ.I[t[2]] || '') + '</svg></span><b>' + t[1] + '</b></a>';
    }).join('');
  }
  if (window.RQ) RQ.gridHtml = html;
})();
