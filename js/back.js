/* زر الرجوع في الهاتف: يمشي داخل التطبيق أولًا (نافذة مفتوحة، ثم وجهة داخلية،
   ثم تاريخ التصفح) ولا يخرج من القسم فجأة. تُنادى من الطبقة الأصلية عبر
   MainActivity.onBackPressed، وتُرجع true إذا تعاملت مع الضغط. */
(function () {
  "use strict";
  var OVERLAY = /(sheet|drawer|modal|popup|overlay|backdrop)/i;

  function closeTopOverlay() {
    var all = document.querySelectorAll(".open"), i, el, hit = null;
    for (i = 0; i < all.length; i++) {
      el = all[i];
      if (el.tagName === "NAV" || el.classList.contains("bottomnav") || el.classList.contains("rqnav")) continue;
      if (OVERLAY.test(el.className || "")) hit = el;
    }
    if (!hit) return false;
    /* كل طبقات نفس النافذة تُغلق معًا (الخلفية + الصفيحة) */
    var grp = document.querySelectorAll(".sheet.open, .sheet-back.open, .sheet-bg.open, .backdrop.open");
    for (i = 0; i < grp.length; i++) grp[i].classList.remove("open");
    hit.classList.remove("open");
    return true;
  }

  window.rqBack = function () {
    /* الصفحة نفسها أولًا: وجهات داخلية تسجّلها بنفسها */
    if (typeof window.rqBackPage === "function") {
      try { if (window.rqBackPage() === true) return true; } catch (e) {}
    }
    if (closeTopOverlay()) return true;
    if (location.hash && location.hash.length > 1) {
      try { history.back(); return true; } catch (e) {}
    }
    return false;
  };
})();

/* ================= الشريط العلوي الموحّد =================
   نسخة واحدة يبنيها كل من core.js (الصفحات الحديثة) و legacy.js (الصفحات القديمة)
   و azkar/hadith. لا جرس تذكيرات ولا زر رئيسية: الشريط السفلي فيه الرئيسية.
   أيقونة المظهر نصف دائرة مملوءة، لا مسجد، حتى لا تشبه اللوجو. */
(function () {
  "use strict";
  if (window.RQTB) return;

  var ICON = {
    appearance: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none"/>',
    bell: '<path d="M18 8.5a6 6 0 10-12 0c0 6.5-2.5 8.5-2.5 8.5h17S18 15 18 8.5"/><path d="M13.7 20.5a2 2 0 01-3.4 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
  };

  var THEMES = [
    { id: "dark",  label: "الزمردي الذهبي", color: "#d9b44a" },
    { id: "night", label: "سكينة الليل",    color: "#9ec5ff" },
    { id: "warm",  label: "دفء الطمأنينة",  color: "#e2b36b" },
    { id: "light", label: "النهاري الفاتح", color: "#8a6d1f" }
  ];

  function curTheme() {
    var t = "dark";
    try {
      var raw = localStorage.getItem("rq_theme");
      t = raw ? JSON.parse(raw) : "dark";
    } catch (e) { t = localStorage.getItem("rq_theme") || "dark"; }
    t = String(t).replace(/"/g, "");
    return THEMES.some(function (x) { return x.id === t; }) ? t : "dark";
  }

  function setTheme(id) {
    var v = THEMES.some(function (x) { return x.id === id; }) ? id : "dark";
    try { localStorage.setItem("rq_theme", JSON.stringify(v)); } catch (e) {}
    document.documentElement.dataset.theme = v;
    close();
    window.dispatchEvent(new CustomEvent("rq:themechange", { detail: { theme: v } }));
  }

  /* الشريط: العنوان + زر المظهر + الترس. أي زر إضافي يمرَّر في extras */
  function bar(title, sub, opt) {
    opt = opt || {};
    var tc = opt.titleClass || "title";
    var bc = opt.btnClass || "iconbtn";
    var cls = tc;
    if (tc === "title" && String(title).indexOf("رَفِيقُ") === 0) cls += " wm";
    return '<div class="' + cls + '">' + title + (sub ? "<small>" + sub + "</small>" : "") + "</div>" +
      '<button type="button" class="' + bc + '" id="themeBtn" title="اختيار المظهر" aria-label="اختيار المظهر"><svg viewBox="0 0 24 24">' + ICON.appearance + "</svg></button>" +
      (opt.extras || "") +
      /* الجرس يفتح صفحة الإعدادات نفسها على قسم التذكير والإشعارات —
         مش صفحة تانية ولا مخزن تاني */
      '<a class="' + bc + '" href="settings.html#reminders" title="إعدادات التذكير والإشعارات" aria-label="إعدادات التذكير والإشعارات"><svg viewBox="0 0 24 24">' + ICON.bell + "</svg></a>" +
      '<a class="' + bc + '" href="settings.html" title="الإعدادات" aria-label="الإعدادات"><svg viewBox="0 0 24 24">' + ICON.gear + "</svg></a>";
  }

  function wire(root) {
    var btn = (root || document).querySelector("#themeBtn");
    if (!btn) return;
    btn.onclick = function (e) {
      e.stopPropagation();
      if (window.RQ && typeof RQ.openThemeMenu === "function") RQ.openThemeMenu(btn);
      else menu(btn);
    };
  }

  var menuEl = null;
  function close() {
    if (menuEl) { menuEl.remove(); menuEl = null; }
    document.removeEventListener("click", onDoc);
  }
  function onDoc(e) {
    if (!menuEl) return;
    if (e.target.closest("#themeMenu") || e.target.closest("#themeBtn") || e.target.closest("#quickThemeBtn")) return;
    close();
  }
  function menu(anchor) {
    if (menuEl) { close(); return; }
    var cur = curTheme();
    menuEl = document.createElement("div");
    menuEl.id = "themeMenu";
    menuEl.style.cssText = "position:fixed;z-index:85;min-width:200px;background:var(--card);border:1px solid var(--gold-line);border-radius:16px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,.45);direction:rtl";
    menuEl.innerHTML = THEMES.map(function (t) {
      var on = t.id === cur;
      return '<button type="button" data-theme-opt="' + t.id + '" style="width:100%;display:flex;align-items:center;gap:10px;padding:9px 12px;border:none;border-radius:11px;cursor:pointer;font-family:inherit;font-size:.84rem;text-align:right;color:' + (on ? "var(--gold)" : "var(--ink)") + ";background:" + (on ? "var(--gold-faint)" : "transparent") + ';font-weight:' + (on ? "700" : "500") + '">' +
        '<span style="width:12px;height:12px;border-radius:50%;background:' + t.color + ';border:1px solid var(--gold-line);flex:none"></span>' +
        '<span style="flex:1">' + t.label + "</span>" +
        '<span style="font-size:.78rem;color:var(--gold)">' + (on ? "✓" : "") + "</span></button>";
    }).join("");
    document.body.appendChild(menuEl);

    var r = anchor ? anchor.getBoundingClientRect() : { left: 16, bottom: 58 };
    menuEl.style.top = Math.min(window.innerHeight - 210, (r.bottom || 58) + 8) + "px";
    menuEl.style.left = Math.max(12, Math.min(window.innerWidth - 216, r.left || 16)) + "px";

    menuEl.querySelectorAll("[data-theme-opt]").forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); setTheme(b.dataset.themeOpt); };
    });
    setTimeout(function () { document.addEventListener("click", onDoc); }, 0);
  }

  window.RQTB = { bar: bar, wire: wire, menu: menu, close: close, setTheme: setTheme, theme: curTheme, ICON: ICON, THEMES: THEMES };
})();
