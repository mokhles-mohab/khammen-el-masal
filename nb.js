/*!
 * NumBoard beacon v1 — عدّاد مجهول بدون كوكيز.
 * الاستخدام (سطر واحد في أي لعبة/صفحة):
 *   <script async src="https://YOUR-WORKER.workers.dev/nb.js" data-endpoint="https://YOUR-WORKER.workers.dev/c" data-site="khammen"></script>
 * وتسجيل الأحداث من كود اللعبة:
 *   nmTrack('start'); nmTrack('complete', { ok: 1, secs: 42 });
 */
(function () {
  'use strict';

  var me = document.currentScript;
  if (!me) {
    var all = document.getElementsByTagName('script');
    me = all[all.length - 1];
  }

  var ep = me && me.getAttribute('data-endpoint');
  var site = (me && me.getAttribute('data-site')) || location.hostname;
  if (!ep) return;
  try { ep = new URL(ep, location.href).href; } catch (e) { return; }

  // احترام اختيار المستخدم: لو مفعّل Do Not Track، مفيش أي إرسال
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1') return;

  site = String(site).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  if (!site) return;

  var SID_KEY = 'nb.sid';

  function rand() {
    try {
      var a = new Uint8Array(12);
      (window.crypto || window.msCrypto).getRandomValues(a);
      var s = '', i;
      for (i = 0; i < a.length; i++) s += ('0' + a[i].toString(16)).slice(-2);
      return s;
    } catch (e) {
      return 'x' + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
    }
  }

  // معرّف الجلسة في sessionStorage: مش كوكي، ومش بيتشارك بين المواقع، وبيموت مع التاب
  function sid() {
    try {
      var v = sessionStorage.getItem(SID_KEY);
      if (v && /^[A-Za-z0-9_-]{8,48}$/.test(v)) return v;
      v = rand();
      sessionStorage.setItem(SID_KEY, v);
      return v;
    } catch (e) {
      return rand();
    }
  }

  function device() {
    var ua = navigator.userAgent || '';
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
    if (/Mobi|Android|iPhone|iPod|Windows Phone/i.test(ua)) return 'mobile';
    return 'desktop';
  }

  function source() {
    try {
      var q = new URLSearchParams(location.search);
      var u = q.get('utm_source') || q.get('ref');
      if (u) return u;
      var r = document.referrer;
      if (!r) return 'direct';
      var h = new URL(r).hostname.replace(/^www\./, '');
      if (h === location.hostname.replace(/^www\./, '')) return 'direct';
      return h;
    } catch (e) {
      return 'direct';
    }
  }

  var last = 0;

  function send(kind, meta) {
    var payload = JSON.stringify({
      s: site,
      k: kind,
      sid: sid(),
      p: (location.pathname || '/').slice(0, 80),
      r: source(),
      d: device(),
      l: (navigator.language || '').slice(0, 8),
      m: meta || null,
      t: Date.now()
    });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(ep, payload);
        return true;
      }
      fetch(ep, { method: 'POST', body: payload, keepalive: true, mode: 'no-cors' });
      return true;
    } catch (e) {
      return false;
    }
  }

  function view() {
    var now = Date.now();
    if (now - last < 3000) return;
    last = now;
    send('view');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', view);
  else view();

  // واجهة صغيرة للعبة: nmTrack('start') / nmTrack('complete', {ok:1, secs:42})
  window.nmTrack = function (kind, meta) {
    kind = String(kind || '').toLowerCase();
    if (!/^[a-z][a-z0-9_]{0,23}$/.test(kind)) return false;
    if (kind === 'view' || kind === 'session') return false;
    return send(kind, meta);
  };
  window.nm = window.nmTrack;
})();
