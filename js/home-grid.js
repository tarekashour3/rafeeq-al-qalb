/* رَفِيقُ الْقَلْبِ — شبكة الصفحة الرئيسية: خمسة عشر بابًا (خمسة صفوف من ثلاثة).
   «موسم الطاعة» أول الصف الثاني بطلب طارق، والخدمات القرآنية مجموعة في صف واحد.
   بقية الأقسام تبقى في صفحة «الأقسام» وحدها. لا يُحذف شيء. */
(function () {
  "use strict";
  var HOME = [
    ['mushaf.html', 'القرآن', 'book'],
    ['hadith.html', 'الأحاديث', 'scroll'],
    ['adhkar.html', 'الأذكار', 'beads'],
    ['mawsim.html', 'موسم الطاعة', 'lantern'],
    ['listen.html', 'استماع القرآن الكريم', 'headphones'],
    ['maktaba.html', 'المكتبة الإسلامية', 'library'],
    ['hifz.html', 'محفظ القرآن', 'mic'],
    ['radios.html', 'إذاعات القرآن', 'radio'],
    ['asma.html', 'أسماء الله الحسنى', 'star'],
    ['dua.html', 'الدعاء', 'hands'],
    ['tawba.html', 'باب التوبة', 'door'],
    ['qisas.html', 'قصص الأنبياء', 'story'],
    ['tasbeeh-zakat.html', 'المسبحة', 'ring'],
    ['seerah.html', 'السيرة', 'flag'],
    ['taaat.html', 'الإنجاز اليومي', 'cal']
  ];  /* لون واحد لكل الأقسام: الذهبي (مثل صفحة الأقسام) */
  function html() {
    return HOME.map(function (t) {
      return '<a class="g3" href="' + t[0] + '"><span class="gic" style="background:var(--gold-faint)' +
        ';border-color:var(--gold-line);color:var(--gold)"><svg viewBox="0 0 24 24">' +
        (RQ.I[t[2]] || '') + '</svg></span><b>' + t[1] + '</b></a>';
    }).join('');
  }
  if (window.RQ) RQ.gridHtml = html;
})();
