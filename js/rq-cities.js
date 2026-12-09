/* اختيار المدينة يدويًا.
   السبب: على بعض الأجهزة لا يصل تحديد الموقع (إذن مرفوض، أو لا يوجد إشارة داخل البيت).
   في هذه الحالة لا يصح أن يبقى الموقع على القاهرة بصمت، لأن من يسكن الصعيد ستأتي
   مواقيت الصلاة عنده خاطئة. فنعرض عليه محافظته، ويُحفظ مركزها في المخزنين
   نفسهما اللذين يقرأ منهما الأذان وجدولة المنبّهات.
   الإحداثيات: مدن التطبيق السابقة (ويكيبيديا/OpenStreetMap)، ومراكز المحافظات
   التي لم تكن في القائمة أُخذت من OpenStreetMap (بنها، شبين الكوم، كفر الشيخ،
   دمنهور، العريش، الخارجة). */
(function () {
  "use strict";

  /* [المحافظة، مركزها، خط العرض، خط الطول] — القاهرة والقليوبية أولًا */
  var G = [
    ["القاهرة",      "القاهرة",       30.0444, 31.2358],
    ["القليوبية",    "بنها",          30.4625, 31.1841],
    ["الجيزة",       "الجيزة",        29.9870, 31.2118],
    ["الإسكندرية",   "الإسكندرية",    31.1975, 29.8925],
    ["الدقهلية",     "المنصورة",      31.0500, 31.3833],
    ["الشرقية",      "الزقازيق",      30.5667, 31.5000],
    ["الغربية",      "طنطا",          30.7833, 31.0000],
    ["المنوفية",     "شبين الكوم",    30.5545, 31.0098],
    ["البحيرة",      "دمنهور",        31.0375, 30.4711],
    ["كفر الشيخ",    "كفر الشيخ",     31.1089, 30.9427],
    ["دمياط",        "دمياط",         31.4167, 31.8214],
    ["بورسعيد",      "بورسعيد",       31.2625, 32.3061],
    ["الإسماعيلية",  "الإسماعيلية",   30.5833, 32.2667],
    ["السويس",       "السويس",        29.9667, 32.5500],
    ["شمال سيناء",   "العريش",        31.1236, 33.7984],
    ["جنوب سيناء",   "شرم الشيخ",     27.9150, 34.3275],
    ["الفيوم",       "الفيوم",        29.3084, 30.8441],
    ["بني سويف",     "بني سويف",      29.0667, 31.0833],
    ["المنيا",       "المنيا",        28.1194, 30.7444],
    ["أسيوط",        "أسيوط",         27.1833, 31.1667],
    ["سوهاج",        "سوهاج",         26.5576, 31.6969],
    ["قنا",          "قنا",           26.1667, 32.7167],
    ["الأقصر",       "الأقصر",        25.6967, 32.6444],
    ["أسوان",        "أسوان",         24.0889, 32.8997],
    ["البحر الأحمر", "الغردقة",       27.2578, 33.8117],
    ["الوادي الجديد","الخارجة",       25.4523, 30.5416],
    ["مطروح",        "مرسى مطروح",    31.3529, 27.2395]
  ];

  window.RQ_GOVS = G.map(function (x) { return { gov: x[0], city: x[1], lat: x[2], lon: x[3] }; });
  window.RQ_CITIES = window.RQ_GOVS.map(function (x) {
    return { name: x.gov === x.city ? x.gov : x.gov + " — " + x.city, lat: x.lat, lon: x.lon };
  });

  /* تطبيع البحث العربي: تشكيل، وألف/همزة، وتاء مربوطة، وألف مقصورة */
  function norm(s) {
    return String(s || "")
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/^\s*محافظة\s+/, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function label(g) { return g.gov === g.city ? g.gov : g.gov + " — " + g.city; }

  function nearest() {
    var lat = null, lon = null;
    try {
      var l = (window.RQ && RQ.loc) ? RQ.loc() : null;
      if (l && typeof l.lat === "number") { lat = l.lat; lon = l.lon; }
    } catch (e) {}
    if (lat === null) return 0;
    var best = 0, bd = 1e9;
    for (var i = 0; i < G.length; i++) {
      var d = Math.pow(G[i][2] - lat, 2) + Math.pow(G[i][3] - lon, 2);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  var CSS = ""
    + "#rqCityWrap{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;direction:rtl}"
    + "#rqCityWrap .rqc-sheet{box-sizing:border-box;width:100%;max-width:560px;max-height:86vh;display:flex;flex-direction:column;"
    + "background:var(--card,#101f19);color:var(--ink,#f3efe4);border:1px solid var(--gold-line,rgba(217,180,74,.34));border-bottom:0;"
    + "border-radius:22px 22px 0 0;padding:10px 16px 18px;box-shadow:0 -14px 40px rgba(0,0,0,.55);font-family:inherit;text-align:right}"
    + "#rqCityWrap .rqc-grab{width:44px;height:4px;border-radius:4px;background:var(--gold-line,rgba(217,180,74,.34));margin:2px auto 10px;flex:none}"
    + "#rqCityWrap .rqc-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:none}"
    + "#rqCityWrap .rqc-title{font-size:1.05rem;font-weight:700;color:var(--gold,#d9b44a);margin:0}"
    + "#rqCityWrap .rqc-x{width:34px;height:34px;border-radius:11px;border:1px solid var(--gold-line,rgba(217,180,74,.34));"
    + "background:transparent;color:var(--gold,#d9b44a);display:grid;place-items:center;cursor:pointer;flex:none}"
    + "#rqCityWrap .rqc-x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}"
    + "#rqCityWrap .rqc-sub{font-size:.78rem;color:var(--ink-dim,#c2b9a3);line-height:1.7;margin:4px 0 12px;flex:none}"
    + "#rqCityWrap .rqc-search{display:flex;align-items:center;gap:8px;border:1px solid var(--gold-line,rgba(217,180,74,.34));"
    + "border-radius:14px;padding:10px 12px;background:var(--bg2,#0c1713);flex:none}"
    + "#rqCityWrap .rqc-search svg{width:18px;height:18px;fill:none;stroke:var(--gold,#d9b44a);stroke-width:1.7;flex:none}"
    + "#rqCityWrap .rqc-search input{flex:1;background:transparent;border:0;outline:0;color:var(--ink,#f3efe4);font:inherit;font-size:.92rem;min-width:0}"
    + "#rqCityWrap .rqc-search input::placeholder{color:var(--ink-faint,#8e8878)}"
    + "#rqCityWrap .rqc-list{overflow:auto;-webkit-overflow-scrolling:touch;margin-top:12px;border:1px solid var(--gold-line,rgba(217,180,74,.34));border-radius:14px}"
    + "#rqCityWrap .rqc-row{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;box-sizing:border-box;"
    + "padding:12px 14px;background:transparent;border:0;border-bottom:1px solid var(--gold-faint,rgba(217,180,74,.14));"
    + "color:var(--ink,#f3efe4);font:inherit;font-size:.92rem;text-align:right;cursor:pointer}"
    + "#rqCityWrap .rqc-row:last-child{border-bottom:0}"
    + "#rqCityWrap .rqc-row .rqc-n{font-weight:700;display:block}"
    + "#rqCityWrap .rqc-row .rqc-c{display:block;font-size:.72rem;color:var(--ink-faint,#8e8878);margin-top:2px}"
    + "#rqCityWrap .rqc-row.on{background:rgba(217,180,74,.10)}"
    + "#rqCityWrap .rqc-row.on .rqc-n{color:var(--gold,#d9b44a)}"
    + "#rqCityWrap .rqc-ck{width:22px;height:22px;border-radius:50%;border:1px solid var(--gold-line,rgba(217,180,74,.34));"
    + "display:grid;place-items:center;color:transparent;flex:none}"
    + "#rqCityWrap .rqc-row.on .rqc-ck{background:var(--gold,#d9b44a);border-color:var(--gold,#d9b44a);color:var(--bg,#09110e)}"
    + "#rqCityWrap .rqc-ck svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}"
    + "#rqCityWrap .rqc-empty{padding:16px 14px;font-size:.85rem;color:var(--ink-dim,#c2b9a3);text-align:center}"
    + "#rqCityWrap .rqc-foot{display:flex;gap:8px;margin-top:14px;flex:none}"
    + "#rqCityWrap .rqc-ok{flex:1;padding:13px;border:0;border-radius:14px;background:var(--gold,#d9b44a);"
    + "color:var(--bg,#09110e);font:inherit;font-size:.95rem;font-weight:700;cursor:pointer}"
    + "#rqCityWrap .rqc-no{flex:0 0 96px;padding:13px 8px;border:1px solid var(--gold-line,rgba(217,180,74,.34));border-radius:14px;"
    + "background:transparent;color:var(--gold,#d9b44a);font:inherit;font-size:.9rem;cursor:pointer}";

  var SVG = {
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    find: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>'
  };

  /* يعيد Promise: {name,lat,lon} عند الاختيار، أو null عند الإلغاء */
  window.rqCityPicker = function () {
    return new Promise(function (resolve) {
      var old = document.getElementById("rqCityWrap");
      if (old && old.parentNode) old.parentNode.removeChild(old);

      if (!document.getElementById("rqCityCss")) {
        var st = document.createElement("style");
        st.id = "rqCityCss";
        st.textContent = CSS;
        document.head.appendChild(st);
      }

      var sel = nearest();
      var shown = G.map(function (_, i) { return i; });

      var wrap = document.createElement("div");
      wrap.id = "rqCityWrap";
      wrap.setAttribute("dir", "rtl");

      var sheet = document.createElement("div");
      sheet.className = "rqc-sheet";
      sheet.innerHTML =
        '<div class="rqc-grab"></div>' +
        '<div class="rqc-head"><h2 class="rqc-title">اختر مدينتك</h2>' +
        '<button type="button" class="rqc-x" aria-label="إغلاق">' + SVG.x + '</button></div>' +
        '<div class="rqc-sub">اختر محافظتك، وستُحسب مواقيت الصلاة والأذان على مركزها.</div>' +
        '<div class="rqc-search">' + SVG.find + '<input type="search" inputmode="search" placeholder="ابحث عن محافظة أو مدينة" aria-label="بحث"></div>' +
        '<div class="rqc-list" role="listbox" aria-label="المحافظات"></div>' +
        '<div class="rqc-foot"><button type="button" class="rqc-ok">حفظ المدينة</button>' +
        '<button type="button" class="rqc-no">إلغاء</button></div>';

      var list = sheet.querySelector(".rqc-list");
      var input = sheet.querySelector("input");
      var prevOverflow = document.body.style.overflow;

      function paint() {
        var q = norm(input.value);
        shown = [];
        var html = "";
        for (var i = 0; i < G.length; i++) {
          var g = G[i];
          if (q && norm(g[0]).indexOf(q) === -1 && norm(g[1]).indexOf(q) === -1) continue;
          shown.push(i);
          var on = i === sel;
          html += '<button type="button" class="rqc-row' + (on ? " on" : "") + '" role="option" aria-selected="' + (on ? "true" : "false") + '" data-i="' + i + '">' +
            '<span><span class="rqc-n">' + g[0] + '</span><span class="rqc-c">' + (g[0] === g[1] ? "مركز المحافظة" : "مركز المحافظة: " + g[1]) + '</span></span>' +
            '<span class="rqc-ck">' + SVG.check + '</span></button>';
        }
        list.innerHTML = html || '<div class="rqc-empty">لا توجد محافظة بهذا الاسم</div>';
        var cur = list.querySelector(".rqc-row.on");
        if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: "nearest" }); } catch (e) {} }
      }

      function done(v) {
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        document.body.style.overflow = prevOverflow;
        document.removeEventListener("keydown", onKey);
        resolve(v);
      }
      function onKey(e) { if (e.key === "Escape") done(null); }

      list.addEventListener("click", function (e) {
        var row = e.target.closest ? e.target.closest(".rqc-row") : null;
        if (!row) return;
        sel = +row.getAttribute("data-i");
        paint();
      });
      input.addEventListener("input", paint);
      sheet.querySelector(".rqc-x").addEventListener("click", function () { done(null); });
      sheet.querySelector(".rqc-no").addEventListener("click", function () { done(null); });
      sheet.querySelector(".rqc-ok").addEventListener("click", function () {
        var g = G[sel] || G[0];
        done({ name: label({ gov: g[0], city: g[1] }), lat: g[2], lon: g[3] });
      });
      wrap.addEventListener("click", function (e) { if (e.target === wrap) done(null); });
      document.addEventListener("keydown", onKey);

      wrap.appendChild(sheet);
      document.body.appendChild(wrap);
      document.body.style.overflow = "hidden";
      paint();
      try { input.focus(); } catch (e) {}
    });
  };
})();
