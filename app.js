import { PROVERBS as RAW_PROVERBS } from './proverbs.js';

(function () {
'use strict';
var DIFF_LABEL = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' };
var DIFF_NUM = { easy: 1, medium: 2, hard: 3 };
var P = (RAW_PROVERBS || []).map(function (x) {
  var d = x.difficulty;
  var num = DIFF_NUM[d] || (typeof d === 'number' ? d : 2);
  return {
    id: x.id,
    p: x.proverb,
    e: (x.emojis || []).join(''),
    m: x.meaning || '',
    t: DIFF_LABEL[d] || (num === 1 ? 'سهل' : num === 3 ? 'صعب' : 'متوسط'),
    d: num,
    clue: x.clue || '',
    launch: x.launch || (x.id <= 20 ? x.id : 0)
  };
});
window.PROVERBS = P;
var LS = 'khammen-el-masal.v1';
var START = '2026-12-25';
var HOUR = 21;

function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
function p2(n) { return (n < 10 ? '0' : '') + n; }
function keyOf(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
function parseKey(k) { var a = k.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); }
function gameDay(now) {
  var d = new Date((now || new Date()).getTime());
  if (d.getHours() < HOUR) d.setDate(d.getDate() - 1);
  d.setHours(0, 0, 0, 0);
  return d;
}
function todayKey() { return keyOf(gameDay()); }
function dayNumber(d) { return Math.round((d - parseKey(START)) / 86400000) + 1; }
function shift(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); x.setHours(0,0,0,0); return x; }
function nextRelease() {
  var n = new Date(), r = new Date(n.getTime()); r.setHours(HOUR, 0, 0, 0);
  if (n >= r) r.setDate(r.getDate() + 1);
  return r;
}
function countdownText() {
  var ms = nextRelease() - new Date(), m = Math.max(0, Math.floor(ms / 60000));
  var h = Math.floor(m / 60), mm = m % 60;
  if (h <= 0) return 'فاضل ' + ar(mm) + ' دقيقة';
  return 'فاضل ' + ar(h) + ' ساعة و' + ar(mm) + ' دقيقة';
}
function clockText(sec) { return ar(sec) + ' ثانية'; }
function mulberry(seed) {
  var t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5; var r = Math.imul(t ^ t >>> 15, 1 | t);
    r ^= r + Math.imul(r ^ r >>> 7, 61 | r);
    return ((r ^ r >>> 14) >>> 0) / 4294967296;
  };
}
function shuffled(arr, seed) {
  var a = arr.slice(), rnd = mulberry(seed), i, j, tmp;
  for (i = a.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); tmp = a[i]; a[i] = a[j]; a[j] = tmp; }
  return a;
}
var ORDER = (function () {
  var launch = P.filter(function (x) { return x.launch; }).sort(function (a, b) { return a.launch - b.launch; }).map(function (x) { return x.id; });
  var rest = P.filter(function (x) { return !x.launch; }).map(function (x) { return x.id; });
  return launch.concat(shuffled(rest, 20261225));
})();
function byId(id) { for (var i = 0; i < P.length; i++) if (P[i].id === id) return P[i]; return null; }
function puzzleFor(n) { var i = ((n - 1) % ORDER.length + ORDER.length) % ORDER.length; return byId(ORDER[i]); }
function wordCount(s) { return s.trim().split(/\s+/).length; }

function load() {
  try { var s = JSON.parse(localStorage.getItem(LS)); if (s && s.v === 1) return s; } catch (e) {}
  return { v: 1, streak: 0, best: 0, lastDay: null, days: {}, practice: [], chainIdx: null, chainRun: 0 };
}
var st = load();
function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) {} }
function solvedIds() {
  var set = {}, k;
  for (k in st.days) if (st.days[k] && st.days[k].solved) set[st.days[k].pid] = 1;
  (st.practice || []).forEach(function (id) { set[id] = 1; });
  return set;
}
function solvedCount() { return Object.keys(solvedIds()).length; }

var mode = 'daily';      // daily | practice
var cur = null;          // live play state
var lastResult = null;   // for result/share screens
var timerId = null;

function startPlay(pid, m, idx) {
  mode = m || 'daily';
  var pr = byId(pid);
  var others = shuffled(P.filter(function (x) { return x.id !== pid; }).map(function (x) { return x.id; }), pid * 7919 + 13);
  var opts = shuffled([pid].concat(others.slice(0, 3)), pid * 31 + 7);
  cur = { pid: pid, pr: pr, idx: idx || null, opts: opts, wrong: [], hidden: [], hints: 2, start: Date.now(), over: false };
  if (window.nmTrack) nmTrack('start', { mode: mode });
  go('#/play');
}
function elapsed() { return cur ? Math.floor((Date.now() - cur.start) / 1000) : 0; }

/* ---------------- pieces ---------------- */
function streakChip() {
  if (!st.streak) return '';
  return '<span class="chip fire">🔥 ' + ar(st.streak) + ' يوم</span>';
}
function weekStrip() {
  var out = '', t = gameDay(), i, d, k, rec, cls, mark;
  for (i = 6; i >= 0; i--) {
    d = shift(t, -i); k = keyOf(d); rec = st.days[k];
    cls = 'days-cell'; mark = '·';
    if (rec && rec.solved) { cls = 'on'; mark = '✓'; }
    if (i === 0) cls += ' today';
    out += '<div class="' + cls + '">' + mark + '</div>';
  }
  return '<div class="card week"><div class="k"><span>الأسبوع ده</span><span>' +
    ar(Math.min(7, countWeek(t))) + ' من ' + ar(7) + '</span></div><div class="days">' + out + '</div></div>';
}
function countWeek(t) {
  var n = 0, i;
  for (i = 0; i < 7; i++) { var r = st.days[keyOf(shift(t, -i))]; if (r && r.solved) n++; }
  return n;
}
function nav(active) {
  var items = [['#/', 'النهاردة', '🎯'], ['#/archive', 'الأرشيف', '📅'], ['#/notebook', 'الدفتر', '📖']];
  return '<nav class="nav"><div class="nav-inner">' + items.map(function (it) {
    return '<a href="' + it[0] + '" class="' + (active === it[0] ? 'on' : '') + '"><span class="ic">' + it[2] + '</span>' + it[1] + '</a>';
  }).join('') + '</div></nav>';
}
function emojiRow(e, cls) { return '<div class="' + (cls || 'emoji-row') + '">' + e + '</div>'; }

/* ---------------- home ---------------- */
function viewHome() {
  var t = gameDay(), n = dayNumber(t), pr = puzzleFor(n), rec = st.days[keyOf(t)];
  var solvedN = solvedCount();
  var btn = rec ? 'شوف نتيجتك' : 'يلا نلعب';
  var cta = rec
    ? '<a href="#/result" style="text-decoration:none"><span class="btn btn-primary">' + btn + '</span></a>'
    : '<button class="btn btn-primary" data-start="1">' + btn + '</button>';
  var foot = rec
    ? (rec.solved ? 'حليت مثل النهاردة ✓ — مثل جديد ' + countdownText() : 'خسارة النهاردة — مثل جديد ' + countdownText())
    : 'مثل جديد كل يوم الساعة ٩ مساءً • مجانًا';
  return '<div class="top"><div class="brand"><b>خمّن المثل</b><span>مثل مصري كل يوم</span></div>' + streakChip() + '</div>' +
    '<div class="card hero">' +
      '<span class="pill">مثل النهاردة • رقم ' + ar(n) + '</span>' +
      '<div class="hero-mid">' + emojiRow(pr.e) +
        '<div class="meta"><b>' + ar(wordCount(pr.p)) + ' كلمات</b> • من غير تلميح</div></div>' +
      '<div class="hero-bot"><div class="cta">' + cta + '</div>' +
      '<div class="foot">' + foot + '</div></div>' +
    '</div>' +
    '<div class="chainwrap"><button class="btn btn-ghost" data-chain="1">🔁 تحدي متواصل — مثل ورا مثل</button></div>' +
    weekStrip() +
    '<div class="stats">' +
      '<div class="card stat"><div class="k">دفتر الأمثال</div><div class="v">' + ar(solvedN) + ' <small>من ' + ar(P.length) + '</small></div></div>' +
      '<div class="card stat"><div class="k">أفضل سلسلة</div><div class="v">' + ar(st.best || 0) + ' <small>يوم</small></div></div>' +
    '</div>';
}

/* ---------------- play ---------------- */
function viewPlay() {
  if (!cur) { setTimeout(function () { go('#/'); }, 0); return ''; }
  var pr = cur.pr, n = mode === 'daily' ? dayNumber(gameDay()) : null;
  var title = mode === 'daily' ? 'مثل رقم ' + ar(n) : (cur.idx ? 'مثل رقم ' + ar(cur.idx) : 'تدرّب');
  var tries = cur.wrong.length + 1;
  var opts = cur.opts.map(function (id, i) {
    var o = byId(id);
    var cls = 'opt';
    if (cur.wrong.indexOf(id) >= 0) cls += ' wrong';
    if (cur.hidden && cur.hidden.indexOf(id) >= 0) cls += ' gone';
    return '<button class="' + cls + '" data-opt="' + id + '"><span class="n">' + ar(i + 1) + '</span><span>' + o.p + '</span></button>';
  }).join('');
  var blanks = '';
  for (var i = 0; i < wordCount(pr.p); i++) blanks += '<span class="b"></span>';
  return '<div class="play-top">' +
      '<button class="icon-btn" data-go="#/">→</button>' +
      '<div style="text-align:center"><div class="play-title">' + title + '</div>' +
        '<div class="play-sub">محاولة <b>' + ar(tries) + '</b> من ' + ar(2) + ' • خمّن المثل من الإيموجي</div></div>' +
      (streakChip() || '<span style="width:42px"></span>') +
    '</div>' +
    '<div class="card puzzle">' +
      '<div class="timer">⏱ <span id="clock">' + clockText(elapsed()) + '</span></div>' +
      emojiRow(pr.e) +
      '<div class="words">' + ar(wordCount(pr.p)) + ' كلمات ' + blanks + '</div>' +
    '</div>' +
    '<div class="options">' + opts + '</div>' +
    '<div class="actions">' +
      '<button class="btn btn-ghost btn-sm" data-hint="1">💡 تلميح (' + ar(cur.hints) + ')</button>' +
      '<button class="btn btn-ghost btn-sm" data-skip="1">تخطي</button>' +
    '</div>' +
    '<div class="play-foot">٤ اختيارات • واحد بس صح • عندك محاولتين</div>';
}

/* ---------------- result ---------------- */
function viewResult() {
  if (!lastResult) { setTimeout(function () { go('#/'); }, 0); return ''; }
  var r = lastResult, pr = byId(r.pid), won = r.solved;
  var streakLine = mode === 'practice' ? '<span class="chip">تدريب</span>'
    : (mode === 'chain'
        ? (won ? '<span class="chip fire">🔥 ' + ar(st.chainRun || 0) + ' مثل ورا بعض</span>' : '<span class="chip">التحدي وقف — كمّل من هنا</span>')
        : '<span class="chip fire">🔥 ' + ar(st.streak) + ' يوم متواصل</span>');
  var nextIdx = r.nextIdx || null, nextPr = nextIdx ? puzzleFor(nextIdx) : null;
  var timeLine = won ? 'حلّيتها في ' + ar(r.secs) + ' ثانية' + (r.hints ? ' بـ' + ar(r.hints) + ' تلميح' : ' من غير ولا تلميح') : 'المثل كان:';
  return '<div class="result">' +
    '<div class="badge' + (won ? '' : ' miss') + '">' + (won ? '✓' : '✕') + '</div>' +
    '<h1>' + (won ? 'صح عليك!' : 'خسارة المرة دي') + '</h1>' +
    '<div class="streak">' + (won ? streakLine : '<span class="muted" style="font-size:13px">' + (mode === 'practice' ? 'تدريب' : 'السلسلة اتصفّرت — بكرة نبدأ من جديد') + '</span>') + '</div>' +
    '<div class="card reveal">' +
      emojiRow(pr.e) +
      '<div class="p">' + pr.p + '</div>' +
      '<div class="m">' + pr.m + '</div>' +
    '</div>' +
    (mode === 'daily' ? weekStrip() : '') +
    '<div class="stack">' +
      (nextPr
        ? '<div class="nextline">بعده: <span class="nexte">' + nextPr.e + '</span> مثل رقم ' + ar(nextIdx) + '</div>' +
          '<button class="btn btn-primary" data-next="1">المثل اللي بعده ←</button>'
        : '') +
      '<a href="#/share" style="text-decoration:none"><span class="btn btn-ghost">شارك النتيجة</span></a>' +
      '<a href="#/" style="text-decoration:none"><span class="btn btn-ghost">' + (mode === 'practice' ? 'رجوع للدفتر' : 'مثل بكرة ٩ مساءً') + '</span></a>' +
      '<div class="countdown">' + (mode === 'practice' ? '' : timeLine + ' • مثل جديد ' + countdownText()) + '</div>' +
    '</div>' +
  '</div>';
}

/* ---------------- share ---------------- */
function shareText() {
  if (!lastResult) return '';
  var r = lastResult, pr = byId(r.pid), n = dayNumber(gameDay());
  var url = location.origin + location.pathname;
  if (mode !== 'daily') {
    return 'خمّن المثل المصري 🧩\n' + pr.e + ' = ' + pr.p + '\n' + url;
  }
  var lines = ['خمّن المثل المصري — مثل رقم ' + ar(n), pr.e + ' = ' + pr.p];
  if (r.solved) lines.push('حلّيتها في ' + ar(r.secs) + ' ثانية' + (r.hints ? '' : ' من غير ولا تلميح 🔥'));
  lines.push('🔥 ' + ar(st.streak) + ' يوم متواصل');
  lines.push(url);
  return lines.join('\n');
}
function viewShare() {
  if (!lastResult) { setTimeout(function () { go('#/'); }, 0); return ''; }
  var r = lastResult, pr = byId(r.pid), n = dayNumber(gameDay());
  var card =
    '<div class="share-card">' +
      '<div class="brandline">خمّن المثل المصري • ' + (mode === 'daily' ? 'مثل رقم ' + ar(n) : 'تحدي متواصل') + '</div>' +
      emojiRow(pr.e) +
      '<div class="p">' + pr.p + '</div>' +
      '<div class="rule"></div>' +
      '<div class="note">' + (r.solved ? 'حلّيتها في ' + ar(r.secs) + ' ثانية<br>' + (r.hints ? 'بـ' + ar(r.hints) + ' تلميح' : 'من غير ولا تلميح') : 'النهاردة فاتتني 🙈') + '</div>' +
      '<div class="chips"><span class="c">' + ar(solvedCount()) + ' مثل محلول</span><span class="c">' + ar(st.streak) + ' يوم متواصل</span></div>' +
      '<div class="rule"></div>' +
      '<div class="foot">مثل جديد كل يوم • مجانًا</div>' +
    '</div>';
  return '<div class="top"><div class="brand"><b>شارك النتيجة</b><span>خلي أصحابك يلعبوا معاك</span></div>' + streakChip() + '</div>' +
    card +
    '<div class="targets">' +
      '<button class="target" data-share="whatsapp"><span class="ic">💬</span>واتساب</button>' +
      '<button class="target" data-share="telegram"><span class="ic">✈️</span>تيليجرام</button>' +
      '<button class="target" data-share="copy"><span class="ic">🔗</span>نسخ</button>' +
    '</div>' +
    '<div style="padding-top:14px"><button class="btn btn-primary" data-share="native">شارك مع أصحابك</button></div>' +
    '<div class="play-foot" style="margin-top:auto">كل مثل بيجيب ناس جديدة تلعب معاك 🎯</div>';
}

/* ---------------- archive ---------------- */
function viewArchive() {
  var t = gameDay(), rows = '', i, d, k, rec, pr, n, tag, cls, em, title, sub, shown = 0;
  for (i = 0; i < 21; i++) {
    d = shift(t, -i); k = keyOf(d); n = dayNumber(d);
    if (n < 1) continue;
    rec = st.days[k]; pr = puzzleFor(n);
    if (i === 0) { tag = '<span class="tag now">النهاردة</span>'; cls = 'row'; em = '<span class="em2">' + pr.e + '</span>';
      title = 'مثل رقم ' + ar(n); sub = rec ? (rec.solved ? 'حلّيته ✓' : 'خسرته') : 'لسه متلعبش'; }
    else if (rec && rec.solved) { tag = '<span class="tag ok">محلول</span>'; cls = 'row done'; em = '<span class="em2">' + pr.e + '</span>';
      title = pr.p; sub = 'مثل رقم ' + ar(n) + ' • ' + ar(rec.secs) + ' ثانية'; }
    else if (rec) { tag = '<span class="tag no">فات</span>'; cls = 'row missed'; em = '<span class="em2">' + pr.e + '</span>';
      title = pr.p; sub = 'مثل رقم ' + ar(n); }
    else { tag = '<span class="tag no">فات</span>'; cls = 'row locked'; em = '<span class="em2">' + pr.e + '</span>';
      title = 'مثل رقم ' + ar(n); sub = 'اللعبة بدأت يوم ' + ar(dayNumber(parseKey(START))); }
    shown++;
    rows += '<div class="' + cls + '"><span class="n">' + ar(n) + '</span>' + em +
      '<div class="body"><div class="t">' + title + '</div><div class="s">' + sub + '</div></div>' + tag + '</div>';
  }
  var note = (shown <= 1)
    ? '<div class="card" style="padding:16px;font-size:13px;line-height:1.9;color:#5C6A65">اللعبة بدأت النهاردة. كل يوم الساعة ٩ مساءً بيفتح مثل جديد، وهنا هتلاقي كل الأيام اللي فاتت ونتيجتك فيها.</div>'
    : '';
  return '<div class="section-head"><h2>الأرشيف</h2><span class="muted" style="font-size:12px">آخر ٣ أسابيع</span></div>' +
    note + '<div class="list">' + rows + '</div>';
}

/* ---------------- notebook ---------------- */
function viewNotebook() {
  var solved = solvedIds(), done = Object.keys(solved).length;
  var rows = P.slice().sort(function (a, b) { return a.id - b.id; }).map(function (pr) {
    if (solved[pr.id]) {
      return '<details class="rowwrap"><summary><span class="n">' + ar(pr.id) + '</span>' +
        '<span class="em2">' + pr.e + '</span><div class="body"><div class="t">' + pr.p + '</div>' +
        '<div class="s">' + pr.t + '</div></div><span class="tag ok">محلول</span></summary>' +
        '<div class="mean">' + pr.m + '</div></details>';
    }
    return '<div class="row locked"><span class="n">' + ar(pr.id) + '</span><span class="em2" style="opacity:.45">' + pr.e +
      '</span><div class="body"><div class="t">؟؟؟</div></div><span class="tag no">مقفول</span></div>';
  }).join('');
  var pct = Math.round(done / P.length * 100);
  return '<div class="section-head"><h2>دفتر الأمثال</h2><span class="chip">' + ar(done) + ' من ' + ar(P.length) + '</span></div>' +
    '<div class="card" style="padding:16px"><div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-bottom:8px">' +
      '<span>جمعت ' + ar(done) + ' مثل من ' + ar(P.length) + '</span><span>' + ar(pct) + '٪</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<div style="margin-top:14px"><button class="btn btn-ghost btn-sm" data-practice="1">🎲 تدرّب على مثل جديد</button></div></div>' +
    '<div class="list">' + rows + '</div>';
}

/* ---------------- flow ---------------- */
function toast(msg) {
  var t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 1900);
}
function recordResult(solved) {
  var secs = elapsed(), hints = 2 - cur.hints;
  var nextIdx = (mode === 'daily') ? dayNumber(gameDay()) + 1 : (cur.idx ? cur.idx + 1 : null);
  lastResult = { pid: cur.pid, solved: solved, secs: secs, hints: hints, nextIdx: nextIdx };
  if (mode === 'practice' || mode === 'chain') {
    if (solved && st.practice.indexOf(cur.pid) < 0) st.practice.push(cur.pid);
    if (mode === 'chain') {
      st.chainRun = solved ? (st.chainRun || 0) + 1 : 0;
      st.chainIdx = solved ? nextIdx : (cur.idx || null);
    }
  } else {
    var k = todayKey();
    st.days[k] = { pid: cur.pid, solved: solved, secs: secs, hints: hints };
    if (solved) {
      var prev = keyOf(shift(parseKey(k), -1));
      if (st.lastDay !== k) {
        st.streak = (st.lastDay === prev) ? (st.streak || 0) + 1 : 1;
        st.lastDay = k;
        st.best = Math.max(st.best || 0, st.streak);
      }
    } else {
      if (st.lastDay !== k) { st.streak = 0; st.lastDay = k; }
    }
  }
  if (window.nmTrack) nmTrack('complete', { ok: solved ? 1 : 0, secs: secs, hints: hints, mode: mode });
  save(); cur.over = true;
  if (timerId) { clearInterval(timerId); timerId = null; }
  go('#/result');
}
function answer(id) {
  if (!cur || cur.over) return;
  if (id === cur.pid) { recordResult(true); return; }
  cur.wrong.push(id);
  if (cur.wrong.length >= 2) { recordResult(false); return; }
  render();
  var el = document.querySelector('.opt.wrong');
  if (el) { el.classList.add('shake'); }
  toast('غلط — فاضلك محاولة واحدة');
}
function hint() {
  if (!cur || cur.over) return;
  if (cur.hints <= 0) { toast('التلميحات خلصت'); return; }
  var wrongs = cur.opts.filter(function (id) { return id !== cur.pid && cur.wrong.indexOf(id) < 0; });
  if (wrongs.length <= 1) { toast('مفيش تلميح تاني يفيد'); return; }
  cur.hidden = (cur.hidden || []).concat(shuffled(wrongs, cur.pid + cur.hints).slice(0, 2));
  cur.hints--;
  render();
  toast(cur.pr && cur.pr.clue ? 'شيلنا اتنين غلط — ' + cur.pr.clue : 'شيلنا اتنين غلط');
}
function share(kind) {
  var txt = shareText();
  if (!txt) return;
  if (kind === 'whatsapp') { window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); return; }
  if (kind === 'telegram') { window.open('https://t.me/share/url?url=' + encodeURIComponent(location.origin + location.pathname) + '&text=' + encodeURIComponent(txt), '_blank'); return; }
  if (kind === 'copy') {
    var done = function () { toast('اتنسخ — ابعته لأصحابك'); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(done, function () { legacyCopy(txt); done(); }); }
    else { legacyCopy(txt); done(); }
    return;
  }
  if (navigator.share) {
    navigator.share({ title: 'خمّن المثل المصري', text: txt }).catch(function () {});
  } else {
    legacyCopy(txt); toast('اتنسخ — ابعته لأصحابك');
  }
}
function legacyCopy(txt) {
  var ta = document.createElement('textarea');
  ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}
function go(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}
function route() { return location.hash || '#/'; }
function render() {
  var app = document.getElementById('app');
  var r = route();
  if ((r === '#/result' || r === '#/share') && !lastResult) {
    var rec = st.days[todayKey()];
    if (rec) lastResult = { pid: rec.pid, solved: rec.solved, secs: rec.secs, hints: rec.hints };
  }
  if (r === '#/play' && !cur) { location.hash = '#/'; return; }
  var html = '', navBar = true;
  if (r === '#/') html = viewHome();
  else if (r === '#/play') html = viewPlay();
  else if (r === '#/result') html = viewResult();
  else if (r === '#/share') html = viewShare();
  else if (r === '#/archive') html = viewArchive();
  else if (r === '#/notebook') html = viewNotebook();
  else { location.hash = '#/'; return; }
  if (r === '#/play' || r === '#/result' || r === '#/share') navBar = false;
  app.className = 'app' + (navBar ? '' : ' no-nav');
  app.innerHTML = '<div class="fade">' + html + '</div>' + (navBar ? nav(r === '#/' ? '#/' : r) : '');
  window.scrollTo(0, 0);
  if (timerId) { clearInterval(timerId); timerId = null; }
  if (r === '#/play') {
    timerId = setInterval(function () {
      var el = document.getElementById('clock');
      if (!el) return;
      el.textContent = clockText(elapsed());
    }, 1000);
  }
}
document.addEventListener('click', function (ev) {
  var t = ev.target.closest ? ev.target.closest('[data-go],[data-opt],[data-skip],[data-hint],[data-share],[data-practice],[data-start],[data-next],[data-chain]') : null;
  if (!t) return;
  if (t.hasAttribute('data-next')) {
    var nx = (lastResult && lastResult.nextIdx) ? lastResult.nextIdx : dayNumber(gameDay()) + 1;
    startPlay(puzzleFor(nx).id, 'chain', nx);
    return;
  }
  if (t.hasAttribute('data-chain')) {
    var cx = st.chainIdx || (dayNumber(gameDay()) + 1);
    startPlay(puzzleFor(cx).id, 'chain', cx);
    return;
  }
  if (t.hasAttribute('data-go')) { ev.preventDefault(); go(t.getAttribute('data-go')); return; }
  if (t.hasAttribute('data-opt')) { answer(Number(t.getAttribute('data-opt'))); return; }
  if (t.hasAttribute('data-skip')) { recordResult(false); return; }
  if (t.hasAttribute('data-hint')) { hint(); return; }
  if (t.hasAttribute('data-share')) { share(t.getAttribute('data-share')); return; }
  if (t.hasAttribute('data-start')) {
    startPlay(puzzleFor(dayNumber(gameDay())).id, 'daily');
    return;
  }
  if (t.hasAttribute('data-practice')) {
    var solved = solvedIds();
    var pool = P.filter(function (x) { return !solved[x.id]; });
    if (!pool.length) pool = P;
    startPlay(shuffled(pool, Date.now())[0].id, 'practice');
    return;
  }
});
window.addEventListener('hashchange', render);
window.addEventListener('pageshow', function () { render(); });
render();
})();
