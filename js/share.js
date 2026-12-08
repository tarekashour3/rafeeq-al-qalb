/* روابط المشاركة يجب أن تفتح على الموقع العام، لا على https://localhost
   (داخل تطبيق أندرويد يُقدَّم التطبيق من https://localhost، فيخرج الرابط
   المُشارَك معطوبًا عند من يستقبله). RQ_BASE() تُرجع الموقع العام في هذه
   الحالة، وعنوان الصفحة نفسه في المتصفح. */
(function () {
  var SITE = "https://tarekashour3.github.io/rafeeq-al-qalb/";
  window.RQ_SITE = SITE;
  window.RQ_BASE = function () {
    var o = "", p = "";
    try { o = location.origin || ""; p = location.pathname || ""; } catch (e) {}
    var local = !o || o === "null" || /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(o);
    if (local || /^(file|capacitor|ionic):/i.test(o)) return SITE;
    return o + p.replace(/[^/]*$/, "");
  };
  /* عنوان الصفحة نفسها (لروابط فيها ?b= أو ?d= أو #/...) */
  window.RQ_PAGE = function () {
    var o = "", p = "";
    try { o = location.origin || ""; p = location.pathname || ""; } catch (e) {}
    var local = !o || o === "null" || /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(o);
    if (local || /^(file|capacitor|ionic):/i.test(o)) return SITE + p.replace(/^\/+/, "");
    return o + p;
  };
})();
