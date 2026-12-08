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
