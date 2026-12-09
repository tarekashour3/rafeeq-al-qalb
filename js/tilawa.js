/* رَفِيقُ الْقَلْبِ — tilawa.js: قسم «استماع القرآن الكريم».
   بث من mp3quran.net، وتنزيل سورة-سورة إلى مساحة التطبيق لتُسمع بلا إنترنت.
   التشغيل داخل التطبيق عبر مشغّل أندرويد الأصلي (WebView قد لا يُصدر صوتًا)،
   وفي المتصفح عبر عنصر صوت عادي. */
(function () {
  "use strict";
  var P = null;
  try { P = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.RqAdhan) || null; } catch (e) { P = null; }
  var NATIVE = !!(P && P.playUrl);
  var CAN_DL = !!(P && P.dlAudio);

  var AR = function (n) { return String(n).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[+d]; }); };
  var NM = function (x) { return window.RQnorm ? RQnorm(x) : String(x == null ? "" : x); };
  var $ = function (s) { return document.querySelector(s); };

  var REC = 0, Q = null, DL = {}, cur = null, tick = null, dlTick = null, q = "";
  var recs = window.TILAWA || [];

  /* ——— الشريط العلوي وشريط التنقّل السفلي (نفس ما في بقية الصفحات) ——— */
  try {
    if (window.RQ && typeof RQ.chrome === "function") {
      RQ.chrome("sections.html", "استماع القرآن الكريم", "تسع تلاوات كاملة — بث وتنزيل");
    }
  } catch (e) { }
  if (!document.getElementById("bar").innerHTML) {
    document.getElementById("bar").innerHTML = '<div class="title">استماع القرآن الكريم<small>تسع تلاوات كاملة — بث وتنزيل</small></div>';
  }

  function pad3(n) { var s = String(n); while (s.length < 3) s = "0" + s; return s; }
  function keyOf(r, n) { return recs[r].key + "-" + n; }
  function urlOf(r, n) { return recs[r].server + pad3(n) + ".mp3"; }
  function sizeOf(r, n) { var a = recs[r].sizes || []; return a[n - 1] || 0; }
  function mb(b) { var m = b / 1048576; return AR(m >= 10 ? Math.round(m) : Math.round(m * 10) / 10) + " ميجا"; }
  function clock(ms) {
    var s = Math.max(0, Math.round((ms || 0) / 1000)), m = Math.floor(s / 60);
    return AR(m) + ":" + AR(String(s % 60).length < 2 ? "0" + (s % 60) : s % 60);
  }
  function toast(m) {
    var t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = m; t.classList.add("show");
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  /* ——— الرسم ——— */
  function render() {
    var html = "";
    html += '<div class="lt-reciters">' + recs.map(function (r, i) {
      return '<button data-rec="' + i + '" class="' + (i === REC ? "on" : "") + '">' + r.name + "</button>";
    }).join("") + "</div>";
    html += '<div class="lt-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>' +
      '<input id="lq" placeholder="ابحث باسم السورة أو رقمها…" value="' + q.replace(/"/g, "&quot;") + '"></div>';
    html += '<div class="lt-wrap"><div class="card" style="padding:0;overflow:hidden" id="rows"></div>' +
      '<div class="lt-head"><span id="dlSum">—</span><span id="recSum">—</span></div>' +
      '<div class="lt-note">' + (CAN_DL
        ? "علامة ↓ تنزّل السورة كاملة على الجهاز فتُسمع بدون إنترنت. علامة ✓ معناها السورة محفوظة (اضغطها للحذف). لو التنزيل انقطع، اضغط ↓ تاني."
        : "التنزيل داخل تطبيق أندرويد فقط. هنا الاستماع بالبث.") + "</div></div>";
    document.getElementById("app").innerHTML = html;

    document.querySelectorAll(".lt-reciters button").forEach(function (b) {
      b.onclick = function () { REC = +b.getAttribute("data-rec"); render(); };
    });
    var inp = document.getElementById("lq");
    inp.oninput = function () { q = inp.value.trim(); drawRows(); };

    drawRows();
    paintSums();
  }

  function drawRows() {
    if (!Q) { document.getElementById("rows").innerHTML = '<div class="faint" style="padding:16px">جارٍ تحميل قائمة السور…</div>'; return; }
    var nq = NM(q).replace(/^سوره\s+/, "");
    var list = Q.surahs.filter(function (s) {
      return !nq || NM(s.name).indexOf(nq) >= 0 || String(s.n) === nq;
    });
    if (!list.length) { document.getElementById("rows").innerHTML = '<div class="faint" style="padding:16px">لا سورة بهذا الاسم</div>'; return; }
    document.getElementById("rows").innerHTML = list.map(function (s) {
      var k = keyOf(REC, s.n), got = !!DL[k], busy = dl && dl.key === k;
      var btn = !CAN_DL ? "" :
        got ? '<button class="dl done" data-del="' + s.n + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M5 12.5l4.5 4.5L19 7"/></svg></button>' :
          busy ? '<button class="dl busy">' + AR(dlPct()) + "٪</button>" :
            '<button class="dl" data-dl="' + s.n + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg></button>';
      return '<div class="lt-row' + (cur && cur.n === s.n && cur.rec === REC ? " now" : "") + '">' +
        '<span class="num">' + AR(s.n) + "</span>" +
        '<div class="m" data-play="' + s.n + '"><b>' + s.name + "</b><span>" + AR(s.count) + (s.count >= 3 && s.count <= 10 ? " آيات · " : " آية · ") + mb(sizeOf(REC, s.n)) +
        (got ? " · محفوظة" : "") + "</span></div>" + btn + "</div>";
    }).join("");
    document.querySelectorAll("#rows [data-play]").forEach(function (e) {
      e.onclick = function () { play(+e.getAttribute("data-play")); };
    });
    document.querySelectorAll("#rows [data-dl]").forEach(function (e) {
      e.onclick = function (ev) { ev.stopPropagation(); dlSurah(+e.getAttribute("data-dl")); };
    });
    document.querySelectorAll("#rows [data-del]").forEach(function (e) {
      e.onclick = function (ev) { ev.stopPropagation(); delSurah(+e.getAttribute("data-del")); };
    });
  }

  function paintSums() {
    var bytes = 0, n = 0;
    Object.keys(DL).forEach(function (k) { bytes += DL[k] || 0; n++; });
    var el = document.getElementById("dlSum"), el2 = document.getElementById("recSum");
    if (el) el.textContent = n ? "محفوظ: " + AR(n) + " سورة · " + mb(bytes) : "مفيش سور محفوظة";
    if (el2) el2.textContent = "المصحف كامل: " + mb(recs[REC].sizes.reduce(function (a, b) { return a + b; }, 0));
  }

  /* ——— التشغيل ——— */
  var webAudio = null;
  function play(n, fromList) {
    var r = recs[REC], name = Q ? Q.surahs[n - 1].name : "";
    cur = { n: n, rec: REC, pos: 0, dur: 0, playing: false };
    $("#mini").classList.remove("hidden");
    $("#mTitle").textContent = "سورة " + name;
    $("#mSub").textContent = r.name + " · " + r.sub;
    drawRows();

    var start = function (src) {
      if (NATIVE) {
        try {
          P.playUrl({ url: String(src), volume: 100, name: "سورة " + name + " — " + r.name, fallback: false, timeoutMs: 40000 });
        } catch (e) { }
        startTick();
      } else {
        try { if (webAudio) { webAudio.pause(); webAudio = null; } } catch (e) { }
        webAudio = new Audio(src);
        webAudio.onloadedmetadata = function () { if (cur) { cur.dur = webAudio.duration * 1000; paintTime(); } };
        webAudio.ontimeupdate = function () { if (cur) { cur.pos = webAudio.currentTime * 1000; paintTime(); } };
        webAudio.onended = function () { if (!fromList) next(); };
        webAudio.play().catch(function () { toast("تعذّر التشغيل — تأكد من الاتصال"); });
        startTick();
      }
    };
    if (CAN_DL && P.dlAudioPath) {
      P.dlAudioPath({ key: keyOf(REC, n) }).then(function (x) {
        start(x && x.path ? x.path : urlOf(REC, n));
      }).catch(function () { start(urlOf(REC, n)); });
    } else start(urlOf(REC, n));
  }

  function startTick() {
    if (tick) clearInterval(tick);
    tick = setInterval(function () {
      if (!cur) return;
      if (NATIVE && P.audioDiag) {
        P.audioDiag().then(function (d) {
          if (!d || !cur) return;
          if (typeof d.pos === "number" && d.pos >= 0) cur.pos = d.pos;
          if (d.dur) cur.dur = d.dur;
          cur.playing = !!d.playing;
          if (d.state === "completed") { stopTick(); next(); return; }
          if (d.state === "error") { stopTick(); toast("تعذّر التشغيل — تأكد من الاتصال"); paintPlay(false); return; }
          paintTime();
          paintPlay(cur.playing);
        }).catch(function () { });
      } else if (webAudio) {
        cur.pos = webAudio.currentTime * 1000;
        cur.dur = (webAudio.duration || 0) * 1000;
        cur.playing = !webAudio.paused;
        paintTime(); paintPlay(cur.playing);
      }
    }, 700);
  }
  function stopTick() { if (tick) { clearInterval(tick); tick = null; } }

  function paintTime() {
    if (!cur) return;
    var pct = cur.dur ? Math.min(100, cur.pos * 100 / cur.dur) : 0;
    $("#seekFill").style.width = pct + "%";
    $("#tPos").textContent = clock(cur.pos);
    $("#tDur").textContent = clock(cur.dur);
  }
  function paintPlay(on) {
    $("#playBtn").innerHTML = on
      ? '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" fill="currentColor"/><rect x="14" y="5" width="4" height="14" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
  }
  function toggle() {
    if (!cur) return;
    if (NATIVE) {
      if (cur.playing) { try { P.audioPause(); } catch (e) { } cur.playing = false; }
      else { try { P.audioResume(); } catch (e) { } cur.playing = true; }
    } else if (webAudio) {
      if (webAudio.paused) webAudio.play().catch(function () { }); else webAudio.pause();
    }
    paintPlay(cur.playing);
  }
  function next() { if (!cur || !Q) return; var n = cur.n + 1; if (n > 114) n = 1; play(n, true); }
  function prev() { if (!cur || !Q) return; var n = cur.n - 1; if (n < 1) n = 114; play(n, true); }

  $("#playBtn").onclick = toggle;
  $("#nextBtn").onclick = next;
  $("#prevBtn").onclick = prev;
  $("#seek").onclick = function (ev) {
    if (!cur || !cur.dur) return;
    var r = this.getBoundingClientRect();
    var pct = (ev.clientX - r.left) / r.width;
    if (document.dir === "rtl") pct = 1 - pct;
    var ms = Math.max(0, Math.min(cur.dur, pct * cur.dur));
    if (NATIVE) { try { P.audioSeek({ ms: Math.round(ms) }); } catch (e) { } }
    else if (webAudio) webAudio.currentTime = ms / 1000;
    cur.pos = ms; paintTime();
  };

  /* ——— التنزيل ——— */
  var dl = null;
  function dlPct() { return dl && dl.total ? Math.round(dl.done * 100 / dl.total) : 0; }

  function dlSurah(n) {
    if (!CAN_DL) { toast("التنزيل داخل التطبيق فقط"); return; }
    var k = keyOf(REC, n), u = urlOf(REC, n);
    if (dl) { toast("فيه تنزيل شغال بالفعل"); return; }
    dl = { key: k, n: n, done: 0, total: sizeOf(REC, n), rec: REC };
    $("#prog").classList.remove("hidden");
    document.body.classList.add("dling");
    requestAnimationFrame(function () {
      var h = $("#prog").offsetHeight || 0;
      if (h) document.documentElement.style.setProperty("--dlh", h + "px");
    });
    $("#progTitle").textContent = "جارٍ تنزيل سورة " + (Q ? Q.surahs[n - 1].name : "");
    paintProg();
    drawRows();
    P.dlAudio({ url: u, key: k }).then(function (r) {
      if (r && r.error) { dl = null; $("#prog").classList.add("hidden"); document.body.classList.remove("dling"); drawRows(); toast("تعذّر بدء التنزيل"); return; }
      startDlTick();
    }).catch(function () { dl = null; $("#prog").classList.add("hidden"); document.body.classList.remove("dling"); drawRows(); toast("تعذّر بدء التنزيل"); });
  }

  function startDlTick() {
    if (dlTick) clearInterval(dlTick);
    dlTick = setInterval(function () {
      if (!dl) { clearInterval(dlTick); dlTick = null; return; }
      P.dlAudioStatus().then(function (s) {
        if (!s) return;
        dl.done = s.done || 0;
        if (s.total) dl.total = s.total;
        paintProg(); drawRows();
        if (!s.running) {
          clearInterval(dlTick); dlTick = null;
          var k = dl.key, err = s.err || "";
          dl = null;
          $("#prog").classList.add("hidden");
          document.body.classList.remove("dling");
          if (err && err !== "cancel") toast("توقّف التنزيل: " + err);
          else if (err === "cancel") toast("أُلغي التنزيل");
          else toast("تم التنزيل");
          refreshDL(); drawRows();
        }
      }).catch(function () { });
    }, 900);
  }

  function paintProg() {
    if (!dl) return;
    var pct = dlPct();
    $("#progPct").textContent = AR(pct) + "٪";
    $("#progFill").style.width = pct + "%";
    $("#progLine").textContent = mb(dl.done) + " من " + mb(dl.total || sizeOf(dl.rec, dl.n));
  }
  $("#progCancel").onclick = function () {
    try { P.dlAudioCancel(); } catch (e) { }
  };

  function delSurah(n) {
    if (!CAN_DL) return;
    var k = keyOf(REC, n);
    if (!confirm("حذف سورة " + (Q ? Q.surahs[n - 1].name : "") + " من الجهاز؟")) return;
    P.dlAudioDelete({ key: k }).then(function () { refreshDL(); drawRows(); }).catch(function () { });
  }

  function refreshDL() {
    if (!CAN_DL) return Promise.resolve();
    return P.dlAudioList().then(function (r) {
      DL = {};
      ((r && r.items) || []).forEach(function (it) { DL[it.key] = it.size || 1; });
      paintSums();
    }).catch(function () { });
  }

  /* ——— بدء ——— */
  render();
  fetch("data/quran.json").then(function (r) { return r.json(); }).then(function (d) {
    Q = d; drawRows(); paintSums();
  }).catch(function () { });
  refreshDL();
})();
