/* رَفِيقُ الْقَلْبِ — محرك التذكير والإشعارات v2
   يعمل ما دام الموقع مفتوحاً أو مثبتاً على الشاشة الرئيسية.
   يُستخدم من notifications.html ويُحمَّل في كل الصفحات. */
(function () {
  "use strict";
  var CFG_KEY = "sakinaReminders";
  var FIRED_KEY = "sakinaRemindersFired";
  var PT_KEY = "sakinaPrayerTimes";
  var LAST_KEY = "sakinaRemLast";

  /* القائمة النهائية للتذكيرات الصوتية (١١ ذكرًا) كما اختارها طارق،
     وكل ذكر له مقطعه المسجَّل داخل التطبيق: audio/voice/dhikr/h<رقمه>.mp3
     f = المقطع، c = التصنيف الظاهر تحت النص. النصوص منقولة كما وردت بلا تعديل. */
  var VOICE_DIR = "audio/voice/dhikr/";
  var DHIKR_LIST = [
    { t: "استغفار", c: "استغفار", b: "أستغفر الله العظيم وأتوب إليه", f: VOICE_DIR + "h1.mp3" },
    { t: "حمد وشكر", c: "حمد وشكر", b: "الحمد لله كما ينبغي لجلال وجهه وعظيم سلطانه", f: VOICE_DIR + "h2.mp3" },
    { t: "تكبير", c: "تكبير", b: "الله أكبر", f: VOICE_DIR + "h3.mp3" },
    { t: "صلاة على النبي ﷺ", c: "صلاة على النبي ﷺ", b: "اللهم صلِّ على نبينا محمد عدد كل شيء وملء كل شيء", f: VOICE_DIR + "h4.mp3" },
    { t: "صلاة على النبي ﷺ", c: "صلاة على النبي ﷺ", b: "إنَّ الله وملائكته يصلون على النبيّ يا أيها الذين آمنوا صلوا عليه وسلموا تسليما", f: VOICE_DIR + "h5.mp3" },
    { t: "تسبيح", c: "تسبيح", b: "سبحان الله وبحمده، سبحان الله العظيم", f: VOICE_DIR + "h6.mp3" },
    { t: "آية كريمة", c: "آية كريمة", b: "قال تعالى: ﴿فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ﴾", f: VOICE_DIR + "h7.mp3" },
    { t: "تهليل", c: "تهليل", b: "لا إله إلا الله عدد ما في الأرض والسماء", f: VOICE_DIR + "h8.mp3" },
    { t: "تهليل", c: "تهليل", b: "لا إله إلا الله وحده لا شريك له", f: VOICE_DIR + "h9.mp3" },
    { t: "تذكير بالصلاة على النبي ﷺ", c: "تذكير بالصلاة على النبي ﷺ", b: "لا تنس الصلاة على الحبيب المصطفى ﷺ", f: VOICE_DIR + "h10.mp3" },
    { t: "حوقلة", c: "حوقلة", b: "لا حول ولا قوة إلا بالله العلي العظيم", f: VOICE_DIR + "h11.mp3" }
  ];
  /* التذكير الصوتي «صلِّ على الحبيب»: مقطعه المستقل ونصه */
  var SALAWAT = { t: "صلاة على النبي ﷺ", c: "صلاة على النبي ﷺ", b: "اللهم صلِّ وزد وبارك على نبينا محمد", f: "audio/voice/salawat-habib.mp3" };

  var ADHAN_MSGS = [
    "اللهم رب هذه الدعوة التامة والصلاة القائمة، آتِ محمداً الوسيلة والفضيلة، وابعثه مقاماً محموداً الذي وعدته",
    "لا تنسَ الدعاء بين الأذان والإقامة، فدعاؤه لا يُرد",
    "بادروا إلى الصلاة في أول وقتها، فهي أحب الأعمال إلى الله",
    "استقبل الصلاة بوضوء تام وقلب حاضر",
    "اللهم صلِّ وسلم وبارك على نبينا محمد ﷺ",
    "أكثر من ذكر الله في انتظار الإقامة",
    "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ",
    "اجعل لنفسك ورداً من القرآن بعد هذه الصلاة",
    "حافظ على السنن الرواتب: من صلى اثنتي عشرة ركعة في اليوم والليلة بُني له بيت في الجنة",
    "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
    "أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ",
    "اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ"
  ];
  var AFTER_PRAYER_BODY = "أذكار ما بعد الصلاة: سبحان الله ٣٣، والحمد لله ٣٣، والله أكبر ٣٣، وتمام المائة: لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير";

  var SMART = [
    { id: "sabah", time: "06:30", title: "أذكار الصباح ☀️", body: "حان وقت أذكار الصباح — حصّن يومك بذكر الله" },
    { id: "duha", time: "09:30", title: "صلاة الضحى 🕌", body: "وقت صلاة الضحى — ركعتان تجزئان صدقة عن مفاصلك" },
    { id: "masa", time: "16:45", title: "أذكار المساء 🌙", body: "حان وقت أذكار المساء — اختم نهارك بالذكر" },
    { id: "noom", time: "22:30", title: "أذكار النوم وسورة الملك 🌌", body: "حصنك قبل النوم: أذكار النوم وسورة الملك" },
    { id: "qiyam", time: "02:15", title: "قيام الليل والتهجد 🌙", body: "الثلث الأخير من الليل — وقت النزول الإلهي واستجابة الدعاء" },
    { id: "jumua", time: "09:00", days: [5], title: "سنن الجمعة وسورة الكهف 🕌", body: "قراءة الكهف، الغسل، التبكير، والإكثار من الصلاة على النبي ﷺ" },
    { id: "istijaba", time: "15:30", days: [5], title: "ساعة الاستجابة يوم الجمعة ⏰", body: "آخر ساعة قبل المغرب — أكثر من الدعاء فهي ساعة إجابة" }
  ];
  var PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  var PRAYER_AR = { Fajr: "الفجر", Dhuhr: "الظهر", Asr: "العصر", Maghrib: "المغرب", Isha: "العشاء" };

  function defaults() {
    return {
      v: 2, on: true, migOn: 0, every: 60, style: "sound",
      quietOn: false, quietFrom: "22:00", quietTo: "06:00",
      dhikrOn: true, adhkar: DHIKR_LIST.map(function (_, i) { return i; }), salawatOn: true,
      ayahOn: true, ayahMode: "random",
      smart: { sabah: true, duha: true, masa: true, noom: true, qiyam: true, jumua: true, istijaba: true, siyam: true },
      afterAdhanOn: true, afterPrayerOn: true
    };
  }
  /* المفتاح الرئيسي كان يبدأ مغلقًا (on:false)، وهذه الصفحة تكتب الحالة كاملة
     عند أي تعديل، فكان تغيير ساعات الهدوء أو النمط يُطفئ كل التذكيرات بلا قصد.
     لا يمكن التمييز بين إغلاق مقصود وبين false كتبه الخطأ، فنفتحها مرة واحدة
     (migOn) لأن الخطأ كتب false مع كل تعديل. بعدها أي إغلاق من المستخدم يبقى
     مغلقًا، وسطر «هل تعمل منبّهات النظام؟» يُظهر الحالة فورًا. */
  (function migrateMasterOn() {
    try {
      var c = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
      if (!c || c.migOn) return;
      if (c.on === false) c.on = true;
      c.migOn = 1;
      localStorage.setItem(CFG_KEY, JSON.stringify(c));
    } catch (e) {}
  })();
  /* طلب طارق: كل مفاتيح التذكيرات معلّمة من البدء. نفتحها مرة واحدة فقط
     (علامة sv) حتى لا نُلغي أي اختيار يعمله بعد ذلك. */
  (function migrateSmartOn() {
    try {
      var KEYS = ["sabah", "duha", "masa", "noom", "qiyam", "jumua", "istijaba", "siyam"];
      var c = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
      if (!c || c.sv !== 2) {
        var d = c || {};
        d.smart = d.smart || {};
        for (var i = 0; i < KEYS.length; i++) d.smart[KEYS[i]] = true;
        d.afterAdhanOn = true; d.afterPrayerOn = true; d.sv = 2;
        localStorage.setItem(CFG_KEY, JSON.stringify(d));
      }
      /* مخزن المحرك الثاني — صفحة الإعدادات تقرأ منه */
      var r = JSON.parse(localStorage.getItem("rq_reminders2") || "{}");
      if (r.sv !== 2) {
        r.smart = r.smart || {};
        for (var j = 0; j < KEYS.length; j++) r.smart[KEYS[j]] = true;
        r.sv = 2; r.v = r.v || 2;
        localStorage.setItem("rq_reminders2", JSON.stringify(r));
      }
    } catch (e) {}
  })();
  function load() {
    var d = defaults();
    try {
      var o = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
      if (o) {
        Object.keys(d).forEach(function (k) {
          if (k === "smart") { if (o.smart) Object.keys(d.smart).forEach(function (s) { if (o.smart[s] !== undefined) d.smart[s] = !!o.smart[s]; }); }
          else if (o[k] !== undefined) d[k] = o[k];
        });
        // ترحيل النسخة الأولى: sound (bool) + adhkar قديمة
        if (!o.v) {
          d.style = o.sound === false ? "silent" : "sound";
          if (!Array.isArray(o.adhkar) || !o.adhkar.length) d.adhkar = defaults().adhkar;
        }
        if (!Array.isArray(d.adhkar) || !d.adhkar.length) d.adhkar = defaults().adhkar;
        if (typeof d.every !== "number" || d.every < 1) d.every = 60;
      }
    } catch (e) {}
    return d;
  }
  function save(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {} }

  function inQuiet(c, now) {
    if (!c.quietOn) return false;
    var m = now.getHours() * 60 + now.getMinutes();
    function mm(s) { var p = (s || "00:00").split(":"); return (+p[0]) * 60 + (+p[1]); }
    var f = mm(c.quietFrom), t = mm(c.quietTo);
    return f <= t ? (m >= f && m < t) : (m >= f || m < t);
  }

  var audioCtx = null;
  function chime() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t0 = audioCtx.currentTime;
      [880, 1320].forEach(function (f, i) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.18);
        g.gain.exponentialRampToValueAtTime(0.12, t0 + i * 0.18 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.18 + 0.5);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0 + i * 0.18); o.stop(t0 + i * 0.18 + 0.55);
      });
    } catch (e) {}
  }
  function alertStyle(c) {
    if (c.style === "sound" || c.style === "both") chime();
    if ((c.style === "vibrate" || c.style === "both") && navigator.vibrate) { try { navigator.vibrate(250); } catch (e) {} }
  }

  function toast(title, body) {
    var el = document.getElementById("sakina-reminder-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "sakina-reminder-toast";
      el.style.cssText = "position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:99999;" +
        "max-width:92vw;background:linear-gradient(135deg,#2b2209,#17140b);border:1px solid #d4af37;" +
        "border-radius:14px;padding:12px 18px;color:#f8f5ec;font-family:'Tajawal',sans-serif;" +
        "box-shadow:0 6px 24px rgba(0,0,0,.6);direction:rtl;text-align:center;display:none;";
      document.body.appendChild(el);
    }
    el.innerHTML = '<div style="color:#f6e08b;font-weight:700;font-size:14px;margin-bottom:4px;">' +
      title + '</div><div style="font-family:\'Amiri\',serif;font-size:16px;line-height:1.9;">' + body + '</div>';
    el.style.display = "block";
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.style.display = "none"; }, 8000);
  }

  var fired = null;
  function firedLog() {
    var today = new Date().toDateString();
    if (!fired || fired.date !== today) {
      try { fired = JSON.parse(localStorage.getItem(FIRED_KEY) || "null"); } catch (e) { fired = null; }
      if (!fired || fired.date !== today) { fired = { date: today, ids: [] }; try { localStorage.setItem(FIRED_KEY, JSON.stringify(fired)); } catch (e) {} }
    }
    return fired;
  }
  function markFired(id) {
    var f = firedLog();
    if (f.ids.indexOf(id) === -1) { f.ids.push(id); try { localStorage.setItem(FIRED_KEY, JSON.stringify(f)); } catch (e) {} }
  }
  function wasFired(id) { return firedLog().ids.indexOf(id) !== -1; }

  /* فاصل ثلاث دقائق بين أي إشعارين من التطبيق */
  function gapBusy() {
    var GAP = 3 * 60000;
    var lastN = 0;
    try { lastN = parseInt(localStorage.getItem("rq_lastNotify") || "0", 10) || 0; } catch (e) {}
    return (Date.now() - lastN) < GAP;
  }
  function notify(title, body) {
    try { localStorage.setItem("rq_lastNotify", String(Date.now())); } catch (e) {}
    var c = load();
    alertStyle(c);
    // داخل تطبيق أندرويد: إشعار نظام حقيقي عبر الجسر الأصلي (WebView لا يدعم Notification)
    try {
      var P = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.RqAdhan) || null;
      if (P && P.notify) { P.notify({ title: String(title || ""), body: String(body || "") }); return; }
    } catch (e) {}
    if (window.Notification && Notification.permission === "granted") {
      try { new Notification(title, { body: body }); return; } catch (e) {}
    }
    toast(title, body);
  }
  // واجهة تجربة من صفحة الإعدادات
  function fire(title, body) {
    notify(title || "تجربة التذكير 🕌", body || SALAWAT.b);
  }

  function requestPermission(cb) {
    if (!window.Notification) { if (cb) cb("unsupported"); return; }
    if (Notification.permission === "granted") { if (cb) cb("granted"); return; }
    if (Notification.permission === "denied") { if (cb) cb("denied"); return; }
    try {
      Notification.requestPermission().then(function (r) { if (cb) cb(r); });
    } catch (e) {
      try { Notification.requestPermission(function (r) { if (cb) cb(r); }); } catch (e2) { if (cb) cb("denied"); }
    }
  }

  // ---------- مواقيت الصلاة (Aladhan، طريقة الهيئة المصرية = 5) ----------
  function ensurePrayerTimes(cb) {
    /* المفتاح يُقرأ صريحًا: «لم يلمس المفتاح» ليس «متوقف». كان الاختبار
       if(!RQ.LS('adhan_alerts')) return; فيخرج لمن لم يفتح الإعدادات أبدًا،
       فلا تُحسب المواقيت ولا يصل تذكير أذان إطلاقًا. */
    if (RQ.LS('adhan_alerts') === false) return;
    var today = new Date();
    var key = today.getFullYear() + "-" + (today.getMonth() + 1) + "-" + today.getDate();
    try {
      var pt = JSON.parse(localStorage.getItem(PT_KEY) || "null");
      if (pt && pt.date === key) { if (cb) cb(pt); return; }
    } catch (e) {}
    var lat = 30.0444, lon = 31.2357;
    /* «loc» هو مخزن التطبيق كله، و«sakinaLoc» مخزن قديم — نقرأ الاثنين */
    try {
      var sv = JSON.parse(localStorage.getItem("sakinaLoc") || "null");
      if (sv && typeof sv.lat === "number") { lat = sv.lat; lon = sv.lon; }
    } catch (e) {}
    try {
      var ap = JSON.parse(localStorage.getItem("loc") || "null");
      if (ap && typeof ap.lat === "number") { lat = ap.lat; lon = ap.lon; }
    } catch (e) {}
    /* المواقيت تُحسب على الجهاز بنفس محرّك التطبيق (js/core.js) بدل طلبها من
       api.aladhan.com: الطلب كان يعلّق بلا نهاية على شبكات كثيرة، فلا يصل
       تذكير الأذان أصلًا، ولا يعمل بلا إنترنت. */
    var T = {};
    try {
      var cfg = {};
      try { cfg = JSON.parse(localStorage.getItem("sakinaAdhanV2") || "{}") || {}; } catch (e) { cfg = {}; }
      var METHS = { egypt: { f: 19.5, i: 17.5 }, mwl: { f: 18, i: 17 }, umm: { f: 18.5, im: 90 }, karachi: { f: 18, i: 18 }, isna: { f: 15, i: 15 } };
      var m = METHS[cfg.method] || METHS.egypt;
      var tz = (typeof tzOffset === "function") ? tzOffset() : (-new Date().getTimezoneOffset() / 60);
      var h = RQ.PT.compute(today, lat, lon, tz,
        { fajrAngle: m.f, ishaAngle: m.i, ishaMinutes: m.im || 0, asrFactor: cfg.asr === "hanafi" ? 2 : 1 });
      if (isNaN(h.fajr)) h.fajr = h.sunrise - 1.5;
      if (isNaN(h.isha)) h.isha = h.maghrib + 1.5;
      PRAYERS.forEach(function (p) {
        var v = h[p.toLowerCase()];
        if (typeof v !== "number" || isNaN(v)) return;
        var hh = Math.floor(v), mn = Math.round((v - hh) * 60);
        if (mn === 60) { hh = (hh + 1) % 24; mn = 0; }
        var per = (cfg.per || {})[p.toLowerCase()] || {};
        var mins = hh * 60 + mn + (per.adj || 0);
        mins = ((mins % 1440) + 1440) % 1440;
        T[p] = ("0" + Math.floor(mins / 60)).slice(-2) + ":" + ("0" + (mins % 60)).slice(-2);
      });
    } catch (e) { if (cb) cb(null); return; }
    var hijriDay = 0;
    try {
      hijriDay = parseInt(new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric" }).format(today), 10) || 0;
    } catch (e) { hijriDay = 0; }
    var pt = { date: key, times: T, hijriDay: hijriDay };
    try { localStorage.setItem(PT_KEY, JSON.stringify(pt)); } catch (e) {}
    if (cb) cb(pt);
  }

  // ---------- التذكير الدوري (ذكر / آية) ----------
  var rotIdx = 0;
  try { rotIdx = parseInt(localStorage.getItem("sakinaRemindersIdx") || "0", 10) || 0; } catch (e) {}
  var ayahSeq = 0;
  try { ayahSeq = parseInt(localStorage.getItem("sakinaRemAyahSeq") || "0", 10) || 0; } catch (e) {}
  var periodicKind = "dhikr";

  /* الصوت المسجَّل أولًا (يعمل دون إنترنت داخل التطبيق)، ثم النطق الآلي */
  function voicePlay(file, text) {
    try {
      var P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.RqAdhan;
      if (P && P.playVoice) { P.playVoice({ file: file || "", text: text || "" }); return true; }
    } catch (e) {}
    function tts() {
      try {
        var u = new SpeechSynthesisUtterance(text || "");
        u.lang = "ar-EG"; u.rate = 0.9;
        var vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
        var v = vs.filter(function (x) { return x.lang && x.lang.indexOf("ar") === 0; })[0];
        if (v) u.voice = v;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      } catch (e) {}
    }
    if (file) {
      try {
        var a = new Audio(file);
        a.play().then(function () {}).catch(function () { tts(); });
        return true;
      } catch (e) {}
    }
    tts();
    return true;
  }
  function fireDhikr(c) {
    if (gapBusy()) return;
    var list = c.adhkar.filter(function (i) { return DHIKR_LIST[i]; });
    if (!list.length) list = DHIKR_LIST.map(function (_, i) { return i; });
    var d;
    if (c.salawatOn && rotIdx % 3 === 0) d = SALAWAT;
    else d = DHIKR_LIST[list[rotIdx % list.length]];
    rotIdx++;
    try { localStorage.setItem("sakinaRemindersIdx", String(rotIdx)); } catch (e) {}
    notify("تذكير بذكر الله 🌿", d.b);
    voicePlay(d.f, d.b);
  }
  /* نص الآية من داخل التطبيق، فيعمل التذكير بلا إنترنت */
  var rqQuran = null, rqQuranLoad = null;
  function localAyah(ref, cb) {
    function use() {
      if (!rqQuran) { cb(null); return; }
      var n = 0;
      for (var i = 0; i < rqQuran.surahs.length; i++) {
        var s = rqQuran.surahs[i];
        if (ref <= n + s.ayahs.length) { var a = s.ayahs[ref - n - 1]; cb({ text: a.t, num: a.a, name: s.name }); return; }
        n += s.ayahs.length;
      }
      cb(null);
    }
    if (rqQuran) { use(); return; }
    if (!rqQuranLoad) rqQuranLoad = fetch("data/quran.json").then(function (r) { return r.json(); }).then(function (q) { rqQuran = q; }).catch(function () {});
    rqQuranLoad.then(use);
  }
  function fireAyah(c) {
    if (gapBusy()) return;
    var ref;
    if (c.ayahMode === "seq") { ref = (ayahSeq % 6236) + 1; ayahSeq++; }
    else ref = Math.floor(Math.random() * 6236) + 1;
    try { localStorage.setItem("sakinaRemAyahSeq", String(ayahSeq)); } catch (e) {}
    localAyah(ref, function (loc) {
      if (loc) { notify("اقرأ ولو آية 📖", loc.text + " ﴿" + loc.num + "﴾ — سورة " + loc.name); return; }
      fetch("https://api.alquran.cloud/v1/ayah/" + ref + "/quran-uthmani")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || j.code !== 200 || !j.data) throw new Error("bad");
        var s = j.data.surah ? j.data.surah.number : 0;
        notify("اقرأ ولو آية 📖", j.data.text + " ﴿" + j.data.numberInSurah + "﴾ — سورة " + (j.data.surah ? j.data.surah.name.replace(/سُورَةُ /, "") : "") + "");
      })
      .catch(function () { fireDhikr(c); });
    });
  }
  function firePeriodic(c) {
    if (c.dhikrOn && c.ayahOn) { if (periodicKind === "dhikr") { fireDhikr(c); periodicKind = "ayah"; } else { fireAyah(c); periodicKind = "dhikr"; } }
    else if (c.ayahOn) fireAyah(c);
    else fireDhikr(c);
  }

  // ---------- الجدولة ----------
  function hmNow(now) { return now.getHours() * 60 + now.getMinutes(); }
  function hm(s) { var p = s.split(":"); return (+p[0]) * 60 + (+p[1]); }

  var adhanMsgIdx = 0;
  try { adhanMsgIdx = parseInt(localStorage.getItem("sakinaRemAdhanMsg") || "0", 10) || 0; } catch (e) {}

  function tick() {
    var c = load();
    if (!c.on) return;
    var now = new Date();
    var mNow = hmNow(now);
    var quiet = inQuiet(c, now);

    // 1) الدوري — يلغى في ساعات الهدوء
    if (!quiet && (c.dhikrOn || c.ayahOn)) {
      var last = 0;
      try { last = parseInt(localStorage.getItem(LAST_KEY) || "0", 10) || 0; } catch (e) {}
      if (Date.now() - last >= c.every * 60000) {
        try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) {}
        firePeriodic(c);
      }
    }

    // 2) الذكية المجدولة — لا تلغيها ساعات الهدوء (مواعيد مختارة)
    SMART.forEach(function (s) {
      if (!c.smart[s.id] || wasFired(s.id)) return;
      if (s.days && s.days.indexOf(now.getDay()) === -1) return;
      var t = s.time;
      /* الثلث الأخير محسوب من مواقيت اليوم: مغرب اليوم إلى فجر الغد */
      if (s.id === "qiyam") {
        try {
          var ptq = JSON.parse(localStorage.getItem(PT_KEY) || "null");
          if (ptq && ptq.times && ptq.times.Maghrib && ptq.times.Fajr) {
            var mq = hm(ptq.times.Maghrib), fq = hm(ptq.times.Fajr) + 1440;
            var tq = mq + Math.round((fq - mq) * 2 / 3);
            t = ("0" + (Math.floor(tq / 60) % 24)).slice(-2) + ":" + ("0" + (tq % 60)).slice(-2);
          }
        } catch (e) {}
      }
      if (s.id === "istijaba") {
        try {
          var pt = JSON.parse(localStorage.getItem(PT_KEY) || "null");
          if (pt && pt.times && pt.times.Maghrib) {
            var mm2 = hm(pt.times.Maghrib) - 60;
            t = ("0" + Math.floor(mm2 / 60)).slice(-2) + ":" + ("0" + (mm2 % 60)).slice(-2);
          }
        } catch (e) {}
      }
      if (mNow >= hm(t)) { if (gapBusy()) return; markFired(s.id); notify(s.title, s.body); }
    });

    // 3) الصيام — تنبيه مغرب الأحد والأربعاء، ومساء ما قبل الأيام البيض
    if (c.smart.siyam) {
      var dow = now.getDay();
      var ptS = null;
      try { ptS = JSON.parse(localStorage.getItem(PT_KEY) || "null"); } catch (e) {}
      var mag = (ptS && ptS.times && ptS.times.Maghrib) ? hm(ptS.times.Maghrib) : hm("19:00");
      if (mNow >= mag) {
        if ((dow === 0 || dow === 3) && !wasFired("siyam-" + dow)) {
          markFired("siyam-" + dow);
          notify("تذكير صيام مستحب 🌙", "غداً " + (dow === 0 ? "الإثنين" : "الخميس") + " — لا تنسَ نية الصيام");
        }
        if (ptS && [12, 13, 14].indexOf(ptS.hijriDay) !== -1 && !wasFired("siyam-white")) {
          markFired("siyam-white");
          notify("الأيام البيض 🌕", "غداً من الأيام البيضاء (١٣، ١٤، ١٥ هجرياً) — تُسنّ صيامتها");
        }
      }
    }

    // 4) بعد الأذان وبعد الصلاة — تحتاج مواقيت اليوم
    if (c.afterAdhanOn || c.afterPrayerOn || c.smart.siyam || (c.smart.istijaba && now.getDay() === 5)) {
      ensurePrayerTimes(function (pt) {
        if (!pt || !pt.times) return;
        var c2 = load(); if (!c2.on) return;
        var now2 = new Date(), m2 = hmNow(now2);
        PRAYERS.forEach(function (p) {
          if (!pt.times[p]) return;
          var t = hm(pt.times[p]);
          if (c2.afterAdhanOn && m2 >= t + 5 && !wasFired("adhan-" + p) && !gapBusy()) {
            markFired("adhan-" + p);
            var msg = ADHAN_MSGS[adhanMsgIdx % ADHAN_MSGS.length];
            adhanMsgIdx++;
            try { localStorage.setItem("sakinaRemAdhanMsg", String(adhanMsgIdx)); } catch (e) {}
            notify("بعد أذان " + PRAYER_AR[p] + " 🕌", msg);
          }
          if (c2.afterPrayerOn && m2 >= t + 20 && !wasFired("after-" + p) && !gapBusy()) {
            markFired("after-" + p);
            notify("أذكار ما بعد الصلاة 📿", AFTER_PRAYER_BODY);
          }
        });
      });
    }
  }

  var started = false;
  function start() {
    if (started) return;
    started = true;
    setInterval(tick, 30000);
    setTimeout(tick, 3000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  // تفعيل الصوت بعد أول لمسة (سياسة المتصفحات)
  document.addEventListener("pointerdown", function () {
    if (audioCtx && audioCtx.state === "suspended") { try { audioCtx.resume(); } catch (e) {} }
  }, { passive: true });

  window.SakinaReminders = {
    DHIKR_LIST: DHIKR_LIST,
    ADHAN_MSGS: ADHAN_MSGS,
    load: load, save: save, fire: fire, notify: notify,
    fireDhikr: fireDhikr, fireAyah: fireAyah,
    requestPermission: requestPermission,
    ensurePrayerTimes: ensurePrayerTimes
  };
})();
