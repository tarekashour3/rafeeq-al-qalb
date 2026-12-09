/* رَفِيقُ الْقَلْبِ — offline.js
   تنزيل التلاوات إلى مساحة التطبيق الخاصة ليُسمع المصحف بلا إنترنت.
   في المتصفح لا يوجد تنزيل: الاستماع يبقى بالبث. */
(function () {
  "use strict";
  var P = null;
  try {
    P = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.RqAdhan) || null;
  } catch (e) { P = null; }

  var AR = function (n) { return (window.RQ && RQ.AR) ? RQ.AR(n) : String(n); };
  function LS(k, d) {
    try { var v = localStorage.getItem("rq_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
  }
  function SET(k, v) { try { localStorage.setItem("rq_" + k, JSON.stringify(v)); } catch (e) {} }
  function el(id) { return document.getElementById(id); }

  /* تقدير الحجم: متوسط البايت للآية، مقيسًا من تلاوة العفاسي على نفس السيرفر */
  /* مقيسة من تلاوة العفاسي نفسها: سورة الكهف ٣٢ ميجا لـ١١٠ آيات على ١٢٨
     (١٦ ك.بايت/ثانية × ١٨ ثانية للآية في المتوسط) */
  /* مقيسة فعليًا: ٦٤ نموذجًا موزّعة على المصحف من cdn.islamic.network
     (العفاسي) = ١٣٠١٣٤ بايت/آية على ٦٤، و٢٥٨٧٠٥ على ١٢٨ */
  var AVG = { 64: 130134, 128: 258705 };
  var TOTAL = 6236;

  var bit = LS("dl_bit", 64), wifi = LS("dl_wifi", true), rec = LS("reciter", "ar.alafasy");
  var Q = null, starts = {}, have = {}, running = false, timer = null;

  function mb(b) {
    var m = b / 1048576;
    return AR(m >= 10 ? Math.round(m) : Math.round(m * 10) / 10) + " ميجا";
  }
  function toast(m) {
    var t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = m; t.classList.add("show");
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  function computeStarts() {
    var n = 1;
    for (var i = 0; i < Q.surahs.length; i++) {
      starts[Q.surahs[i].n] = n;
      n += Q.surahs[i].count;
    }
  }

  function sureOf(from, to) {
    var c = 0;
    for (var n = from; n <= to; n++) if (have[n]) c++;
    return c;
  }

  /* ——— القرّاء ——— */
  function renderReciters() {
    var list = window.RECITERS || [];
    var box = el("recList");
    if (!box) return;
    var full = TOTAL * AVG[bit];
    box.innerHTML = list.map(function (r) {
      var on = r[0] === rec;
      return '<div class="card' + (on ? " gold" : "") + '" style="margin-bottom:8px">' +
        '<div style="display:flex;align-items:center;gap:10px">' +
        '<div style="flex:1"><b>' + r[2] + "</b>" +
        '<div class="faint">المصحف كامل · ' + mb(full) + "</div>" +
        '<div class="faint" id="st_' + r[0] + '">—</div></div>' +
        '<button class="chip' + (on ? " on" : "") + '" data-pick="' + r[0] + '">' + (on ? "مختار ✓" : "اختر") + "</button>" +
        '<button class="chip" data-dl="' + r[0] + '">نزّل الكل</button>' +
        "</div></div>";
    }).join("");
    box.querySelectorAll("[data-pick]").forEach(function (b) {
      b.onclick = function () {
        rec = b.getAttribute("data-pick");
        SET("reciter", rec);
        renderReciters(); renderSurahs(); loadHave();
      };
    });
    box.querySelectorAll("[data-dl]").forEach(function (b) {
      b.onclick = function () {
        var who = b.getAttribute("data-dl");
        if (who !== rec) { rec = who; SET("reciter", rec); }
        var name = (list.filter(function (r) { return r[0] === who; })[0] || [])[2] || "";
        if (!confirm("تنزيل المصحف كاملًا بصوت " + name + " حوالي " + mb(TOTAL * AVG[bit]) + ". نبدأ؟")) return;
        start(1, TOTAL);
      };
    });
    paintRecStates();
  }

  function paintRecStates() {
    (window.RECITERS || []).forEach(function (r) {
      var box = el("st_" + r[0]);
      if (!box) return;
      if (!P || !P.dlHave) { box.textContent = "التنزيل داخل التطبيق فقط"; return; }
      P.dlHave({ reciter: r[0], bitrate: bit, from: 1, to: TOTAL }).then(function (x) {
        if (!x) return;
        var c = x.count || 0;
        box.textContent = c >= TOTAL ? "مُنزَّل بالكامل ✓" : (c ? "جزئي: " + AR(c) + " آية" : "غير مُنزَّل");
      }).catch(function () {});
    });
  }

  /* ——— السور ——— */
  function renderSurahs() {
    var box = el("surahList");
    if (!box || !Q) return;
    var q = (el("q") && el("q").value || "").trim();
    box.innerHTML = Q.surahs.filter(function (s) {
      return !q || RQ.plainName(s.name).indexOf(RQ.plainName(q)) >= 0;
    }).map(function (s) {
      var from = starts[s.n], to = from + s.count - 1;
      var got = sureOf(from, to), all = got >= s.count;
      var size = mb(s.count * AVG[bit]);
      return '<div class="srow"><span class="main"><b>' + RQ.plainName(s.name) + "</b>" +
        '<span class="faint">' + AR(s.count) + " آية · " + size +
        (got && !all ? " · مُنزَّل " + AR(got) : "") + "</span></span>" +
        (all
          ? '<button class="chip on" data-del="' + s.n + '">مُنزَّل ✓</button>'
          : '<button class="chip" data-one="' + s.n + '">' + (got ? "أكمل" : "نزّل") + "</button>") +
        "</div>";
    }).join("") || '<div class="faint">لا سورة بهذا الاسم</div>';
    box.querySelectorAll("[data-one]").forEach(function (b) {
      b.onclick = function () {
        var n = +b.getAttribute("data-one"), s = Q.surahs[n - 1];
        start(starts[n], starts[n] + s.count - 1);
      };
    });
    box.querySelectorAll("[data-del]").forEach(function (b) {
      b.onclick = function () {
        var n = +b.getAttribute("data-del"), s = Q.surahs[n - 1];
        if (!confirm("حذف تلاوة سورة " + RQ.plainName(s.name) + " من الهاتف؟")) return;
        P.dlDelete({ reciter: rec, bitrate: bit, from: starts[n], to: starts[n] + s.count - 1 })
          .then(function () { return loadHave(); }).catch(function () {});
      };
    });
  }

  /* ——— التنزيل ——— */
  function start(from, to) {
    if (!P || !P.dlStart) { toast("التنزيل داخل التطبيق فقط"); return; }
    P.dlStart({ reciter: rec, bitrate: bit, from: from, to: to, wifi: wifi }).then(function (r) {
      var e = (r && r.error) || "";
      if (e === "wifi") { toast("الخيار: الواي فاي فقط — اتصل بالواي فاي أو أوقف الخيار"); return; }
      if (e === "space") { toast("المساحة في الهاتف لا تكفي"); return; }
      if (e === "running") { toast("فيه تنزيل شغال بالفعل"); return; }
      running = true;
      el("progCard").classList.remove("hidden");
      el("progTitle").textContent = "جارٍ التنزيل";
      el("progLine").textContent = "—";
      el("progBar").style.width = "0%";
      if (timer) clearInterval(timer);
      timer = setInterval(tick, 1000);
      tick();
    }).catch(function () { toast("تعذّر بدء التنزيل"); });
  }

  function tick() {
    if (!P || !P.dlStatus) return;
    P.dlStatus().then(function (s) {
      if (!s) return;
      var total = s.total || 0, done = s.done || 0;
      var pct = total ? Math.round(done * 100 / total) : 0;
      el("progBar").style.width = pct + "%";
      el("progLine").textContent = AR(done) + " من " + AR(total) + " · " + AR(pct) + "% · " + mb(s.bytes || 0);
      if (!s.running) {
        running = false;
        clearInterval(timer); timer = null;
        el("progCard").classList.add("hidden");
        var e = s.error || "";
        if (e === "space") toast("توقّف التنزيل: المساحة لا تكفي");
        else if (e === "net") toast("توقّف التنزيل: تعذّر الاتصال بالسيرفر");
        else if (done < total) toast("أُوقف التنزيل");
        else toast("تم التنزيل");
        loadHave(); space();
      }
    }).catch(function () {});
  }

  function loadHave() {
    if (!P || !P.dlList) { renderSurahs(); return Promise.resolve(); }
    return P.dlList({ reciter: rec, bitrate: bit }).then(function (r) {
      have = {};
      (r && r.items || []).forEach(function (n) { have[n] = 1; });
      renderSurahs(); paintRecStates();
    }).catch(function () {});
  }

  function space() {
    if (!P || !P.dlSpace) return;
    P.dlSpace().then(function (r) {
      if (!r) return;
      var free = r.free;
      var line = free >= 0 ? "المساحة المتاحة: " + mb(free) : "";
      if (free >= 0 && free < TOTAL * AVG[bit]) line += " · أقل من حجم مصحف كامل";
      if (!r.wifi) line += " · لست على الواي فاي";
      el("spaceTxt").textContent = line;
    }).catch(function () {});
  }

  /* ——— بدء ——— */
  (function boot() {
    el("qChips").querySelectorAll("button").forEach(function (b) {
      b.classList.toggle("on", +b.dataset.b === bit);
      b.onclick = function () {
        bit = +b.dataset.b; SET("dl_bit", bit);
        var h=el("qHint");
        if(h) h.textContent = bit===128 ? "١٢٨ أوضح وأثقل — ضِعف الحجم" : "٦٤ يعطي نصف الحجم — موصى به";
        el("qChips").querySelectorAll("button").forEach(function (x) {
          x.classList.toggle("on", +x.dataset.b === bit);
        });
        renderReciters(); renderSurahs(); loadHave(); space();
      };
    });
    var sw = el("wifiSw");
    if (sw) {
      sw.checked = !!wifi;
      sw.onchange = function () { wifi = !!sw.checked; SET("dl_wifi", wifi); };
    }
    el("progCancel").onclick = function () { try { P && P.dlCancel && P.dlCancel(); } catch (e) {} };
    el("q").oninput = function () { renderSurahs(); };
    if (!P || !P.dlStart) el("noApp").classList.remove("hidden");
    fetch("data/quran.json").then(function (r) { return r.json(); }).then(function (q) {
      Q = q; computeStarts(); renderSurahs(); loadHave();
    }).catch(function () {});
    renderReciters(); space();
  })();
})();
