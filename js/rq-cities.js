/* اختيار المدينة يدويًا.
   السبب: على بعض الأجهزة لا يصل تحديد الموقع (إذن مرفوض، أو لا يوجد إشارة داخل البيت).
   في هذه الحالة لا يصح أن يبقى الموقع على القاهرة بصمت، لأن من يسكن الصعيد ستأتي
   مواقيت الصلاة عنده خاطئة. فنعرض عليه أقرب مدينة، ويُحفظ موقعها في المخزنين
   نفسهما اللذين يقرأ منهما الأذان وجدولة المنبّهات.
   الإحداثيات مأخوذة من إحداثيات مركز كل مدينة (ويكيبيديا/OpenStreetMap). */
(function () {
  var C = [
    ["القاهرة", 30.0444, 31.2358],
    ["الجيزة", 29.9870, 31.2118],
    ["الإسكندرية", 31.1975, 29.8925],
    ["بورسعيد", 31.2625, 32.3061],
    ["السويس", 29.9667, 32.5500],
    ["الإسماعيلية", 30.5833, 32.2667],
    ["دمياط", 31.4167, 31.8214],
    ["المنصورة", 31.0500, 31.3833],
    ["طنطا", 30.7833, 31.0000],
    ["الزقازيق", 30.5667, 31.5000],
    ["الفيوم", 29.3084, 30.8441],
    ["بني سويف", 29.0667, 31.0833],
    ["المنيا", 28.1194, 30.7444],
    ["أسيوط", 27.1833, 31.1667],
    ["سوهاج", 26.5576, 31.6969],
    ["قنا", 26.1667, 32.7167],
    ["الأقصر", 25.6967, 32.6444],
    ["أسوان", 24.0889, 32.8997],
    ["الغردقة", 27.2578, 33.8117],
    ["شرم الشيخ", 27.9150, 34.3275],
    ["مرسى مطروح", 31.3529, 27.2395]
  ];
  window.RQ_CITIES = C.map(function (x) { return { name: x[0], lat: x[1], lon: x[2] }; });

  /* يعيد Promise: {name,lat,lon} عند الاختيار، أو null عند الإلغاء */
  window.rqCityPicker = function () {
    return new Promise(function (resolve) {
      var old = document.getElementById("rqCityWrap");
      if (old) old.parentNode.removeChild(old);

      var wrap = document.createElement("div");
      wrap.id = "rqCityWrap";
      wrap.setAttribute("dir", "rtl");
      wrap.setAttribute("style", "position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center");

      var card = document.createElement("div");
      card.setAttribute("style", "box-sizing:border-box;width:100%;max-width:560px;max-height:82vh;overflow:auto;background:#fff;color:#12331f;border-radius:20px 20px 0 0;padding:18px 16px 22px;box-shadow:0 -10px 34px rgba(0,0,0,.3);font-family:inherit;direction:rtl;text-align:right");

      var h = document.createElement("div");
      h.setAttribute("style", "font-weight:700;font-size:17px;margin-bottom:6px");
      h.textContent = "اختر مدينتك";
      var p = document.createElement("div");
      p.setAttribute("style", "font-size:13px;line-height:1.7;opacity:.75;margin-bottom:12px");
      p.textContent = "لم يصل تحديد الموقع. اختر أقرب مدينة لك، وستُحسب مواقيت الصلاة والأذان على موقعها.";

      var sel = document.createElement("select");
      sel.id = "rqCitySel";
      sel.setAttribute("style", "box-sizing:border-box;width:100%;padding:12px;border-radius:12px;border:1px solid rgba(0,0,0,.18);font:inherit;font-size:16px;background:#fff;color:#12331f");
      C.forEach(function (x, i) {
        var o = document.createElement("option");
        o.value = String(i);
        o.textContent = x[0];
        sel.appendChild(o);
      });

      var row = document.createElement("div");
      row.setAttribute("style", "display:flex;gap:8px;margin-top:14px");
      var ok = document.createElement("button");
      ok.id = "rqCityOk";
      ok.type = "button";
      ok.setAttribute("style", "flex:1;padding:13px;border:0;border-radius:12px;background:#1f6b45;color:#fff;font:inherit;font-size:16px;font-weight:700");
      ok.textContent = "احفظ المدينة";
      var no = document.createElement("button");
      no.id = "rqCityNo";
      no.type = "button";
      no.setAttribute("style", "padding:13px 18px;border:1px solid rgba(0,0,0,.18);border-radius:12px;background:transparent;color:inherit;font:inherit;font-size:16px");
      no.textContent = "إلغاء";

      function done(v) {
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        resolve(v);
      }
      ok.addEventListener("click", function () {
        var x = C[+sel.value] || C[0];
        done({ name: x[0], lat: x[1], lon: x[2] });
      });
      no.addEventListener("click", function () { done(null); });
      wrap.addEventListener("click", function (e) { if (e.target === wrap) done(null); });

      row.appendChild(ok);
      row.appendChild(no);
      card.appendChild(h);
      card.appendChild(p);
      card.appendChild(sel);
      card.appendChild(row);
      wrap.appendChild(card);
      document.body.appendChild(wrap);
      try { sel.focus(); } catch (e) {}
    });
  };
})();
