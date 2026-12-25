/* ============================================================
   خمّن المثل المصري — polish.js
   طبقة تحسينات اختيارية بتتحمّل بعد سكربت اللعبة.

   مابتلمسش منطق اللعبة خالص: بتشتغل على الـDOM الموجود
   وعلى أحداث المتصفح بس. لو حاجة منها فشلت، اللعبة بتكمّل عادي.

   بتحتوي على:
   1) تسجيل الـservice worker (أوفلاين)
   2) صوت خفيف (WebAudio) — مقفول افتراضياً + زرار كتم
   3) زرار تثبيت اللعبة (beforeinstallprompt)
   4) لمسات حركة (انتقال الشاشات + نبضة على الإجابة)
   5) مشاركة النتيجة كصورة 1080×1080 (canvas)
   ============================================================ */

const APP_SEL = '#app';
const SOUND_KEY = 'khammen-el-masal.sound';
const prefersReduced =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- helpers ---------------- */

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html != null) node.innerHTML = html;
  return node;
}

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    /* التخزين مقفول — مفيش مشكلة */
  }
}

function route() {
  return location.hash || '#/';
}

function appEl() {
  return document.querySelector(APP_SEL);
}

function isStandalone() {
  return (
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

/* ---------------- 0) ستايل بسيط لكل الإضافات ---------------- */

const CSS = `
.km-install{display:flex;align-items:center;gap:12px;padding:13px 14px;border-radius:20px;
  background:#fff;border:1px solid rgba(234,224,207,.8);box-shadow:0 6px 16px rgba(28,42,40,.06);
  transition:opacity .25s ease, transform .25s ease}
.km-install.km-out{opacity:0;transform:translateY(-4px)}
.km-install .km-i-ic{width:40px;height:40px;border-radius:13px;background:#E3F0EC;color:#0E5B54;
  display:flex;align-items:center;justify-content:center;font-size:19px;flex:0 0 auto}
.km-install .km-i-tx{flex:1;min-width:0;text-align:right}
.km-install .km-i-tx b{display:block;font-size:14px;font-weight:800;line-height:1.4}
.km-install .km-i-tx span{display:block;font-size:11.5px;color:#7A8580;margin-top:1px}
.km-install button{flex:0 0 auto;height:38px;padding:0 16px;border-radius:12px;border:0;
  background:#0E5B54;color:#fff;font-family:inherit;font-weight:800;font-size:13.5px;cursor:pointer;
  transition:transform .12s ease,filter .12s ease}
.km-install button:active{transform:scale(.97);filter:brightness(1.08)}

.km-ioshint{font-size:11.5px;color:#7A8580;text-align:center;line-height:1.8;padding:2px 6px 4px}
.km-ioshint b{color:#1C2A28}

.km-sound{position:fixed;left:12px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:40;
  width:44px;height:44px;border-radius:14px;background:rgba(255,255,255,.94);border:1px solid #EAE0CF;
  box-shadow:0 6px 16px rgba(28,42,40,.10);font-size:18px;line-height:1;display:flex;align-items:center;
  justify-content:center;cursor:pointer;font-family:inherit;color:#1C2A28;
  transition:transform .15s ease,background .15s ease;backdrop-filter:blur(8px)}
.km-sound .km-lbl{display:none}
.km-sound:active{transform:scale(.94)}
.km-sound.km-on{background:#E3F0EC;border-color:#CFE0DA}
/* جوه الشريط السفلي: بياخد شكل التبويبات */
.km-sound.km-navsound{position:static;flex:1 1 0;width:auto;height:auto;min-width:0;border:0;box-shadow:none;
  background:transparent;border-radius:16px;padding:6px 0;display:flex;flex-direction:column;gap:4px;
  font-size:11px;font-weight:800;color:#7A8580;backdrop-filter:none}
.km-sound.km-navsound .km-ic{font-size:19px;line-height:1}
.km-sound.km-navsound .km-lbl{display:block}
.km-sound.km-navsound.km-on{background:#E3F0EC;color:#0E5B54;border:0}
.km-sound.km-off{display:none}

.km-toast{position:fixed;bottom:calc(96px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%) translateY(6px);
  background:#1C2A28;color:#fff;font-family:inherit;font-size:13px;font-weight:800;padding:10px 16px;
  border-radius:999px;z-index:60;opacity:0;pointer-events:none;max-width:82vw;text-align:center;
  transition:opacity .22s ease, transform .22s ease}
.km-toast.km-show{opacity:1;transform:translateX(-50%) translateY(0)}

.km-sharewrap{padding-top:10px}
.km-sharewrap .km-share{width:100%}

/* انتقال الشاشات */
#app > .fade{animation:none!important}
#app > .fade.km-sliding{transition:opacity .26s ease, transform .26s cubic-bezier(.2,.7,.3,1)}

/* نبضة على الإجابة والنتيجة */
.km-pulse-good{transition:transform .22s cubic-bezier(.2,.9,.3,1.2), box-shadow .22s ease}
.km-pulse-bad{transition:transform .2s ease, box-shadow .2s ease}
.km-pop{transition:transform .3s cubic-bezier(.2,.9,.3,1.3), box-shadow .3s ease}

@media (prefers-reduced-motion: reduce){
  #app > .fade.km-sliding,.km-pulse-good,.km-pulse-bad,.km-pop,.km-install,.km-sound{transition:none!important}
}
`;

function injectCSS() {
  if (document.getElementById('km-style')) return;
  const style = el('style');
  style.id = 'km-style';
  style.textContent = CSS;
  document.head.appendChild(style);
}

/* ---------------- 1) service worker ---------------- */

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const start = () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      /* لو التسجيل فشل (http بدل https مثلاً) اللعبة بتشتغل عادي */
    });
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

/* ---------------- 2) الصوت ---------------- */

let audioCtx = null;
let muted = safeGet(SOUND_KEY) !== '1'; // الافتراضي: مقفول

function ctx() {
  if (!audioCtx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function note(freq, at, dur, type, vol) {
  const c = ctx();
  if (!c) return;
  const t = c.currentTime + at;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol || 0.05, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const SOUNDS = {
  correct: () => {
    note(587.33, 0, 0.1, 'sine', 0.05);
    note(880.0, 0.09, 0.16, 'sine', 0.045);
  },
  wrong: () => {
    note(196.0, 0, 0.13, 'triangle', 0.05);
    note(146.83, 0.1, 0.18, 'triangle', 0.045);
  },
  win: () => {
    note(523.25, 0, 0.12, 'sine', 0.045);
    note(659.25, 0.1, 0.12, 'sine', 0.045);
    note(783.99, 0.2, 0.12, 'sine', 0.045);
    note(1046.5, 0.3, 0.26, 'sine', 0.04);
  }
};

function play(name) {
  if (muted) return;
  try {
    const fn = SOUNDS[name];
    if (fn) fn();
  } catch (e) {
    /* المتصفح رافض الصوت — مفيش مشكلة */
  }
}

let soundBtn = null;

function makeSoundBtn() {
  const btn = el('button', 'km-sound');
  btn.type = 'button';
  btn.innerHTML = '<span class="km-ic">🔇</span><span class="km-lbl">الصوت</span>';
  btn.addEventListener('click', (ev) => {
    ev.preventDefault();
    muted = !muted;
    safeSet(SOUND_KEY, muted ? '0' : '1');
    paintSound();
    if (!muted) play('correct');
  });
  return btn;
}

function paintSound() {
  if (!soundBtn) return;
  const ic = soundBtn.querySelector('.km-ic');
  if (ic) ic.textContent = muted ? '🔇' : '🔊';
  soundBtn.classList.toggle('km-on', !muted);
  soundBtn.setAttribute('aria-label', muted ? 'تشغيل الصوت' : 'كتم الصوت');
  soundBtn.setAttribute('title', muted ? 'تشغيل الصوت' : 'كتم الصوت');
  soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
}

/* مكان الزرار: في الشريط السفلي لو موجود، وإلا في ركن اللعب، وإلا مخفي */
function mountSoundToggle(now) {
  if (!soundBtn) soundBtn = makeSoundBtn();

  const navInner = document.querySelector('#app .nav-inner');
  const floating = now === '#/play';

  if (navInner) {
    if (soundBtn.parentNode !== navInner) {
      soundBtn.className = 'km-sound km-navsound';
      navInner.appendChild(soundBtn);
    }
    soundBtn.classList.remove('km-off');
  } else if (floating) {
    if (soundBtn.parentNode !== document.body) {
      soundBtn.className = 'km-sound';
      document.body.appendChild(soundBtn);
    }
    soundBtn.classList.remove('km-off');
  } else {
    soundBtn.classList.add('km-off');
  }

  paintSound();
}

/* ---------------- 3) زرار التثبيت ---------------- */

let installPrompt = null;

function mountInstall() {
  const app = appEl();
  if (!app || route() !== '#/') return;
  const existing = app.querySelector('.km-install');
  const canShow = !!installPrompt && !isStandalone();

  if (!canShow) {
    if (existing) existing.remove();
    mountIosHint(app);
    return;
  }
  if (existing) return;

  const card = el('div', 'km-install');
  card.innerHTML =
    '<span class="km-i-ic">📲</span>' +
    '<div class="km-i-tx"><b>ثبّت اللعبة على شاشتك</b><span>تفتح أوفلاين وتشتغل زي التطبيق</span></div>' +
    '<button type="button">تثبيت</button>';

  card.querySelector('button').addEventListener('click', async (ev) => {
    ev.preventDefault();
    if (!installPrompt) return;
    const prompt = installPrompt;
    installPrompt = null;
    try {
      prompt.prompt();
      await prompt.userChoice;
    } catch (e) {
      /* المستخدم قفل النافذة */
    }
    card.classList.add('km-out');
    setTimeout(() => card.remove(), 260);
  });

  const anchor = app.querySelector('.chainwrap') || app.querySelector('.fade');
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(card, anchor.nextSibling);
  else app.querySelector('.fade')?.appendChild(card);
}

/* آيفون مابيدعمش beforeinstallprompt — بنحط سطر إرشاد صغير */
function mountIosHint(app) {
  const isIos =
    /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  if (!isIos || isStandalone()) return;
  if (app.querySelector('.km-ioshint')) return;
  const anchor = app.querySelector('.chainwrap');
  if (!anchor || !anchor.parentNode) return;
  const hint = el(
    'div',
    'km-ioshint',
    'للآيفون: من زرار المشاركة في سفاري اختار <b>إضافة إلى الشاشة الرئيسية</b>'
  );
  anchor.parentNode.insertBefore(hint, anchor.nextSibling);
}

window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault();
  installPrompt = ev;
  mountInstall();
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  document.querySelector('.km-install')?.remove();
});

/* ---------------- 4) الحركة ---------------- */

const TAB_ORDER = ['#/', '#/archive', '#/notebook'];

let lastFadeNode = null;

function screenTransition(prevRoute, nextRoute) {
  if (prefersReduced) return;
  const fade = document.querySelector('#app > .fade');
  if (!fade || fade === lastFadeNode) return;
  lastFadeNode = fade;

  let dx = 0;
  let dy = 8;
  const a = TAB_ORDER.indexOf(prevRoute);
  const b = TAB_ORDER.indexOf(nextRoute);
  if (a >= 0 && b >= 0 && a !== b) {
    dx = b > a ? -14 : 14; // RTL: التبويب اللي بعده بيجي من الشمال
    dy = 0;
  }

  fade.classList.add('km-sliding');
  fade.style.opacity = '0';
  fade.style.transform = `translate(${dx}px, ${dy}px)`;

  const finish = () => {
    fade.style.opacity = '';
    fade.style.transform = '';
    setTimeout(() => fade.classList.remove('km-sliding'), 280);
  };

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      fade.style.opacity = '1';
      fade.style.transform = 'translate(0, 0)';
      setTimeout(finish, 300);
    });
  });
}

function pulseBadge(badge) {
  if (prefersReduced) return;
  badge.classList.add('km-pop');
  badge.style.transform = 'scale(.72)';
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      badge.style.transform = 'scale(1.06)';
      setTimeout(() => {
        badge.style.transform = '';
        setTimeout(() => badge.classList.remove('km-pop'), 320);
      }, 200);
    });
  });
}

function pulseOption(opt) {
  if (!opt || prefersReduced) return;
  opt.classList.add('km-pulse-bad');
  opt.style.boxShadow = '0 0 0 3px rgba(228,87,46,.16)';
  setTimeout(() => {
    opt.style.boxShadow = '';
    setTimeout(() => opt.classList.remove('km-pulse-bad'), 220);
  }, 220);
}

/* ---------------- 5) مشاركة كصورة ---------------- */

function readShareData() {
  const card = document.querySelector('#app .share-card');
  if (!card) return null;

  const brand = card.querySelector('.brandline');
  const emojiRow = card.querySelector('.emoji-row');
  const title = card.querySelector('.p');
  const noteEl = card.querySelector('.note');
  const chips = Array.from(card.querySelectorAll('.chips .c')).map((n) =>
    n.textContent.trim()
  );
  const foot = card.querySelector('.foot');

  if (!title || !emojiRow) return null;

  const noteLines = noteEl
    ? noteEl.innerText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return {
    brand: brand ? brand.textContent.trim() : 'خمّن المثل المصري',
    emoji: emojiRow.textContent.trim(),
    title: title.textContent.trim(),
    note: noteLines,
    chips,
    foot: foot ? foot.textContent.trim() : '',
    host: location.host + location.pathname.replace(/\/index\.html$/, '/')
  };
}

function splitEmoji(str) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    try {
      const seg = new Intl.Segmenter('ar', { granularity: 'grapheme' });
      return Array.from(seg.segment(str))
        .map((s) => s.segment)
        .filter((s) => s.trim().length);
    } catch (e) {
      /* fallback تحت */
    }
  }
  return Array.from(str).filter((s) => s.trim().length);
}

function roundRect(c, x, y, w, h, r) {
  if (c.roundRect) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    return;
  }
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

function wrapLines(c, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (c.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const FONT_AR = '"Cairo","Noto Sans Arabic","Segoe UI",system-ui,sans-serif';
const FONT_EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Noto Emoji",sans-serif';

function drawShareCard(data) {
  const S = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const c = canvas.getContext('2d');
  c.direction = 'rtl';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';

  /* الخلفية: نفس تدرّج كارت المشاركة في اللعبة */
  const bg = c.createLinearGradient(0, 0, S * 0.85, S);
  bg.addColorStop(0, '#12736A');
  bg.addColorStop(0.55, '#0B4A45');
  bg.addColorStop(1, '#0A423E');
  c.fillStyle = bg;
  c.fillRect(0, 0, S, S);

  const glow = c.createRadialGradient(S / 2, -S * 0.15, 0, S / 2, -S * 0.15, S * 0.95);
  glow.addColorStop(0, 'rgba(58,180,167,.35)');
  glow.addColorStop(1, 'rgba(58,180,167,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, S, S);

  /* نقاط خفيفة زي الكارت */
  c.fillStyle = 'rgba(255,255,255,.085)';
  for (let y = 12; y < S; y += 30) {
    for (let x = 12; x < S; x += 30) {
      c.beginPath();
      c.arc(x, y, 2.4, 0, Math.PI * 2);
      c.fill();
    }
  }

  const CREAM = '#FBF4E8';
  const GOLD = '#F2A63B';
  const MAXW = 880;

  /* ---- بناء البلوكات وقياسها ---- */
  const blocks = [];
  const gap = (h) => blocks.push({ h, draw: () => {} });
  const text = (t, size, alpha, weight, ltr) =>
    blocks.push({
      h: size * 1.5,
      draw: (y) => {
        c.font = `${weight || 700} ${size}px ${FONT_AR}`;
        c.fillStyle = `rgba(251,244,232,${alpha == null ? 1 : alpha})`;
        if (ltr) {
          /* الروابط لاتينية: لازم تتكتب LTR عشان ما تتقلبش */
          c.save();
          c.direction = 'ltr';
          c.fillText(t, S / 2, y + size);
          c.restore();
        } else {
          c.fillText(t, S / 2, y + size);
        }
      }
    });

  const para = (t, size, weight, lh, alpha) => {
    c.font = `${weight} ${size}px ${FONT_AR}`;
    const lines = wrapLines(c, t, MAXW);
    blocks.push({
      h: lines.length * size * lh,
      draw: (y) => {
        c.font = `${weight} ${size}px ${FONT_AR}`;
        c.fillStyle = `rgba(251,244,232,${alpha == null ? 1 : alpha})`;
        lines.forEach((ln, i) => c.fillText(ln, S / 2, y + size + i * size * lh));
      }
    });
  };

  const rule = () =>
    blocks.push({
      h: 2,
      draw: (y) => {
        c.fillStyle = 'rgba(255,255,255,.18)';
        c.fillRect(S / 2 - 400, y, 800, 2);
      }
    });

  const emojiBlock = (t) => {
    const parts = splitEmoji(t);
    const size = 108;
    const space = 22;
    c.font = `400 ${size}px ${FONT_EMOJI}`;
    const widths = parts.map((p) => Math.max(c.measureText(p).width, size * 0.62));
    const total = widths.reduce((a, b) => a + b, 0) + space * (parts.length - 1);
    blocks.push({
      h: size * 1.35,
      draw: (y) => {
        c.font = `400 ${size}px ${FONT_EMOJI}`;
        /* زي اللعبة: الإيموجي من الشمال لليمين */
        let x = S / 2 - total / 2;
        parts.forEach((p, i) => {
          c.fillText(p, x + widths[i] / 2, y + size);
          x += widths[i] + space;
        });
      }
    });
  };

  const chipsBlock = (items) => {
    if (!items.length) return;
    const size = 34;
    const padX = 30;
    const h = 76;
    c.font = `800 ${size}px ${FONT_AR}`;
    const widths = items.map((t) => c.measureText(t).width + padX * 2);
    const total = widths.reduce((a, b) => a + b, 0) + 20 * (items.length - 1);
    blocks.push({
      h,
      draw: (y) => {
        c.font = `800 ${size}px ${FONT_AR}`;
        let x = S / 2 + total / 2;
        items.forEach((t, i) => {
          x -= widths[i];
          c.fillStyle = 'rgba(255,255,255,.13)';
          roundRect(c, x, y, widths[i], h, 18);
          c.fill();
          c.fillStyle = CREAM;
          c.fillText(t, x + widths[i] / 2, y + h / 2 + size * 0.36);
          x -= 20;
        });
      }
    });
  };

  gap(0);
  text(data.brand, 34, 0.72, 700);
  gap(46);
  emojiBlock(data.emoji);
  gap(34);
  para(data.title, 78, 900, 1.34, 1);
  gap(44);
  rule();
  gap(40);
  data.note.forEach((line, i) =>
    para(line, 44, 600, 1.5, i === 0 ? 0.95 : 0.82)
  );
  if (data.chips.length) {
    gap(40);
    chipsBlock(data.chips);
  }
  gap(40);
  rule();
  gap(30);
  if (data.foot) text(data.foot, 32, 0.7, 700);
  gap(16);
  text(data.host, 26, 0.5, 600, true);

  /* ---- الرسم في النص بالظبط ---- */
  const total = blocks.reduce((sum, b) => sum + b.h, 0);
  let y = Math.max(70, (S - total) / 2);

  if (total > S - 120) {
    const k = (S - 120) / total;
    c.save();
    c.translate(S / 2, S / 2);
    c.scale(k, k);
    c.translate(-S / 2, -S / 2);
    let yy = Math.max(0, (S - total) / 2);
    blocks.forEach((b) => {
      b.draw(yy);
      yy += b.h;
    });
    c.restore();
  } else {
    blocks.forEach((b) => {
      b.draw(y);
      y += b.h;
    });
  }

  /* خط ذهبي رفيع تحت */
  c.fillStyle = GOLD;
  roundRect(c, S / 2 - 44, S - 54, 88, 8, 4);
  c.fill();

  return canvas;
}

function dataUrlToBlob(dataUrl) {
  const parts = dataUrl.split(',');
  const mime = /:(.*?);/.exec(parts[0])[1];
  const bin = atob(parts[1]);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

function kmToast(msg) {
  let t = document.querySelector('.km-toast');
  if (!t) {
    t = el('div', 'km-toast');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  requestAnimationFrame(() => t.classList.add('km-show'));
  clearTimeout(t._kmh);
  t._kmh = setTimeout(() => t.classList.remove('km-show'), 2100);
}

async function shareAsImage() {
  const data = readShareData();
  if (!data) {
    kmToast('افتح شاشة النتيجة الأول');
    return;
  }

  let file = null;
  try {
    const canvas = drawShareCard(data);
    /* toDataURL متزامن — عشان ما نضيّعش تصريح اللمس المطلوب للمشاركة */
    const blob = dataUrlToBlob(canvas.toDataURL('image/png'));
    file = new File([blob], 'khammen-el-masal.png', { type: 'image/png' });
  } catch (e) {
    file = null;
  }

  const text = data.title;
  const url = location.origin + location.pathname;

  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'خمّن المثل المصري', text });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }

  if (navigator.share) {
    try {
      await navigator.share({ title: 'خمّن المثل المصري', text: text + '\n' + url, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }

  if (file) {
    download(file, 'khammen-el-masal.png');
    kmToast('نزّلنا الصورة — ابعتها لأصحابك');
  } else {
    kmToast('مش قادرين نعمل الصورة دلوقتي');
  }
}

function mountShareButton() {
  const app = appEl();
  if (!app || route() !== '#/share') return;
  if (app.querySelector('.km-share')) return;
  const targets = app.querySelector('.targets');
  if (!targets || !targets.parentNode) return;

  const wrap = el('div', 'km-sharewrap');
  const btn = el('button', 'btn btn-ghost km-share');
  btn.type = 'button';
  btn.textContent = '📸 شارك النتيجة كصورة';
  btn.addEventListener('click', (ev) => {
    ev.preventDefault();
    shareAsImage();
  });
  wrap.appendChild(btn);
  targets.parentNode.insertBefore(wrap, targets.nextSibling);
}

/* ---------------- 6) المزامنة مع إعادة رسم اللعبة ---------------- */

let lastRoute = null;
let lastWrong = 0;

function sync() {
  const app = appEl();
  if (!app) return;

  const now = route();

  if (now !== lastRoute) {
    screenTransition(lastRoute, now);
    lastWrong = 0;
    lastRoute = now;
  }

  mountSoundToggle(now);
  mountInstall();
  mountShareButton();

  if (now === '#/play') {
    const wrongs = app.querySelectorAll('.opt.wrong');
    let fresh = null;
    wrongs.forEach((opt) => {
      if (!opt.dataset.kmWrong) {
        opt.dataset.kmWrong = '1';
        fresh = opt;
      }
    });
    if (fresh && wrongs.length > lastWrong) {
      pulseOption(fresh);
      play('wrong');
    }
    lastWrong = wrongs.length;
  }

  if (now === '#/result') {
    const badge = app.querySelector('.badge');
    if (badge && !badge.dataset.kmPulsed) {
      badge.dataset.kmPulsed = '1';
      pulseBadge(badge);
      play(badge.classList.contains('miss') ? 'wrong' : 'win');
    }
  }
}

function boot() {
  try {
    injectCSS();
  } catch (e) {
    /* حتى لو الستايل فشل، الباقي بيكمّل */
  }

  const app = appEl();
  if (app) {
    const obs = new MutationObserver(() => {
      requestAnimationFrame(sync);
    });
    obs.observe(app, { childList: true });
  }

  window.addEventListener('hashchange', () => {
    /* الرندر بيحصل بعد الهاش، والمشاهد بيلقط الباقي */
    setTimeout(sync, 0);
  });

  sync();
  registerSW();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
