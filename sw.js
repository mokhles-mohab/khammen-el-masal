/* ============================================================
   خمّن المثل المصري — Service Worker
   بيخلي اللعبة تفتح أوفلاين بعد أول زيارة.

   كل المسارات هنا relative، عشان يشتغل على GitHub Pages
   تحت مسار /khammen-el-masal/ من غير أي تعديل.

   لما تنشر نسخة جديدة: غيّر VERSION تحت (مثلاً v2).
   ============================================================ */

const VERSION = 'v2';
const CORE_CACHE = 'km-core-' + VERSION;
const RUNTIME_CACHE = 'km-runtime-' + VERSION;
const FONT_CACHE = 'km-fonts-' + VERSION;

/* الأصول الأساسية — لازم تكون موجودة عشان اللعبة تفتح أوفلاين */
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './proverbs.js',
  './polish.js',
  './nb.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './apple-touch-icon-180.png',
  './favicon-32.png'
];

/* ملفات بقت في المشروع وممكن تكون مش موجودة — لو مش موجودة التثبيت بيكمّل عادي */
const OPTIONAL_ASSETS = [
  './app.js',
  './polish.js',
  './nb.js',
  './styles.css',
  './styles/app.css'
];

/* استضافة الخطوط — بتتكاش أوفلاين كمان */
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

/* لو الشبكة اتأخرت أكتر من كده في فتح الصفحة، نعرض النسخة المحفوظة */
const NAV_TIMEOUT = 4000;

/* ---------------- install ---------------- */

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const core = await caches.open(CORE_CACHE);
      await Promise.all(
        CORE_ASSETS.map(async (url) => {
          try {
            const res = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
            if (res && (res.ok || res.type === 'opaque')) await core.put(url, res.clone());
          } catch (err) {
            /* أصل مش متاح دلوقتي — مش بنفشّل التثبيت بسببه */
          }
        })
      );

      const optional = await caches.open(RUNTIME_CACHE);
      await Promise.all(
        OPTIONAL_ASSETS.map(async (url) => {
          try {
            const res = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
            if (res && res.ok) await optional.put(url, res.clone());
          } catch (err) {
            /* الملف مش موجود في المشروع — عادي */
          }
        })
      );

      await self.skipWaiting();
    })()
  );
});

/* ---------------- activate ---------------- */

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [CORE_CACHE, RUNTIME_CACHE, FONT_CACHE];
      const names = await caches.keys();
      await Promise.all(
        names.map((name) => (keep.indexOf(name) === -1 ? caches.delete(name) : null))
      );
      await self.clients.claim();
    })()
  );
});

/* ---------------- fetch ---------------- */

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  /* الخطوط: كاش أولاً، وبعدين الشبكة */
  if (url.origin !== self.location.origin) {
    if (FONT_HOSTS.indexOf(url.hostname) !== -1) {
      event.respondWith(fontHandler(req));
    }
    return;
  }

  /* فتح الصفحة نفسها: الشبكة الأول (عشان التحديثات توصل) وكاش لو مفيش نت */
  if (req.mode === 'navigate') {
    event.respondWith(navigationHandler(req));
    return;
  }

  event.respondWith(assetHandler(req));
});

/* الشبكة الأول للصفحة، مع fallback للنسخة المحفوظة */
async function navigationHandler(req) {
  const core = await caches.open(CORE_CACHE);
  try {
    const res = await withTimeout(fetch(req), NAV_TIMEOUT);
    if (res && res.ok) {
      /* بنحدّث الـshell المحفوظ بآخر نسخة */
      core.put('./index.html', res.clone());
      return res;
    }
  } catch (err) {
    /* أوفلاين أو الشبكة بطيئة — نكمّل على الكاش */
  }

  const cached =
    (await core.match(req, { ignoreSearch: true })) ||
    (await core.match('./index.html')) ||
    (await core.match('./'));

  return cached || offlinePage();
}

/* الأصول: كاش أولاً. ملفات الكود (js/css) بترجع من الكاش فوراً وبتتحدث في الخلفية */
async function assetHandler(req) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(req, { ignoreSearch: true });
  const isCode = /\.(?:js|mjs|css)$/i.test(new URL(req.url).pathname);

  if (cached) {
    if (isCode) revalidate(cache, req);
    return cached;
  }

  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const core = await caches.open(CORE_CACHE);
    const inCore = await core.match(req, { ignoreSearch: true });
    if (inCore) return inCore;
    return Response.error();
  }
}

async function fontHandler(req) {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  } catch (err) {
    return Response.error();
  }
}

/* تحديث صامت في الخلفية */
function revalidate(cache, req) {
  fetch(req)
    .then((res) => {
      if (res && res.ok) cache.put(req, res.clone());
    })
    .catch(() => {});
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/* صفحة بديلة لو مفيش أي حاجة محفوظة (نادراً) */
function offlinePage() {
  const html =
    '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>خمّن المثل المصري</title>' +
    '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;' +
    'background:#FBF4E8;color:#1C2A28;font-family:system-ui,sans-serif;text-align:center;padding:24px">' +
    '<div><div style="font-size:44px;margin-bottom:12px">📴</div>' +
    '<h1 style="font-size:20px;margin:0 0 8px">مفيش إنترنت</h1>' +
    '<p style="color:#7A8580;font-size:14px;line-height:1.8;margin:0">افتح اللعبة مرة واحدة وانت متصل، ' +
    'وبعد كده هتشتغل أوفلاين عادي.</p></div></body></html>';
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

/* ---------------- messages ---------------- */

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'VERSION' && event.source) {
    event.source.postMessage({ type: 'VERSION', version: VERSION });
  }
});
