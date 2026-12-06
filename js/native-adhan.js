/* رَفِيقُ الْقَلْبِ — جسر الأذان مع تطبيق أندرويد.
   يعمل فقط داخل التطبيق (Capacitor). في المتصفح لا يفعل شيئًا. */
(function () {
  "use strict";
  var P = null;
  try { P = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.RqAdhan) || null; } catch (e) { P = null; }
  if (!P) return;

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
    toobar: MESHKA,
    shuaisha: ISLAMWEB + "1024.mp3?download=1",
    refaat: ISLAMWEB + "1027.mp3?download=1",
    husary: ISLAMWEB + "1030.mp3?download=1",
    ismail: ISLAMWEB + "4035.mp3?download=1"
  };
  var METHODS = { egypt: { f: 19.5, i: 17.5 }, mwl: { f: 18, i: 17 }, umm: { f: 18.5, i: 17.5 }, karachi: { f: 18, i: 18 }, isna: { f: 15, i: 15 } };
  var NAMES = { fajr: "الفجر", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء" };
  var DAYS = 35;

  function cfg() { try { return JSON.parse(localStorage.getItem("sakinaAdhanV2") || "{}") || {}; } catch (e) { return {}; } }
  function alertsOn() { try { return RQ.LS("adhan_alerts") !== false; } catch (e) { return true; } }

  function times() {
    var l = RQ.loc(), tz = RQ.tzOffset(), c = cfg();
    var m = METHODS[c.method] || METHODS.egypt;
    var o = { fajrAngle: m.f, ishaAngle: m.i, asrFactor: c.asr === "hanafi" ? 2 : 1, ishaMinutes: 0 };
    var now = Date.now(), out = [], d, day, t, k, at;
    for (d = 0; d < DAYS; d++) {
      day = new Date(); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + d);
      try { t = RQ.PT.compute(day, l.lat, l.lon, tz, o); } catch (e) { continue; }
      for (k in NAMES) {
        at = day.getTime() + Math.round(t[k] * 3600000);
        if (at > now + 120000) out.push({ t: at, k: k, n: NAMES[k] });
      }
    }
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  function push() {
    var c = cfg();
    var enabled = alertsOn() && c.enabled !== false;
    var url = FILES[c.muezzin] || FILES.alafasy1;
    try {
      P.schedule({ times: JSON.stringify(times()), enabled: !!enabled, audioUrl: url, volume: c.volume || 100 });
    } catch (e) {}
    setTimeout(refreshStatus, 1500);
  }

  function refreshStatus() {
    var el = document.getElementById("rqNativeStatus");
    if (!el || !P.status) return;
    try {
      P.status().then(function (s) {
        var parts = [];
        parts.push(s && s.enabled ? "مفعّل" : "متوقف");
        if (s && s.scheduled) parts.push(s.scheduled + " صلاة مجدولة");
        parts.push(s && s.audioCached ? "الصوت محفوظ على الجهاز" : "جارٍ تنزيل الصوت");
        el.textContent = parts.join(" · ");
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
      try { P.test(); } catch (e) {}
      setTimeout(refreshStatus, 1200);
    });
    page.appendChild(el);
    refreshStatus();
  }


  // في التطبيق: التذكيرات تظهر كإشعار نظام بنفس هوية التطبيق (أيقونة، اسم، لون، نص كامل)
  try {
    if (window.Notification && P.notify) {
      var NativeNotification = function (title, opts) {
        try { P.notify({ title: String(title || ""), body: String((opts && opts.body) || "") }); } catch (e) {}
        this.close = function () {};
      };
      NativeNotification.permission = "granted";
      NativeNotification.requestPermission = function () { return Promise.resolve("granted"); };
      window.Notification = NativeNotification;
    }
  } catch (e) {}

  push();
  window.addEventListener("load", push);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) push(); });
  setTimeout(push, 5000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", card); else card();
})();
