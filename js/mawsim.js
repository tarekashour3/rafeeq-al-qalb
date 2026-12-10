/* رَفِيقُ الْقَلْبِ — js/mawsim.js : موسم الطاعة (رجب ← شوال)
   - التاريخ الهجري بأم القرى مع بديل حسابي لو لم يدعمه الجهاز
   - حفظ التقدّم محليًا (localStorage) لكل يوم هجري
   - ثلاث شاشات: البداية · المرحلة · اليوم، وصفحة «اللي مش داخل القسم»
   - يعمل دون إنترنت، بلا مكتبات */
(function () {
"use strict";
var RQ = window.RQ;
var AR = function (n) { return RQ.AR(String(n)); };
var PKEY = 'rq_mawsim', OFFKEY = 'rq_mawsim_off';
var DATA = null, INFO = null;
var MONTHS = ['', 'محرّم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
var WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var GM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
var STAGE_NAMES = { 7: 'رجب', 8: 'شعبان', 9: 'رمضان', 10: 'شوال' };
var STAGE_TAGS = { 7: 'تهيئة', 8: 'رفع الأعمال', 9: 'العتق', 10: 'الثبات' };

/* ================= التاريخ الهجري ================= */
function toHijriCivil(date) { /* بديل حسابي (التقويم المدني) لو ما دعم الجهاز أم القرى */
  var jd = Math.floor(date.getTime() / 86400000) + 2440588;
  var l0 = jd - 1948440 + 10632;
  var n = Math.floor((l0 - 1) / 10631);
  var l = l0 - 10631 * n + 354;
  var j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  var m = Math.floor((24 * l) / 709);
  var d = l - Math.floor((709 * m) / 24);
  var y = 30 * n + j - 30;
  return { d: d, m: m, y: y };
}
var HIJRI_FMT = null;
try {
  HIJRI_FMT = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
} catch (e) { HIJRI_FMT = null; }

function hParts(date) {
  if (HIJRI_FMT) {
    try {
      var o = {};
      HIJRI_FMT.formatToParts(date).forEach(function (p) { o[p.type] = p.value; });
      var d = parseInt(o.day, 10), m = parseInt(o.month, 10), y = parseInt(o.year, 10);
      if (d > 0 && m > 0 && y > 0) return { d: d, m: m, y: y };
    } catch (e) {}
  }
  return toHijriCivil(date);
}

function noon(d) { var x = new Date(d); x.setHours(12, 0, 0, 0); return x; }
function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

function offset() {
  try { return parseInt(localStorage.getItem(OFFKEY) || '0', 10) || 0; } catch (e) { return 0; }
}

/* نافذة تقويم: ٢٠٠ يوم قبل اليوم و٢٥٠ بعده — منها نحسب طول الشهر وبداية رمضان */
function buildCal(base) {
  var out = [], start = noon(base);
  start.setDate(start.getDate() - 200);
  for (var i = 0; i < 450; i++) {
    var d = new Date(start);
    d.setDate(start.getDate() + i);
    out.push({ date: d, h: hParts(d) });
  }
  return out;
}

function monthStart(cal, y, m) {
  for (var i = 0; i < cal.length; i++) if (cal[i].h.y === y && cal[i].h.m === m && cal[i].h.d === 1) return i;
  return -1;
}
function monthLen(cal, y, m) {
  var a = monthStart(cal, y, m);
  if (a < 0) return 30;
  var ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  var b = monthStart(cal, ny, nm);
  if (b < 0) return 30;
  return b - a;
}

function seasonInfo() {
  var base = noon(new Date());
  base.setDate(base.getDate() + offset());
  var cal = buildCal(base);
  var ti = -1, i;
  for (i = 0; i < cal.length; i++) if (sameDay(cal[i].date, base)) { ti = i; break; }
  if (ti < 0) return null;
  var h = cal[ti].h;
  var inSeason = h.m >= 7 && h.m <= 10;
  var info = {
    inSeason: inSeason, y: h.y, m: h.m, d: h.d, weekday: base.getDay(),
    greg: base, cal: cal, idx: ti,
    hijriText: AR(h.d) + ' ' + MONTHS[h.m] + ' ' + AR(h.y),
    gregText: WD[base.getDay()] + ' ' + AR(base.getDate()) + ' ' + GM[base.getMonth()] + ' ' + AR(base.getFullYear())
  };
  /* أطوال أشهر المراحل وبداية رمضان */
  function nearestMonthStart(m) {
    var best = -1, bd = 1e9;
    for (var k = 0; k < cal.length; k++) {
      if (cal[k].h.m === m && cal[k].h.d === 1) {
        var dd = Math.abs(k - ti);
        if (dd < bd) { bd = dd; best = k; }
      }
    }
    return best;
  }
  info.ml = {};
  for (var mm = 7; mm <= 10; mm++) {
    var a = nearestMonthStart(mm);
    info.ml[mm] = a >= 0 ? monthLen(cal, cal[a].h.y, mm) : 30;
  }
  var rs = -1;
  for (i = ti; i < cal.length; i++) if (cal[i].h.m === 9 && cal[i].h.d === 1) { rs = i; break; }
  info.toRamadan = rs >= 0 ? rs - ti : null;
  info.ramadanLen = info.ml[9];
  info.ramadanEndsIn = rs >= 0 ? (rs - ti) + info.ml[9] : null;
  var rajabStart = nearestMonthStart(7);
  info.seasonDays = info.ml[7] + info.ml[8] + info.ml[9] + info.ml[10];
  info.dayOfSeason = 0;
  if (inSeason && rajabStart >= 0) info.dayOfSeason = (ti - rajabStart) + 1;
  if (inSeason) {
    info.stage = stageByMonth(h.m);
    info.dayOfStage = h.d;
    info.stageDays = info.ml[h.m] || 30;
  }
  return info;
}

function stageByMonth(m) {
  if (!DATA) return { id: 'x', name: STAGE_NAMES[m] || '', tag: STAGE_TAGS[m] || '', month: m, daily: [], weekly: [], evidence: [] };
  for (var i = 0; i < DATA.stages.length; i++) if (DATA.stages[i].month === m) return DATA.stages[i];
  return DATA.stages[0];
}
function stageById(id) {
  if (!DATA) return null;
  for (var i = 0; i < DATA.stages.length; i++) if (DATA.stages[i].id === id) return DATA.stages[i];
  return null;
}
function phaseOf(st, day) {
  if (!st || !st.phases) return null;
  for (var i = 0; i < st.phases.length; i++) {
    var p = st.phases[i];
    if (day >= p.from && day <= p.to) return p;
  }
  return null;
}

/* ================= التقدّم ================= */
function readProg() {
  try { return JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) { return {}; }
}
function writeProg(p) {
  try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch (e) {}
}
function dayKey(h) { return h.y + '-' + h.m + '-' + h.d; }
function dayState(k) { var p = readProg(); return (p.days && p.days[k]) || {}; }
function saveDay(k, st) {
  var p = readProg();
  p.days = p.days || {};
  p.days[k] = st;
  var keys = Object.keys(p.days);
  if (keys.length > 220) { keys.slice(0, keys.length - 220).forEach(function (x) { delete p.days[x]; }); }
  writeProg(p);
}
function wirdFor(stageId, def) {
  var p = readProg();
  var v = p.wird && p.wird[stageId];
  return v ? v : def;
}
function setWird(stageId, n) {
  var p = readProg();
  p.wird = p.wird || {};
  p.wird[stageId] = Math.max(1, Math.min(604, n | 0));
  writeProg(p);
}

/* ================= بناء قائمة اليوم ================= */
function pagesLabel(n) { return AR(n) + (n === 1 ? ' صفحة' : n === 2 ? ' صفحتان' : n <= 10 ? ' صفحات' : ' صفحة'); }

function dayItems(info) {
  var st = info.stage, out = [], st8 = dayState(dayKey(info));
  function push(it) {
    var o = { id: it.id, title: it.title, tie: it.tie || '', target: it.target || 0, value: it.value || '', pages: it.pages || 0 };
    if (it.pages) { o.pages = wirdFor(st.id, it.pages); o.value = pagesLabel(o.pages); }
    if (it.id === 'mon_thu') { o.title = info.weekday === 1 ? 'صيام الاثنين' : info.weekday === 4 ? 'صيام الخميس' : it.title; o.value = 'صائم'; }
    if (it.target) {
      var c = st8['c_' + it.id] || 0;
      o.count = c;
      o.value = AR(c) + ' / ' + AR(it.target);
      o.done = c >= it.target;
    } else {
      o.done = !!st8[it.id];
    }
    out.push(o);
  }
  (st.daily || []).forEach(push);
  (st.weekly || []).forEach(function (it) {
    if (it.when && it.when.length && (it.when.indexOf(info.weekday) >= 0 || it.when.indexOf(info.d) >= 0)) push(it);
  });
  var ph = phaseOf(st, info.d);
  if (ph) (ph.items || []).forEach(push);
  return out;
}

function doneCount(items) { var n = 0; items.forEach(function (i) { if (i.done) n++; }); return n; }

/* ================= أيقونات ================= */
function svg(name, cls) {
  var p = (RQ.I && RQ.I[name]) || RQ.I.star || '';
  return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24">' + p + '</svg>';
}
var CHECK = '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>';
var CRESCENT = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M62 8a44 44 0 1 0 0 84 36 36 0 0 1 0-84z" fill="currentColor"/><circle cx="34" cy="26" r="3" fill="currentColor" opacity=".7"/><circle cx="24" cy="46" r="2" fill="currentColor" opacity=".55"/></svg>';

/* ================= الشاشات ================= */
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

function heroStart(info) {
  var st = info.stage;
  var left, lbl;
  if (info.m === 9) { left = info.ramadanEndsIn; lbl = 'يومًا باقية من رمضان ' + AR(info.y); }
  else if (info.m === 10) { left = Math.max(0, info.seasonDays - info.dayOfSeason); lbl = 'يومًا باقية على نهاية الموسم'; }
  else { left = info.toRamadan; lbl = 'يومًا باقية على رمضان ' + AR(info.y); }
  var pct = 0;
  if (info.inSeason && info.seasonDays) pct = Math.round(info.dayOfSeason / info.seasonDays * 100);
  var big = left !== null ? AR(left) : '—';
  return '<div class="mw-hero">' +
    '<div class="mw-crescent">' + CRESCENT + '</div>' +
    '<div class="mw-ht">موسم الطاعة</div>' +
    '<div class="mw-hs">من رجب إلى رمضان</div>' +
    '<div class="mw-count"><b>' + big + '</b><span>يومًا</span></div>' +
    '<div class="mw-clbl">' + (left === 1 ? lbl.replace('يومًا', 'يوم') : lbl) + '</div>' +
    '<div class="mw-bar"><i style="width:' + pct + '%"></i><span class="mw-dot" style="right:' + pct + '%"></span></div>' +
    '<div class="mw-hf"><span>' + info.hijriText + '</span><span>اليوم ' + AR(info.dayOfSeason) + ' من ' + AR(info.seasonDays) + '</span></div>' +
    '</div>';
}

function stageCard(s, info) {
  var on = info.inSeason && info.stage && info.stage.id === s.id;
  var now = info.inSeason ? (s.month === info.m) : false;
  var tag = now ? 'الآن' : (info.m < s.month ? 'التالي' : (s.month === 10 ? 'الغاية' : 'مضت'));
  if (s.month === 9) tag = now ? 'الآن' : (info.m < 9 ? 'الغاية' : 'مضت');
  var ic = s.month === 9 ? 'lantern' : 'moon';
  var days = (info.ml && info.ml[s.month]) || 30;
  return '<a class="mw-stage' + (on ? ' on' : '') + '" href="#stage-' + s.id + '">' +
    '<span class="mw-st-top"><span class="mw-st-tag">' + tag + '</span>' + svg(ic, 'mw-st-ic') + '</span>' +
    '<b>' + s.name + '</b>' +
    '<span class="mw-st-days">' + AR(days) + ' يومًا</span>' +
    '<span class="mw-st-tag2">' + s.tag + '</span></a>';
}

function goalCard(st, info) {
  var n = DATA.stages.indexOf(st) + 1;
  return '<div class="mw-card mw-goal">' +
    '<div class="mw-chd"><b>هدف ' + st.name + '</b>' + svg('ring', 'mw-hic') + '<span class="mw-tag">المرحلة ' + AR(n) + '</span></div>' +
    '<p>' + esc(st.goal) + '</p></div>';
}

function ayahCard(a, label) {
  return '<div class="mw-ayah"><span class="mw-ay-lbl">' + esc(label || a.label || 'آية') + '</span>' +
    '<div class="mw-ay-txt">﴿' + a.text + '﴾</div>' +
    '<div class="mw-ay-ref">' + esc(a.ref) + '</div></div>';
}

function rowHtml(it, i) {
  var cls = 'mw-row' + (it.done ? ' on' : '');
  var act = it.target ? 'bump' : 'toggle';
  return '<div class="' + cls + '" data-act="' + act + '" data-id="' + it.id + '" role="button" tabindex="0">' +
    '<span class="mw-rt">' + esc(it.title) + (it.tie ? '<em>' + esc(it.tie) + '</em>' : '') + '</span>' +
    '<span class="mw-rv">' + esc(it.value) + '</span>' +
    '<span class="mw-check' + (it.done ? ' on' : '') + '" data-act="toggle" data-id="' + it.id + '">' + CHECK + '</span>' +
    '</div>';
}

function itemsCard(title, items, icon, note) {
  if (!items.length) return '';
  return '<div class="mw-card">' +
    '<div class="mw-chd"><b>' + esc(title) + '</b>' + svg(icon || 'cal', 'mw-hic') + '<span class="mw-tag">' + AR(items.length) + (items.length === 1 ? ' عمل' : ' أعمال') + '</span></div>' +
    items.map(rowHtml).join('') +
    (note ? '<div class="mw-note">' + note + '</div>' : '') +
    '</div>';
}

function evidenceCard(e) {
  var isA = e.kind === 'ayah';
  return '<div class="mw-card mw-ev' + (isA ? ' mw-ev-a' : '') + '">' +
    '<div class="mw-ev-top"><span class="mw-ev-lbl">' + esc(e.label) + '</span>' +
    (e.grade ? '<span class="mw-grade">' + esc(e.grade) + '</span>' : '') + '</div>' +
    '<div class="mw-ev-txt">' + (isA ? '﴿' + e.text + '﴾' : e.text) + '</div>' +
    '<div class="mw-ev-ref">' + esc(e.ref) + '</div></div>';
}

function warnCard(w) {
  return '<div class="mw-warn">' + svg('shield', 'mw-wic') + '<div><p>' + esc(w.text) + '</p><span>' + esc(w.ref) + '</span></div></div>';
}

function footBanner(txt) {
  return '<a class="mw-foot" href="#excluded">' + svg('shield', 'mw-wic') +
    '<span>' + txt + '</span></a>';
}

/* ---------- البداية ---------- */
function viewStart(info) {
  var st = info.stage;
  var items = dayItems(info);
  var done = doneCount(items);
  var rows = items.slice(0, 3).map(rowHtml).join('');
  var html = heroStart(info);
  html += '<div class="mw-sh"><b>المراحل</b><span>' + AR(DATA.stages.length) + ' مراحل — ' + AR(info.seasonDays) + ' يومًا</span></div>';
  html += '<div class="mw-stages">' + DATA.stages.map(function (s) { return stageCard(s, info); }).join('') + '</div>';
  html += goalCard(st, info);
  html += ayahCard(st.monthVerse, st.monthVerse.label || 'آية الشهر');
  html += '<a class="mw-card mw-today" href="#day"><div class="mw-chd"><b>عمل اليوم</b>' + svg('cal', 'mw-hic') +
    '<span class="mw-tag">' + AR(done) + ' من ' + AR(items.length) + '</span></div>' + rows +
    '<div class="mw-more">كل أعمال اليوم ‹</div></a>';
  html += '<div class="mw-date">' +
    '<span>التاريخ الهجري عندك مختلف؟</span>' +
    '<button data-act="off-" aria-label="أنقص يومًا">−</button>' +
    '<b>' + info.hijriText + '</b>' +
    '<button data-act="off+" aria-label="زد يومًا">+</button>' +
    (offset() ? '<button class="mw-off0" data-act="off0">صفّر</button>' : '') +
    '</div>';
  html += footBanner('كل عمل هنا له دليل: آية أو حديث صحيح بدرجته. وما لم يثبت لا يدخل القسم.');
  return html;
}

/* ---------- المرحلة ---------- */
function viewStage(info, id) {
  var st = stageById(id) || info.stage;
  var n = DATA.stages.indexOf(st) + 1;
  var isCur = info.inSeason && info.stage && info.stage.id === st.id;
  var day = isCur ? info.dayOfStage : 1;
  var days = (info.ml && info.ml[st.month]) || (isCur ? info.stageDays : 30) || 30;
  var pct = Math.round(day / days * 100);
  var html = '<div class="mw-hero mw-hero-sm">' +
    '<div class="mw-crescent">' + CRESCENT + '</div>' +
    '<div class="mw-ht">' + st.name + '</div>' +
    '<div class="mw-hs">' + esc(st.kicker) + '</div>' +
    '<div class="mw-bar"><i style="width:' + pct + '%"></i></div>' +
    '<div class="mw-hf"><span>' + (isCur ? info.hijriText : 'المرحلة ' + AR(n)) + '</span>' +
    '<span>' + (isCur ? 'اليوم ' + AR(day) + ' من ' + AR(days) : AR(days) + ' يومًا') + '</span></div>' +
    '</div>';
  html += goalCard(st, info);
  html += itemsCard('كل يوم', dayItemsOf(st, info, 'daily'), 'book');
  html += itemsCard('كل أسبوع', (st.weekly || []).map(function (it) {
    var st8 = dayState(dayKey(info));
    return { id: it.id, title: it.title, value: it.value, tie: it.tie, done: !!st8[it.id] };
  }), 'cal');
  (st.phases || []).forEach(function (p) {
    html += '<div class="mw-card mw-phase"><div class="mw-chd"><b>' + esc(p.name) + '</b>' + svg('moon', 'mw-hic') +
      '<span class="mw-tag">' + AR(p.from) + ' – ' + AR(p.to) + '</span></div>' +
      '<p class="mw-pgoal">' + esc(p.goal) + '</p>' +
      p.items.map(function (it) {
        var st8 = dayState(dayKey(info));
        return rowHtml({ id: it.id, title: it.title, value: it.value, tie: it.tie, done: !!st8[it.id] });
      }).join('') + '</div>';
    (p.evidence || []).forEach(function (e) { html += evidenceCard(e); });
  });
  (st.evidence || []).forEach(function (e) { html += evidenceCard(e); });
  html += warnCard(st.warning);
  html += '<div class="mw-nav2"><a href="#day">قائمة اليوم</a><a href="#start">البداية</a></div>';
  return html;
}

function dayItemsOf(st, info, which) {
  var st8 = dayState(dayKey(info));
  return (st[which] || []).map(function (it) {
    var o = { id: it.id, title: it.title, value: it.value || '', tie: it.tie || '', done: !!st8[it.id], target: it.target || 0 };
    if (it.pages) { o.value = pagesLabel(wirdFor(st.id, it.pages)); o.pages = it.pages; }
    if (it.target) { var c = st8['c_' + it.id] || 0; o.value = AR(c) + ' / ' + AR(it.target); o.done = c >= it.target; }
    return o;
  });
}

/* ---------- اليوم ---------- */
function ringSvg(done, total) {
  var r = 33, c = 2 * Math.PI * r, p = total ? done / total : 0;
  return '<svg class="mw-ring" viewBox="0 0 80 80">' +
    '<circle cx="40" cy="40" r="' + r + '" fill="none" stroke="var(--gold-faint)" stroke-width="7"/>' +
    '<circle cx="40" cy="40" r="' + r + '" fill="none" stroke="var(--gold)" stroke-width="7" stroke-linecap="round" ' +
    'stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - p)).toFixed(1) + '" transform="rotate(-90 40 40)"/>' +
    '<text x="40" y="48" text-anchor="middle" fill="var(--gold)" font-size="26" font-weight="800">' + AR(done) + '</text>' +
    '</svg>' +
    '<span class="mw-ring-sub">من ' + AR(total) + ' أعمال</span>';
}

function pick(arr, n) { return arr[((n % arr.length) + arr.length) % arr.length]; }

function viewDay(info) {
  var st = info.stage;
  var items = dayItems(info);
  var done = doneCount(items);
  var left = items.length - done;
  var nxt = null;
  for (var i = 0; i < items.length; i++) if (!items[i].done) { nxt = items[i]; break; }
  var msg = done === items.length ? 'أتممت أعمال اليوم بحمد الله. لا تزد ما يُتعِبك؛ القليل الدائم خير.' :
    (nxt ? 'باقي ' + AR(left) + '. ' + nxt.title + (nxt.tie ? ' — ' + nxt.tie : '') + '.' : 'ابدأ بأول عمل.');
  var d = info.dayOfSeason || info.dayOfStage;
  var html = '<div class="mw-dayhero">' +
    '<div class="mw-dh-r"><span class="mw-dh-k">مرحلة ' + st.name + '</span><b>أعمالك اليوم</b>' +
    '<p>' + esc(msg) + '</p>' +
    (info.toRamadan !== null && st.month < 9 ? '<span class="mw-chip">باقي ' + AR(info.toRamadan) + ' يومًا على رمضان</span>' : '') +
    (st.month === 9 ? '<span class="mw-chip">' + esc(phaseOf(st, info.d) ? phaseOf(st, info.d).name : 'رمضان') + '</span>' : '') +
    '</div><div class="mw-dh-l">' + ringSvg(done, items.length) + '</div></div>';
  html += '<div class="mw-card">' +
    '<div class="mw-chd"><b>قائمة اليوم</b>' + svg('cal', 'mw-hic') + '<span class="mw-tag">' + AR(items.length) + ' أعمال</span></div>' +
    items.map(rowHtml).join('') +
    '<div class="mw-note">اضغط على البند لتزيد العدّاد، وعلى الدائرة لتعلّمه تمًّا.</div>' +
    '</div>';
  /* الورد والختمة */
  var wirdItem = null;
  (st.daily || []).forEach(function (it) { if (it.pages && !wirdItem) wirdItem = it; });
  if (wirdItem) {
    var cur = wirdFor(st.id, wirdItem.pages);
    var perDay = khatmaPerDay(info);
    html += '<div class="mw-card mw-wird"><div class="mw-chd"><b>ورد القرآن</b>' + svg('book', 'mw-hic') +
      '<span class="mw-tag">' + pagesLabel(cur) + '</span></div>' +
      '<div class="mw-stepper"><button data-act="wird-" aria-label="أنقص">−</button><b>' + AR(cur) + '</b><button data-act="wird+" aria-label="زد">+</button>' +
      '<span>صفحة في اليوم</span></div>' +
      (perDay ? '<div class="mw-khatma">لختمة كاملة قبل العيد: <b>' + AR(perDay) + '</b> صفحة يوميًا' +
        (perDay !== cur ? ' <button data-act="khatma" data-n="' + perDay + '">اجعل وردي ' + AR(perDay) + '</button>' : '') + '</div>' : '') +
      '</div>';
  }
  html += ayahCard(pick(DATA.dayFeed.ayat, d), 'آية اليوم');
  var hd = pick(DATA.dayFeed.ahadith, d);
  html += '<div class="mw-card mw-ev"><div class="mw-ev-top"><span class="mw-ev-lbl">حديث اليوم</span>' +
    (hd.grade ? '<span class="mw-grade">' + esc(hd.grade) + '</span>' : '') + '</div>' +
    '<div class="mw-ev-txt">' + hd.text + '</div><div class="mw-ev-ref">' + esc(hd.ref) + '</div></div>';
  var du = pick(DATA.dayFeed.duas, d);
  html += '<div class="mw-card mw-ev"><div class="mw-ev-top"><span class="mw-ev-lbl">دعاء اليوم</span>' +
    (du.grade ? '<span class="mw-grade">' + esc(du.grade) + '</span>' : '') + '</div>' +
    '<div class="mw-ev-txt">' + (du.kind === 'ayah' ? '﴿' + du.text + '﴾' : du.text) + '</div><div class="mw-ev-ref">' + esc(du.ref) + '</div></div>';
  html += '<div class="mw-foot2">' + svg('star', 'mw-wic') + '<span>القليل الدائم خير من الكثير المنقطع</span></div>';
  return html;
}

function khatmaPerDay(info) {
  if (!info || !info.inSeason) return 0;
  if (info.m > 9) return 0;
  var days = info.ramadanEndsIn;
  if (!days || days < 1) return 0;
  return Math.ceil((DATA.khatmaPages || 604) / days);
}

/* ---------- اللي مش داخل القسم ---------- */
function viewExcluded() {
  var html = '<div class="mw-ex-head">' +
    '<p>أشياء مشهورة في رجب وشعبان، استبعدناها لأنها لم تثبت. وذكرها هنا أنفع من السكوت عنها.</p></div>';
  DATA.excluded.forEach(function (x) {
    html += '<div class="mw-card mw-ex"><div class="mw-ex-t">' + esc(x.title) + '</div>' +
      '<p>' + esc(x.why) + '</p><span class="mw-ex-s">' + esc(x.src) + '</span></div>';
  });
  html += '<div class="mw-foot2">' + svg('shield', 'mw-wic') + '<span>وما لم يثبت لا يدخل القسم</span></div>';
  html += '<div class="mw-nav2"><a href="#start">رجوع إلى موسم الطاعة</a></div>';
  return html;
}

/* ---------- لوحة موسم آخر ---------- */
function viewOff(info) {
  var next = null;
  if (info && info.cal) {
    for (var i = info.idx; i < info.cal.length; i++) {
      if (info.cal[i].h.m === 7 && info.cal[i].h.d === 1) { next = { i: i, h: info.cal[i].h }; break; }
    }
  }
  var days = next ? next.i - info.idx : null;
  return '<div class="mw-hero"><div class="mw-crescent">' + CRESCENT + '</div>' +
    '<div class="mw-ht">موسم الطاعة</div><div class="mw-hs">من رجب إلى رمضان</div>' +
    '<div class="mw-count"><b>' + (days === null ? '—' : AR(days)) + '</b><span>يومًا</span></div>' +
    '<div class="mw-clbl">' + (days === null ? '' : 'على أول رجب ' + AR(next.h.y)) + '</div></div>' +
    '<div class="mw-card"><div class="mw-chd"><b>الموسم لم يبدأ بعد</b>' + svg('moon', 'mw-hic') + '</div>' +
    '<p class="mw-pgoal">موسم الطاعة يمشي من أول رجب إلى آخر شوال. اليوم ' + info.hijriText + '، والباقي ' + (days === null ? '—' : AR(days) + ' يومًا') + '.</p>' +
    '<p class="mw-pgoal">افتح قسم «الإنجاز اليومي» أو «الورد» لتكون مستعدًا من الآن.</p></div>' +
    '<div class="mw-nav2"><a href="taaat.html">الإنجاز اليومي</a><a href="mushaf.html">المصحف</a></div>' +
    '<div class="mw-date"><span>التاريخ الهجري عندك مختلف؟</span>' +
    '<button data-act="off-">−</button><b>' + info.hijriText + '</b><button data-act="off+">+</button>' +
    (offset() ? '<button class="mw-off0" data-act="off0">صفّر</button>' : '') + '</div>';
}

/* ================= التشغيل ================= */
var root = null;

function currentView() {
  var h = (location.hash || '').replace('#', '');
  if (h.indexOf('stage-') === 0) return { v: 'stage', id: h.slice(6) };
  if (h === 'day') return { v: 'day' };
  if (h === 'excluded') return { v: 'excluded' };
  return { v: 'start' };
}

function setBar(t, s) {
  var el = document.querySelector('.topbar .title');
  if (!el) return;
  el.innerHTML = t + (s ? '<small>' + s + '</small>' : '');
}

function render() {
  if (!root) return;
  var info = seasonInfo();
  INFO = info;
  if (!info) { root.innerHTML = '<div class="mw-card">تعذّر حساب التاريخ.</div>'; return; }
  var cur = currentView();
  var html = '', t = 'موسم الطاعة', s = 'من رجب إلى رمضان';
  if (!info.inSeason) {
    html = viewOff(info);
    t = 'موسم الطاعة'; s = 'من رجب إلى رمضان';
  } else if (cur.v === 'stage') {
    var st = stageById(cur.id) || info.stage;
    html = viewStage(info, st.id);
    t = st.name; s = 'المرحلة ' + AR(DATA.stages.indexOf(st) + 1) + ' — ' + AR(info.stageDays) + ' يومًا';
  } else if (cur.v === 'day') {
    html = viewDay(info);
    t = 'اليوم ' + AR(info.dayOfSeason);
    s = info.gregText + ' — ' + info.hijriText;
  } else if (cur.v === 'excluded') {
    html = viewExcluded();
    t = 'اللي مش داخل القسم'; s = 'ما لم يثبت';
  } else {
    html = viewStart(info);
  }
  root.innerHTML = html;
  setBar(t, s);
  window.scrollTo(0, 0);
}

function onHash() { render(); }

function bump(id, step) {
  var info = INFO; if (!info) return;
  var k = dayKey(info), st = dayState(k);
  var items = dayItems(info), it = null;
  for (var i = 0; i < items.length; i++) if (items[i].id === id) it = items[i];
  if (!it || !it.target) return;
  var c = (st['c_' + id] || 0) + (step || 1);
  if (c < 0) c = 0;
  if (c > it.target) c = it.target;
  st['c_' + id] = c;
  if (c >= it.target) st[id] = 1; else delete st[id];
  saveDay(k, st);
  render();
}

function toggle(id) {
  var info = INFO; if (!info) return;
  var k = dayKey(info), st = dayState(k);
  var items = dayItems(info), it = null;
  for (var i = 0; i < items.length; i++) if (items[i].id === id) it = items[i];
  if (!it) return;
  if (it.target) {
    /* العدّاد: التعلّم يعني بلوغ الهدف، والتعليم مرّة أخرى يصفّره */
    if (it.done) { st['c_' + id] = 0; delete st[id]; }
    else { st['c_' + id] = it.target; st[id] = 1; }
  } else {
    if (st[id]) delete st[id]; else st[id] = 1;
  }
  saveDay(k, st);
  render();
}

function onClick(e) {
  var t = e.target.closest('[data-act]');
  if (!t) return;
  var act = t.getAttribute('data-act'), id = t.getAttribute('data-id');
  if (act === 'toggle' || act === 'bump') {
    e.preventDefault(); e.stopPropagation();
    if (act === 'bump') bump(id, 10); else toggle(id);
    return;
  }
  if (act === 'wird-' || act === 'wird+') {
    e.preventDefault();
    var info = INFO, st = info && info.stage;
    if (!st) return;
    var def = 5;
    (st.daily || []).forEach(function (it) { if (it.pages) def = it.pages; });
    setWird(st.id, wirdFor(st.id, def) + (act === 'wird+' ? 1 : -1));
    render(); return;
  }
  if (act === 'khatma') {
    e.preventDefault();
    var n = parseInt(t.getAttribute('data-n'), 10) || 0;
    if (n && INFO && INFO.stage) { setWird(INFO.stage.id, n); render(); }
    return;
  }
  if (act === 'off-' || act === 'off+' || act === 'off0') {
    e.preventDefault();
    var o = offset();
    if (act === 'off0') o = 0; else o += (act === 'off+' ? 1 : -1);
    try { localStorage.setItem(OFFKEY, String(o)); } catch (err) {}
    render(); return;
  }
}

function init() {
  root = document.getElementById('mawsimRoot');
  if (!root) return;
  root.addEventListener('click', onClick);
  window.addEventListener('hashchange', onHash);
  fetch('data/mawsim.json')
    .then(function (r) { return r.json(); })
    .then(function (d) { DATA = d; render(); })
    .catch(function () {
      root.innerHTML = '<div class="mw-card"><b>تعذّر تحميل المحتوى</b><p class="mw-pgoal">افتح الصفحة مرّة واحدة وأنت متصل، ثم تعمل دون إنترنت.</p></div>';
    });
}

/* ---------- كارت الرئيسية: يظهر وقت الموسم فقط ---------- */
function mountHome(el) {
  if (!el) return;
  var info = seasonInfo();
  if (!info || !info.inSeason) { el.style.display = 'none'; return; }
  var st = stageByMonth(info.m);
  el.style.display = '';
  el.href = 'mawsim.html';
  el.innerHTML = '<span class="aic">' + svg(st.month === 9 ? 'lantern' : 'moon') + '</span>' +
    '<span class="am"><b>موسم الطاعة — ' + (st.name || STAGE_NAMES[info.m]) + '</b>' +
    '<span>باقي ' + AR(info.toRamadan) + ' يومًا على رمضان · اليوم ' + AR(info.dayOfStage) + ' من ' + AR(info.stageDays) + '</span></span>' +
    '<span class="go">افتح</span>';
  fetch('data/mawsim.json').then(function (r) { return r.json(); }).then(function (d) {
    DATA = d;
    var i2 = seasonInfo();
    if (!i2 || !i2.inSeason) return;
    var items = dayItems(i2), done = doneCount(items);
    var sp = el.querySelector('.am span');
    if (sp) sp.textContent = 'باقي ' + AR(i2.toRamadan) + ' يومًا على رمضان · ' + AR(done) + ' من ' + AR(items.length) + ' أعمال اليوم';
  }).catch(function () {});
}

window.RQM = {
  season: seasonInfo,
  mountHome: mountHome,
  hijri: function (d) { return hParts(d || new Date()); },
  months: MONTHS
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
