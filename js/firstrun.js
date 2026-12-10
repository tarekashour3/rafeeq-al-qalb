/* أول تشغيل — شاشة واحدة تطلب الأذونات الأربعة بالترتيب: الإشعارات، المنبهات،
   البطارية، الموقع. القاعدة: كل خطوة مستقلة تمامًا. رفض أي واحدة ما بيوقفش
   التطبيق ولا بيمنع اللي بعدها، والمواقيت بتفضل على المدينة المحفوظة (القاهرة
   افتراضيًا) لو الموقع اترفض. الشاشة بتظهر مرة واحدة بس. */
(function () {
  'use strict';

  var P = null;
  try {
    P = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.RqAdhan) || null;
  } catch (e) { P = null; }
  if (!P || !P.perms || !window.RQ) return;   /* في المتصفح مفيش أذونات نظام */

  function readState() {
    try { return RQ.LS('firstrun') || {}; } catch (e) { return {}; }
  }

  var TXT = {
    notif: {
      idle: 'هنبعتلك تنبيه الذكر والتذكير الصوتي.',
      ok: 'مفعّلة ✓',
      no: 'مقفولة ✗ — دوس «تفعيل» واسمح من الشاشة اللي هتفتح'
    },
    exact: {
      idle: 'مفتاح «المنبهات والتذكيرات» في إعدادات أندرويد — من غيره التذكير بيتأخر أو مبيجيش.',
      ok: 'مفعّلة ✓',
      no: 'مقفولة ✗ — دوس «تفعيل»؛ لو المفتاح مش بيتغيّر شوف خطوات «الإعدادات المقيدة» تحت'
    },
    batt: {
      idle: 'عشان الموبايل ما يوقفش التذكيرات والتطبيق مقفول.',
      ok: 'التطبيق غير مقيّد ✓',
      no: 'مقيّد ✗ — دوس «تفعيل» واختار «غير مقيّد» أو «السماح»'
    },
    loc: {
      idle: 'المواقيت والقبلة على مكانك بالظبط.',
      ok: 'تم ✓ — المواقيت على مكانك',
      no: 'مش هتفرق — المواقيت هتتحسب على المدينة اللي مختارها'
    }
  };

  function boot() {
    if (readState().done === 1) return;

    var locSet = false, wrap, closed = false;

    var BTN = 'border:1px solid rgba(217,180,74,.4);background:rgba(217,180,74,.14);color:var(--gold,#d9b44a);' +
      'border-radius:10px;padding:6px 12px;font:700 .76rem inherit;cursor:pointer;white-space:nowrap';
    var NUM = 'flex:0 0 26px;height:26px;border-radius:50%;background:rgba(217,180,74,.14);color:var(--gold,#d9b44a);' +
      'display:flex;align-items:center;justify-content:center;font:700 .82rem inherit';

    function row(n, title, key, btn, extra) {
      return '<div style="border:1px solid rgba(217,180,74,.16);border-radius:14px;padding:10px;margin-bottom:9px">' +
        '<div style="display:flex;align-items:center;gap:8px">' +
        '<span style="' + NUM + '">' + n + '</span>' +
        '<b style="flex:1;font-size:.9rem;font-weight:800">' + title + '</b>' +
        (btn ? '<button data-act="' + key + '" style="' + BTN + '">' + btn + '</button>' : '') +
        '</div>' +
        '<div data-st="' + key + '" style="color:var(--ink-faint,#8e8878);font-size:.75rem;line-height:1.9;margin:6px 2px 0">' +
        TXT[key].idle + '</div>' + (extra || '') + '</div>';
    }

    var extraExact =
      '<div style="margin:8px 2px 0">' +
      '<button data-act="restrict" style="background:none;border:none;color:var(--gold,#d9b44a);' +
      'font:700 .74rem inherit;cursor:pointer;padding:0;text-decoration:underline">المفتاح مش بيتغيّر؟ خطوات «السماح بالإعدادات المقيدة»</button>' +
      '<div data-st2="restrict" style="display:none;color:var(--ink-dim,#c2b9a3);font-size:.74rem;line-height:2.1;margin-top:6px">' +
      'أندرويد بيمنع التطبيقات اللي مش من المتجر إنها تفتح المفتاح لوحدها، فالخطوات بإيدك:<br>' +
      '١. من «فتح الإعداد» دوس ⋮ فوق يمين.<br>' +
      '٢. اختار «السماح بالإعدادات المقيدة».<br>' +
      '٣. ارجع وشغّل مفتاح «المنبهات والتذكيرات».<br>' +
      '٤. لو المفتاح مش ظاهر: افتح «تطبيقات خاصة» أو «وصول خاص» ثم «المنبهات والتذكيرات».' +
      '<div style="margin-top:8px"><button data-act="appinfo" style="' + BTN + '">افتح معلومات التطبيق</button></div>' +
      '</div></div>';

    wrap = document.createElement('div');
    wrap.id = 'frWrap';
    wrap.setAttribute('dir', 'rtl');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;overflow:auto;background:rgba(2,6,4,.78);' +
      'display:flex;align-items:flex-start;justify-content:center;padding:18px 12px;font-family:inherit';
    wrap.innerHTML =
      '<div style="width:100%;max-width:430px;background:var(--card,#101f19);color:var(--ink,#f3efe4);' +
      'border:1px solid rgba(217,180,74,.3);border-radius:18px;padding:16px 14px;box-shadow:0 18px 40px rgba(0,0,0,.45)">' +
      '<div style="font:800 1.05rem/1.6 inherit;margin-bottom:6px">خطوة واحدة قبل ما نبدأ</div>' +
      '<div style="color:var(--ink-faint,#8e8878);font-size:.78rem;line-height:1.9;margin-bottom:12px">' +
      'عشان الأذان والتذكيرات يشتغلوا والتطبيق مقفول. كل خطوة اختيارية — لو رفضت حاجة، التطبيق بيكمل عادي.</div>' +
      row('١', 'الإشعارات', 'notif', 'تفعيل') +
      row('٢', 'المنبهات والتذكيرات', 'exact', 'تفعيل', extraExact) +
      row('٣', 'التشغيل في الخلفية (البطارية)', 'batt', 'تفعيل') +
      row('٤', 'الموقع', 'loc', 'تحديد') +
      '<button data-act="go" style="width:100%;margin-top:2px;padding:12px;border-radius:14px;border:none;' +
      'background:var(--gold,#d9b44a);color:#0b1512;font:800 1rem inherit;cursor:pointer">تمام، ابدأ</button>' +
      '</div>';

    document.body.appendChild(wrap);

    function st(key) { return wrap.querySelector('[data-st="' + key + '"]'); }
    function set(key, ok) {
      var el = st(key);
      if (!el) return;
      el.textContent = ok ? TXT[key].ok : TXT[key].no;
      el.style.color = ok ? '' : '#e5484d';
    }
    function reset(key) {
      var el = st(key);
      if (!el) return;
      el.textContent = TXT[key].idle;
      el.style.color = '';
    }

    function paint() {
      try {
        P.perms().then(function (r) {
          if (!r) return;
          set('notif', r.notif !== false);
          set('exact', !!(r.exact && r.exactToggle !== false));
          set('batt', r.battery !== false);
        }).catch(function () {});
      } catch (e) {}
    }

    function busy(b, on, label) {
      if (!b) return;
      b.disabled = !!on;
      b.textContent = on ? '…' : label;
    }

    function doNotif(b) {
      busy(b, true);
      var fin = function () { busy(b, false, 'تفعيل'); paint(); };
      try {
        P.notifPerm().then(fin).catch(fin);
      } catch (e) { fin(); }
    }

    function doOpen(b, what) {
      busy(b, true);
      var fin = function () { busy(b, false, 'تفعيل'); paint(); };
      try {
        P.openPerms({ what: what }).then(fin).catch(function () {
          busy(b, false, 'تفعيل');
          var el = st('exact');
          if (el && what === 'exact') { el.textContent = 'مقدرتش أفتح الشاشة دي — افتحها بإيدك من: الإعدادات ← التطبيقات ← رفيق القلب'; el.style.color = '#e5484d'; }
        });
      } catch (e) { fin(); }
    }

    function doLoc(b) {
      var fin = false;
      var t = setTimeout(function () { land(null); }, 20000);
      busy(b, true);
      function land(r) {
        if (fin) return;
        fin = true;
        clearTimeout(t);
        busy(b, false, 'تحديد');
        if (r && typeof r.lat === 'number' && typeof r.lon === 'number') {
          try {
            if (window.rqSaveLoc) window.rqSaveLoc(r.lat, r.lon, 'موقعي الحالي');
            else RQ.LS('loc', { lat: r.lat, lon: r.lon, city: 'موقعي الحالي' });
          } catch (e) {}
          locSet = true;
          try { if (window.rqPushAdhan) window.rqPushAdhan(); } catch (e) {}
          set('loc', true);
        } else {
          var c = 'القاهرة';
          try { c = (RQ.loc() || {}).city || 'القاهرة'; } catch (e) {}
          var el = st('loc');
          if (el) { el.textContent = 'المواقيت هتتحسب على ' + c + ' — تقدر تغيّر المدينة من الإعدادات في أي وقت'; el.style.color = ''; }
        }
      }
      try {
        if (window.rqLoc) {
          window.rqLoc().then(land).catch(function () { land(null); });
        } else if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            function (p) { land({ lat: p.coords.latitude, lon: p.coords.longitude }); },
            function () { land(null); },
            { timeout: 12000, maximumAge: 600000 });
        } else { land(null); }
      } catch (e) { land(null); }
    }

    function close() {
      if (closed) return;
      closed = true;
      try { RQ.LS('firstrun', { done: 1, at: Date.now() }); } catch (e) {}
      try { wrap.parentNode.removeChild(wrap); } catch (e) {}
      /* الموقع اتغيّر والمواقيت اترسمت على القديم: إعادة تحميل واحدة عشان
         الأوقات تظبط في كل الصفحات */
      if (locSet) {
        try {
          if (!sessionStorage.getItem('rq_fr_rl')) {
            sessionStorage.setItem('rq_fr_rl', '1');
            location.reload();
          }
        } catch (e) {}
      }
    }

    wrap.addEventListener('click', function (ev) {
      var b = null;
      try { b = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null; } catch (e) { b = null; }
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'go') { close(); return; }
      if (act === 'restrict') {
        var d = wrap.querySelector('[data-st2="restrict"]');
        if (d) d.style.display = d.style.display === 'none' ? 'block' : 'none';
        return;
      }
      if (act === 'appinfo') { doOpen(b, 'appinfo'); return; }
      if (act === 'notif') { doNotif(b); return; }
      if (act === 'exact') { doOpen(b, 'exact'); return; }
      if (act === 'batt') { doOpen(b, 'battery'); return; }
      if (act === 'loc') { doLoc(b); return; }
    });

    paint();
    window.addEventListener('focus', paint);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) paint(); });
  }

  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) {}
})();
