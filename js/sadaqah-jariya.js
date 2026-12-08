/* رَفِيقُ الْقَلْبِ — sadaqah-jariya.js
   صفحة صدقة جارية: الاسم، والدعاء، والعدّادات. تعمل بلا إنترنت. */
(function () {
  "use strict";

  /* الدعاء: منقول حرفيًا من data/hadith-ara-muslim.min.json (صحيح مسلم ٢٢٣٢) */
  var DUA = "اللَّهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ وَعَافِهِ وَاعْفُ عَنْهُ وَأَكْرِمْ نُزُلَهُ وَوَسِّعْ مُدْخَلَهُ وَاغْسِلْهُ بِالْمَاءِ وَالثَّلْجِ وَالْبَرَدِ وَنَقِّهِ مِنَ الْخَطَايَا كَمَا نَقَّيْتَ الثَّوْبَ الأَبْيَضَ مِنَ الدَّنَسِ وَأَبْدِلْهُ دَارًا خَيْرًا مِنْ دَارِهِ وَأَهْلاً خَيْرًا مِنْ أَهْلِهِ وَزَوْجًا خَيْرًا مِنْ زَوْجِهِ وَأَدْخِلْهُ الْجَنَّةَ وَأَعِذْهُ مِنْ عَذَابِ الْقَبْرِ أَوْ مِنْ عَذَابِ النَّارِ";

  /* تحويل الضمائر للمؤنث: نفس الكلمات، الضمير فقط (ه -> ها) */
  function femWord(w) {
    return w.replace(/(ه)([\u064F\u0650])$/, "$1َا");
  }
  /* الدعاء مشكول: الضمير في آخره هاء مضمومة أو مكسورة، فنحوّلها وحدها */
  function fem(s) {
    return s.split(" ").map(femWord).join(" ");
  }
  /* العدّادات بلا تشكيل: نحوّل آخر كلمة فقط، وفيها ضمير */
  var PRON = { "له": 1, "عنه": 1, "ارحمه": 1, "درجاته": 1 };
  function femLabel(t) {
    var w = t.split(" "), last = w[w.length - 1];
    if (!PRON[last]) return t;
    if (/اته$/.test(last)) w[w.length - 1] = last + "ا";
    else w[w.length - 1] = last.slice(0, -1) + "ها";
    return w.join(" ");
  }

  /* الدعاءان الآخران: منقولان حرفيًا من صفحته على masba7a.com */
  var SITE_DUA1 = "اللهم اجعل قبره روضة من رياض الجنة، ولا تجعله حفرة من حفر النار، اللهم افسح له في قبره مد بصره، وافرش قبره من فراش الجنة، اللهم أعذه من عذاب القبر، وجفاف الأرض على جنبيه، واملأ قبره بالرضا والنور، والفسحة والسرور.";
  var SITE_DUA2 = "اللهم ارحم موتانا وموتى المسلمين، اللهم ارحم موتانا وموتى المسلمين، اللهم من كان منهم محسناً فزد في حسناته، ومن كان منهم مسيئاً فتجاوز عن سيئاته، اللهم يمن كتابه، ويسر حسابه، وثقل في الحسنات ميزانه، وثبت على الصراط أقدامه، وأسكنه في أعلى الجنات، بجوار حبيبك ومصطفاك، صلى الله عليه وسلم";

  /* المؤنث في دعاء القبر: الضمير وحده */
  var SITE_FEM = { "قبره": "قبرها", "تجعله": "تجعلها", "له": "لها", "أعذه": "أعذها", "جنبيه": "جنبيها", "بصره": "بصرها" };
  function femSite(t) {
    return t.split(" ").map(function (w) {
      var tail = "", core = w.replace(/[،.:؛]+$/, function (m) { tail = m; return ""; });
      return (SITE_FEM[core] || core) + tail;
    }).join(" ");
  }

  var TARGET = 33;
  /* نصوص العدّادات كما في الصفحة التي أرسلها، بلا تشكيل */
  var LABELS = ["اللهم ارفع درجاته", "اللهم اعفُ عنه", "اللهم اغفر له", "اللهم ارحمه", "الله أكبر", "الحمدلله", "سبحان الله", "أستغفر الله", "لا إله إلا الله", "سبحان الله العظيم", "سبحان الله وبحمده", "لا حول ولا قوة الا بالله"];
  var CNT = LABELS.map(function (t, i) { return { k: "c" + i, m: t, f: femLabel(t) }; });

  function el(id) { return document.getElementById(id); }
  function AR(n) { return (window.RQ && RQ.AR) ? RQ.AR(n) : String(n); }
  function LS(k, d) {
    try { var v = localStorage.getItem("rq_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
  }
  function SET(k, v) { try { localStorage.setItem("rq_" + k, JSON.stringify(v)); } catch (e) {} }

  var name = "", g = "m", counts = LS("sj_cnt", {}) || {};

  function parseHash() {
    var h = (location.hash || "").replace(/^#/, "");
    if (!h) return null;
    var out = {}, parts = h.split("&");
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split("=");
      if (kv.length === 2) {
        try { out[kv[0]] = decodeURIComponent(kv[1].replace(/\+/g, " ")); } catch (e) { out[kv[0]] = ""; }
      }
    }
    return out.n ? out : null;
  }

  function paintName() {
    var shown = name.trim() || "…";
    var hn = el("heroName");
    if (hn) hn.classList.toggle("hidden", !name.trim());
    if (el("heroName")) el("heroName").textContent = shown;
    if (el("duaName")) el("duaName").textContent = shown;
    if (el("duaTitle")) el("duaTitle").textContent = "دعاء " + shown;
    if (el("call1")) el("call1").textContent = (g === "f") ? "لا تحرمها الدعاء" : "لا تحرمه الدعاء";
    if (el("duaText")) el("duaText").textContent = (g === "f") ? fem(DUA) : DUA;
    if (el("siteDua1")) el("siteDua1").textContent = (g === "f") ? femSite(SITE_DUA1) : SITE_DUA1;
    if (el("siteDua2")) el("siteDua2").textContent = SITE_DUA2;
    if (el("duaName2")) el("duaName2").textContent = shown;
    document.title = "رَفِيقُ الْقَلْبِ — صدقة جارية" + (name.trim() ? " — " + name.trim() : "");
  }

  function paintCounters() {
    var box = el("counters");
    if (!box) return;
    box.querySelectorAll("[data-k]").forEach(function (row) {
      var k = row.getAttribute("data-k");
      var c = CNT.filter(function (x) { return x.k === k; })[0];
      if (!c) return;
      var lab = row.querySelector(".sj-lab");
      if (lab) lab.textContent = (g === "f") ? c.f : c.m;
      var n = counts[k] || 0;
      var num = row.querySelector(".sj-num");
      if (num) num.textContent = AR(n) + " من " + AR(TARGET);
      var bar = row.querySelector(".sj-bar i");
      if (bar) bar.style.width = Math.min(100, Math.round(n * 100 / TARGET)) + "%";
      row.classList.toggle("done", n >= TARGET);
    });
  }

  function bump(row) {
    var k = row.getAttribute("data-k");
    counts[k] = (counts[k] || 0) + 1;
    SET("sj_cnt", counts);
    var n = counts[k];
    var num = row.querySelector(".sj-num");
    if (num) num.textContent = AR(n) + " من " + AR(TARGET);
    var bar = row.querySelector(".sj-bar i");
    if (bar) bar.style.width = Math.min(100, Math.round(n * 100 / TARGET)) + "%";
    row.classList.toggle("done", n >= TARGET);
  }

  function build() {
    var box = el("counters");
    if (!box) return;
    box.innerHTML = CNT.map(function (c) {
      return '<div class="sj-cnt" data-k="' + c.k + '" role="button" tabindex="0">' +
        '<div class="sj-lab">' + c.m + "</div>" +
        '<div class="sj-num">٠ من ٣٣</div>' +
        '<div class="sj-bar"><i style="width:0%"></i></div>' +
        "</div>";
    }).join("");
    box.querySelectorAll("[data-k]").forEach(function (row) {
      row.onclick = function () { bump(row); };
    });
  }

  function shareLink() {
    var base = (window.RQ_BASE ? RQ_BASE() : location.origin + location.pathname.replace(/[^/]*$/, "")) + "sadaqah-jariya.html";
    return base + "#n=" + encodeURIComponent(name.trim()) + "&g=" + g;
  }

  function boot() {
    var h = parseHash(), saved = LS("sj_name", null);
    if (h) { name = h.n; g = (h.g === "f") ? "f" : "m"; }
    else if (saved) { name = saved.n || ""; g = (saved.g === "f") ? "f" : "m"; }

    var nm = el("nm");
    nm.value = name;
    nm.oninput = function () { name = nm.value; SET("sj_name", { n: name, g: g }); paintName(); };

    el("gChips").querySelectorAll("button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-g") === g);
      b.onclick = function () {
        g = b.getAttribute("data-g");
        SET("sj_name", { n: name, g: g });
        el("gChips").querySelectorAll("button").forEach(function (x) {
          x.classList.toggle("on", x.getAttribute("data-g") === g);
        });
        paintName(); paintCounters();
      };
    });

    if (h) { el("nameCard").classList.add("hidden"); el("editRow").classList.remove("hidden"); }
    el("editBtn").onclick = function () {
      el("nameCard").classList.toggle("hidden");
      if (!el("nameCard").classList.contains("hidden")) el("nm").focus();
    };

    el("resetAll").onclick = function () { counts = {}; SET("sj_cnt", counts); paintCounters(); };

    el("shareBtn").onclick = function () {
      var t = "صدقة جارية — " + (name.trim() || "لمتوفى") + "\n" + shareLink();
      if (window.RQ && RQ.shareText) RQ.shareText(t);
    };

    document.querySelectorAll("#surahCards .srow").forEach(function (row) {
      row.onclick = function () { location.href = "mushaf.html?a=" + row.getAttribute("data-s") + ":1"; };
    });

    build(); paintName(); paintCounters();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
