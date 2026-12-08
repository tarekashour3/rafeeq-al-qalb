/* رَفِيقُ الْقَلْبِ — جسر الأذان مع تطبيق أندرويد.
   يعمل فقط داخل التطبيق (Capacitor). في المتصفح لا يفعل شيئًا. */
(function () {
  "use strict";
  var P = null;
  try { P = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.RqAdhan) || null; } catch (e) { P = null; }
  if (!P) return;

  /* ضغط صف في مجموعة التذكيرات يفتح صفحته. إن كان التطبيق باردًا وقت
     الضغط، تحتفظ النسخة الأصلية بالصفحة ويأخذها هذا الجسر عند أول تحميل. */
  try {
    setTimeout(function () {
      try {
        if (!P.takePage) return;
        P.takePage().then(function (r) {
          if (r && r.page) location.href = r.page;
        }).catch(function () {});
      } catch (e) {}
    }, 300);
  } catch (e) {}

  var ALADHAN = "https://cdn.aladhan.com/audio/adhans/";
  var ISLAMWEB = "https://dl2.islamweb.net/Audio3/Adan/";
  var MESHKA = "https://dl2.meshkatsound.com/Azan-Mesri/Azan-Nasredin_Toobar.mp3";
  var FILES = {
    alafasy1: ALADHAN + "a7.mp3",
    alafasy2: ALADHAN + "a9.mp3",
    alafasy3: ALADHAN + "a4.mp3",
    zahrani: ALADHAN + "a11-mansour-al-zahrani.mp3",
    nafees: ALADHAN + "a1.mp3",
    ozcan: ALADHAN + "a2.mp3",
    abdulbasit: ISLAMWEB + "1026.mp3?download=1",
    makkah: ISLAMWEB + "4003.mp3?download=1",
    madinah: ISLAMWEB + "4005.mp3?download=1",
    shuaisha: ISLAMWEB + "1024.mp3?download=1",
    refaat: ISLAMWEB + "1027.mp3?download=1",
    husary: ISLAMWEB + "1030.mp3?download=1",
    ismail: ISLAMWEB + "4035.mp3?download=1"
  };
  /* ثواني صامتة في أول الملف تُتخطّى قبل التشغيل */
  var LEAD = { alafasy1: 5.0 };
  /* نهاية التكبيرات الافتتاحية لكل مؤذن (ثوانٍ) — يستخدمها تثويب الفجر */
  var STOP = { local: 21, alafasy1: 21, alafasy2: 20, alafasy3: 23, zahrani: 20, nafees: 26,
    ozcan: 20, abdulbasit: 10, makkah: 12, madinah: 15, shuaisha: 20, refaat: 10, husary: 12, ismail: 20, tobar: 20 };
  /* نفس جدول صفحة الأذان بالحرف: أم القرى عشاؤها بعد المغرب بـ٩٠ دقيقة (im)،
     لا بزاوية ١٧٫٥° — الفرق بينهما كان ساعة كاملة في المنبّه. */
  var METHODS = { egypt: { f: 19.5, i: 17.5 }, mwl: { f: 18, i: 17 }, umm: { f: 18.5, im: 90 }, karachi: { f: 18, i: 18 }, isna: { f: 15, i: 15 } };
  var NAMES = { fajr: "الفجر", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء" };
  var DAYS = 35;

  function cfg() { try { return JSON.parse(localStorage.getItem("sakinaAdhanV2") || "{}") || {}; } catch (e) { return {}; } }
  function alertsOn() { try { return RQ.LS("adhan_alerts") !== false; } catch (e) { return true; } }

  /* ساعات فرق التوقيت: core.js يعرّفها كدالة عامة tzOffset لا كخاصية في RQ،
     وكان استدعاء RQ.tzOffset يرمي استثناءً يُلتقط بصمت فيمنع دفع المواقيت
     إلى الهاتف أصلًا (فلا تُجدول الصلوات). */
  function tzOff() {
    try { if (typeof tzOffset === "function") return tzOffset(); } catch (e) {}
    return -new Date().getTimezoneOffset() / 60;
  }
  function times() {
    var l = RQ.loc(), tz = tzOff(), c = cfg();
    var m = METHODS[c.method] || METHODS.egypt;
    var o = { fajrAngle: m.f, ishaAngle: m.i, asrFactor: c.asr === "hanafi" ? 2 : 1, ishaMinutes: m.im || 0 };
    var per = c.per || {};
    var now = Date.now(), out = [], d, day, t, k, at, adj;
    for (d = 0; d < DAYS; d++) {
      day = new Date(); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + d);
      try { t = RQ.PT.compute(day, l.lat, l.lon, tz, o); } catch (e) { continue; }
      if (isNaN(t.fajr)) t.fajr = t.sunrise - 1.5;
      if (isNaN(t.isha)) t.isha = t.maghrib + 1.5;
      for (k in NAMES) {
        var p = per[k] || {};
        /* الصلاة المطفأة في الإعدادات لا تُجدول */
        if (p.on === false) continue;
        /* تعديل الدقائق لكل صلاة كان يصل إلى الشاشة فقط، والمنبّه يبقى على
           الوقت الأصلي — هنا يُطبَّق على الموعد المجدول نفسه */
        adj = (p.adj || 0) * 60000;
        at = day.getTime() + Math.round(t[k] * 3600000) + adj;
        if (at > now + 120000) out.push({ t: at, k: k, n: NAMES[k] });
      }
    }
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  function push() {
    var c = cfg();
    var enabled = alertsOn() && c.enabled !== false;
    /* حتى نجد مضيفًا يجيب من شبكة المستخدم، المنبّه يعمل دائمًا من الملف
       المدمج: لا رابط، فلا انتظار ولا صمت. */
    var url = "local:" + (c.muezzin || "local");
    try {
      var list = times();
      /* لا نكتب فوق المواقيت المحفوظة بمصفوفة فارغة: أي خلل لحظي في الحساب
         كان يمسح مواقيت الهاتف ويوقف منبّهات الصلوات كلها */
      if (!list.length) { setTimeout(refreshStatus, 800); return; }
      var p = c.pattern || "sound_vibrate";
      var alert = p === "sound" ? "sound" : (p === "vibrate" ? "vibrate" : (p === "silent" ? "silent" : "both"));
      /* الجدولة وعد: أي رفض منه كان يضيع بلا أثر. نسجّله ونعرضه بدل الصمت. */
      var rqRes = P.schedule({ times: JSON.stringify(list), enabled: !!enabled, audioUrl: url, volume: c.volume || 100, alert: alert, lead: LEAD[c.muezzin] || 0, muezzinName: c.muezzinName || "", stop: STOP[c.muezzin] || 0, flip: (function(){try{return localStorage.getItem("rq_flip") !== "0";}catch(e){return true;}})() });
      window.__rqPushOk = (window.__rqPushOk || 0) + 1;
      if (rqRes && rqRes.then) {
        rqRes.then(function () { window.__rqPushErr = ""; setTimeout(refreshStatus, 600); })
             .catch(function (e) { window.__rqPushErr = String((e && (e.message || e.error)) || e); setTimeout(refreshStatus, 300); });
      }
    } catch (e) {
      window.__rqPushErr = String(e && e.message || e);
      setTimeout(refreshStatus, 300);
    }
    setTimeout(refreshStatus, 1500);
  }

  function refreshStatus() {
    var el = document.getElementById("rqNativeStatus");
    if (!el || !P) return;
    function paint(s) {
      if (!s) return;
      var parts = [];
      if (s.notifications === false) parts.push("الإشعارات غير مسموحة من إعدادات الهاتف");
      if (s.enabled) parts.push((s.scheduled || 0) + " صلاة مجدولة");
      else parts.push("الأذان متوقف");
      parts.push(s.audioBytes > 100000 ? "الصوت محفوظ على الجهاز" : "جارٍ تنزيل الصوت");
      if (s.exact === false) parts.push("المنبّهات الدقيقة غير مسموحة");
      /* آخر أذان انطلق فعلًا: يميّز «المنبّه لم ينطلق» من «انطلق ولم يصوّت» */
      try {
        if (s.lastFire) {
          var f = String(s.lastFire).split("@"), d = new Date(parseInt(f[1], 10) || 0);
          if (!isNaN(d.getTime())) {
            var hh = d.getHours() % 12; if (hh === 0) hh = 12;
            parts.push("آخر أذان " + (f[0] || "") + " " + RQ.AR(hh) + ":" + RQ.AR(("0" + d.getMinutes()).slice(-2)) + " " + (d.getHours() >= 12 ? "م" : "ص"));
          }
        }
      } catch (e) {}
      /* سبب الفشل ظاهرًا: كان يُخزَّن في متغيّر لا يراه أحد */
      if (window.__rqPushErr) parts.push("تعذّر ضبط منبّهات الصلاة: " + window.__rqPushErr);
      el.textContent = parts.join(" · ");
      el.style.color = window.__rqPushErr ? "var(--gold-light)" : "";
    }
    try {
      if (P.diag) P.diag().then(paint).catch(function () {});
      else if (P.status) P.status().then(function (s) {
        paint({ enabled: s && s.enabled, scheduled: s && s.scheduled, audioBytes: s && s.audioCached ? 200000 : 0 });
      }).catch(function () {});
    } catch (e) {}
  }

  function card() {
    if (!/settings\.html$/.test(location.pathname)) return;
    var page = document.querySelector(".page");
    if (!page || document.getElementById("rqNativeCard")) return;
    var el = document.createElement("div");
    el.className = "card";
    el.id = "rqNativeCard";
    el.setAttribute("role", "button");
    el.innerHTML = '<div class="row"><div><div class="lbl">الأذان في الخلفية</div>' +
      '<div class="sub" id="rqNativeStatus">جارٍ التهيئة…</div>' +
      '<div class="faint">يعمل والتطبيق مغلق والشاشة مقفولة. اضغط هنا لتجربة الصوت الآن.</div></div></div>';
    el.addEventListener("click", function () {
      var line = document.getElementById("rqNativeStatus");
      try {
        var r = P.test();
        if (r && r.then) r.then(function (res) {
          if (line) {
            var msg = [];
            if (res && res.notifications === false) msg.push("الإشعارات غير مسموحة — اسمح بها للتطبيق من إعدادات الهاتف");
            msg.push(res && res.audio ? "يُشغّل الصوت الآن" : "الصوت لم يُنزَّل بعد — سيعمل تلقائيًا بعد اكتمال التنزيل");
            line.textContent = msg.join(" · ");
          }
          setTimeout(refreshStatus, 4000);
        }).catch(function () {});
      } catch (e) {}
      setTimeout(refreshStatus, 1200);
    });
    page.appendChild(el);
    refreshStatus();
  }


  // في التطبيق: التذكيرات تظهر كإشعار نظام بنفس هوية التطبيق (أيقونة، اسم، لون، نص كامل)
  try {
    if (P.notify) {
      var NativeNotification = function (title, opts) {
        var o = opts || {};
        try {
          P.notify({
            title: String(title || ""),
            body: String(o.body || ""),
            type: String(o.type || o.tag || ""),
            emoji: String(o.emoji || ""),
            desc: String(o.desc || ""),
            page: String(o.page || "")
          });
        } catch (e) {}
        this.close = function () {};
      };
      NativeNotification.permission = "granted";
      NativeNotification.requestPermission = function () { return Promise.resolve("granted"); };
      window.Notification = NativeNotification;
    }
  } catch (e) {}

  /* حالة قناة الإشعار الفعلية كما يراها أندرويد: قد يخالف اختيار المستخدم
     إن غيّرها من إعدادات الهاتف، فالقناة لا تتغير بعد إنشائها. */
  window.rqNotifState = function (cb) {
    try {
      if (!P.notifState) { cb(null); return; }
      P.notifState().then(cb).catch(function () { cb(null); });
    } catch (e) { cb(null); }
  };
  window.rqOpenNotifSettings = function () {
    try { if (P.openNotifSettings) P.openNotifSettings(); } catch (e) {}
  };

  /* إذن الإشعارات: يطلب الإذن من أندرويد إن كان ممكنًا، وإلا يفتح شاشة إشعارات التطبيق.
     يعيد الحالة الحقيقية كما يراها النظام. */
  window.rqRequestNotif = function () {
    try { if (!P || !P.notifPerm) return null; return P.notifPerm(); } catch (e) { return null; }
  };

  /* شريط مواقيت الصلاة: {on:true|false} للتغيير، وبدون on لقراءة الحالة فقط. */
  /* يدفع المواقيت والجدولة إلى الطرف الأصلي فورًا (يُستدعى قبل إظهار الشريط) */
  window.rqPushAdhan = function () { try { push(); return true; } catch (e) { return false; } };

  /* نمرّر المواقيت مع كل استدعاء حتى تُحفظ في الهاتف قبل عرض الشريط */
  window.rqTimesBar = function (opts) {
    try {
      if (!P || !P.timesBar) return null;
      var o = opts || {};
      try { var l = times(); if (l.length) o.times = JSON.stringify(l); } catch (e) {}
      return P.timesBar(o);
    } catch (e) { return null; }
  };

  /* ---- الطبقة الأصلية للشبكة والصوت والموقع ----
     السبب: داخل التطبيق على أجهزة كثيرة يبقى جلب الموارد الخارجية من الويب فيو
     معلقًا بلا خطأ ولا نتيجة (التفسير لا يُحمَّل، والتلاوة لا تُسمع، والموقع لا يصل).
     فنمرّر هذه الطلبات من الطبقة الأصلية بمهلة واضحة، ونُرجع سببًا حقيقيًا بدل
     انتظار لا ينتهي. في المتصفح تبقى المسارات القديمة كما هي. */
  window.rqHttpGet = function (url) {
    return new Promise(function (res) {
      try {
        if (!P || !P.httpGet) { res(null); return; }
        P.httpGet({ url: String(url) }).then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  window.rqPlay = function (url, volume, name) {
    try {
      if (!P || !P.playUrl) return false;
      var args = { url: String(url), volume: Math.round(volume || 100) };
      if (name) args.name = String(name);
      window.__rqLastPlay = { url: String(url), volume: args.volume, at: Date.now(), result: null };
      P.playUrl(args).then(function (r) {
        window.__rqLastPlay.result = r || null;
      }).catch(function (e) {
        window.__rqLastPlay.result = { ok: false, error: String(e) };
      });
      return true;
    } catch (e) { return false; }
  };
  /* تشغيل الأذان المحفوظ على الجهاز (مدمج أو مُنزَّل): لا شبكة ولا انتظار.
     key = معرّف المؤذن؛ بدونه يُشغَّل الأذان المدمج الافتراضي. */
  window.rqPlayAsset = function (volume, key, name) {
    try {
      if (!P || !P.playAsset) return false;
      var args = { volume: Math.round(volume || 100) };
      if (key) args.key = String(key);
      if (name) args.name = String(name);
      window.__rqLastPlay = { url: "local:" + (key || "adhan-default"), volume: args.volume, at: Date.now(), result: null };
      P.playAsset(args).then(function (r) {
        window.__rqLastPlay.result = r || null;
      }).catch(function (e) {
        window.__rqLastPlay.result = { ok: false, error: String(e) };
      });
      return true;
    } catch (e) { return false; }
  };
  /* أذان محفوظ: ما هو موجود على الجهاز، ثم تنزيل مؤذن مرة واحدة */
  window.rqAdhanState = function () {
    return new Promise(function (res) {
      try {
        if (!P || !P.adhanState) { res(null); return; }
        P.adhanState().then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  window.rqAdhanDl = function (key, url, wifi) {
    return new Promise(function (res) {
      try {
        if (!P || !P.adhanDl) { res(null); return; }
        P.adhanDl({ key: String(key || ""), url: String(url || ""), wifi: !!wifi }).then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  window.rqAdhanDlStatus = function () {
    return new Promise(function (res) {
      try {
        if (!P || !P.adhanDlStatus) { res(null); return; }
        P.adhanDlStatus().then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  window.rqAdhanDlCancel = function () { try { if (P && P.adhanDlCancel) P.adhanDlCancel(); } catch (e) {} };
  window.rqAdhanDel = function (key) {
    return new Promise(function (res) {
      try {
        if (!P || !P.adhanDel) { res(null); return; }
        P.adhanDel({ key: String(key || "") }).then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };

  /* فحص كل المضيفين بالتوازي */
  window.rqNetDiagAll = function (urls) {
    return new Promise(function (res) {
      try {
        if (!P || !P.diagNetAll) { res(null); return; }
        P.diagNetAll({ urls: JSON.stringify(urls || []) }).then(function (r) {
          res(r && r.hosts ? r.hosts : null);
        }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  /* تشخيص الصوت من الطبقة الأصلية: حالة المشغّل والمسار الصوتي وأي خطأ */
  window.rqAudioDiag = function () {
    return new Promise(function (res) {
      try {
        if (!P || !P.audioDiag) { res(null); return; }
        P.audioDiag().then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  window.rqStopAudio = function () { try { if (P && P.stopAudio) P.stopAudio(); } catch (e) {} };
  /* المشغّل الأصلي لا يرسل حدث «انتهى» إلى الصفحة، فيبقى زر التشغيل على «إيقاف»
     بلا صوت. نسأله كل ثانية، ونُبلّغ الصفحة عند الانتهاء أو الخطأ. */
  var watchTimer = null;
  window.rqWatchPlayback = function (done) {
    if (watchTimer) { clearInterval(watchTimer); watchTimer = null; }
    if (!window.rqAudioDiag) return;
    var t0 = Date.now();
    watchTimer = setInterval(function () {
      window.rqAudioDiag().then(function (d) {
        var st = d && d.state;
        if (!st) return;
        var ended = (st === "completed" || st === "stopped" || st === "idle" || st === "error");
        if (ended || Date.now() - t0 > 900000) {
          clearInterval(watchTimer); watchTimer = null;
          try { if (typeof done === "function") done(st); } catch (e) {}
        }
      }).catch(function () {});
    }, 1200);
  };
  window.rqWatchStop = function () { if (watchTimer) { clearInterval(watchTimer); watchTimer = null; } };
  /* زر «إيقاف» في إشعار الأذان يوقف الصوت في الطبقة الأصلية، ويُبلّغ الصفحة
     لتوقف أيضًا إن كانت هي التي تشغّل (مسار الويب). */
  try {
    if (P && P.addListener) P.addListener("adhanStopped", function () {
      try { if (window.__rqStopAudio) window.__rqStopAudio(); } catch (e) {}
    });
  } catch (e) {}
  /* اسم المكان من الإحداثيات (بلد، محافظة، مدينة) من مترجم عناوين الهاتف */
  window.rqGeocode = function (lat, lon) {
    return new Promise(function (res) {
      try {
        if (!P || !P.geocode) { res(null); return; }
        P.geocode({ lat: Number(lat), lon: Number(lon) }).then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  window.rqLoc = function () {
    return new Promise(function (res) {
      try {
        if (!P || !P.getLocation) { res(null); return; }
        P.getLocation().then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  window.rqNetDiag = function (url) {
    return new Promise(function (res) {
      try {
        if (!P || !P.diagNet) { res(null); return; }
        P.diagNet({ url: String(url || "https://cdn.aladhan.com/audio/adhans/a7.mp3") })
          .then(function (r) { res(r || null); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  };
  /* حفظ الموقع في المخزنين: مخزن التطبيق (RQ.loc) ومخزن الأذان القديم */
  window.rqSaveLoc = function (lat, lon, city) {
    var o = { lat: lat, lon: lon, city: city || "موقعي الحالي" };
    try { RQ.LS("loc", o); } catch (e) {}
    try { localStorage.setItem("sakinaLoc", JSON.stringify({ lat: lat, lon: lon })); } catch (e) {}
    return o;
  };

  /* النطق داخل التطبيق: WebView لا يدعم speechSynthesis، فنمرّر النص إلى
     محرك النطق في أندرويد. يعيد false إن لم يكن الجسر موجودًا. */
  window.rqSpeak = function (text) {
    try {
      if (!P || !P.speak) return false;
      P.speak({ text: String(text || "") });
      return true;
    } catch (e) { return false; }
  };

  /* صوت التنبيه: الملف المحفوظ داخل التطبيق أولًا، ثم النطق الآلي.
     يعيد false إن لم يكن الجسر موجودًا (متصفح)، فتتكفل الصفحة بالصوت. */
  window.rqPlayVoice = function (file, text) {
    try {
      if (!P || !P.playVoice) return false;
      P.playVoice({ file: String(file || ""), text: String(text || "") });
      return true;
    } catch (e) { return false; }
  };

  push();
  window.rqPushSchedule = push;
  window.addEventListener("load", push);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) push(); });
  setTimeout(push, 5000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", card); else card();
})();
