/*!
 * Fastway Store - cookie consent, Google Consent Mode v2 defaults and optional
 * morning + evening reminder notifications.
 * AdSense slots/scripts are loaded by js/ui.js (needs CONFIG.ADSENSE_CLIENT in js/config.js);
 * this file only stores the visitor's choice and tells Google about it.
 * Cart, checkout and payments never depend on this file.
 */
(function () {
  'use strict';
  var CFG = {
    key: 'fastway_consent_v2', legacyKey: 'fastway_consent', cookie: 'fastway_consent_v2', version: 2,
    morning: [5, 12], evening: [16, 24], remindKey: 'fastway_remind_v1'
  };
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', functionality_storage: 'granted', security_storage: 'granted', wait_for_update: 500 });

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var state = null;
  function read() {
    var raw = lsGet(CFG.key);
    if (!raw) { var m = document.cookie.match(new RegExp('(?:^|; )' + CFG.cookie + '=([^;]*)')); raw = m ? decodeURIComponent(m[1]) : null; }
    if (raw) { try { var s = JSON.parse(raw); if (s && s.v === CFG.version) return s; } catch (e) {} }
    var old = lsGet(CFG.legacyKey);                       // migrate the earlier banner's choice
    if (old === 'all') return { v: CFG.version, ads: true, remind: false, legacy: true };
    if (old === 'essential') return { v: CFG.version, ads: false, remind: false, legacy: true };
    return null;
  }
  function write(s) {
    s.v = CFG.version; s.ts = new Date().toISOString();
    var j = JSON.stringify(s); lsSet(CFG.key, j);
    lsSet(CFG.legacyKey, s.ads ? 'all' : 'essential');
    document.cookie = CFG.cookie + '=' + encodeURIComponent(j) + '; Max-Age=31536000; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
  }
  function el(t, a, h) { var n = document.createElement(t); for (var k in (a || {})) n.setAttribute(k, a[k]); if (h) n.innerHTML = h; return n; }

  function applyAds(g) {
    gtag('consent', 'update', { ad_storage: g ? 'granted' : 'denied', ad_user_data: g ? 'granted' : 'denied', ad_personalization: g ? 'granted' : 'denied' });
    (window.adsbygoogle = window.adsbygoogle || []).requestNonPersonalizedAds = g ? 0 : 1;
  }

  /* ---------- reminders ---------- */
  var MSG = {
    morning: [
      ['Good morning from Fastway', 'Browse skincare, cotton garments and footwear. Prices already include GST.', '/shop'],
      ['A simple skincare routine', 'Read our four-step routine for humid summers and dry winters.', '/guides/skincare-routine-indian-climate'],
      ['Not sure about your size?', 'Check the size guide before you order, it takes a minute.', '/size-guide'],
      ['Morning tip from Fastway', 'Learn how to choose a kurta by fit, fabric and care.', '/guides/choosing-kurta-fit-and-fabric'],
      ['Waiting on a parcel?', 'Track your order with your order ID and mobile number.', '/track']
    ],
    evening: [
      ['Good evening from Fastway', 'Take a relaxed look at footwear and garments for the week ahead.', '/shop'],
      ['Evening read', 'How to get the right sneaker fit and clean EVA soles properly.', '/guides/sneaker-fit-and-care'],
      ['Questions about delivery or returns?', 'Our FAQ answers the most common ones.', '/faq'],
      ['Evening reminder', 'Check delivery times and shipping charges before you order.', '/pages/shipping-policy'],
      ['Plan your wardrobe', 'Use the size guide to pick the right fit the first time.', '/size-guide']
    ]
  };
  function supported() { return 'Notification' in window && 'serviceWorker' in navigator; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function slot() { var h = new Date().getHours(); if (h >= CFG.morning[0] && h < CFG.morning[1]) return 'morning'; if (h >= CFG.evening[0] && h < CFG.evening[1]) return 'evening'; return null; }
  function doy() { var n = new Date(); return Math.floor((n - new Date(n.getFullYear(), 0, 0)) / 864e5); }
  function check() {
    var s = state || read();
    if (!s || !s.remind || !supported() || Notification.permission !== 'granted' || navigator.onLine === false) return;
    var sl = slot(); if (!sl) return;
    var rec; try { rec = JSON.parse(lsGet(CFG.remindKey) || '{}'); } catch (e) { rec = {}; }
    if (rec.day !== today()) rec = { day: today() };
    if (rec[sl]) return;
    rec[sl] = true; lsSet(CFG.remindKey, JSON.stringify(rec));
    var pool = MSG[sl], m = pool[doy() % pool.length];
    var o = { body: m[1], icon: '/favicon-96x96.png', badge: '/favicon-96x96.png', tag: 'fastway-' + sl, data: { url: m[2] } };
    navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready; })
      .then(function (r) { return r.showNotification(m[0], o); })
      .catch(function () { try { new Notification(m[0], o); } catch (e) {} });
  }
  var timer;
  function watch() {
    check(); window.addEventListener('online', check);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
    clearInterval(timer); timer = setInterval(check, 300000);
  }

  /* ---------- UI (matches the store's plum and gold palette) ---------- */
  var css = '.lc-banner,.lc-modal{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1B1222}' +
    '.lc-banner{position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;max-width:780px;margin:0 auto;background:#fff;border:1px solid #CFC6D6;border-radius:12px;padding:18px 20px;box-shadow:0 20px 50px -18px rgba(27,18,34,.5)}' +
    '.lc-banner h2{margin:0 0 6px;font-size:1.05rem;color:#2A1634}.lc-banner p{margin:0 0 14px;font-size:.9rem;line-height:1.55;color:#43264F}' +
    '.lc-banner a,.lc-modal a{color:#43264F;text-decoration:underline}' +
    '.lc-row{display:flex;gap:10px;flex-wrap:wrap}' +
    '.lc-btn{appearance:none;border:1px solid #6B4378;background:#fff;color:#2A1634;border-radius:8px;padding:10px 16px;font:600 .9rem Inter,system-ui,sans-serif;cursor:pointer;flex:1 1 140px}' +
    '.lc-btn:hover{background:#F7F5F8}.lc-btn:focus-visible,.lc-switch input:focus-visible{outline:3px solid #6B4378;outline-offset:2px}' +
    '.lc-btn.lc-pri{background:#C7A46A;border-color:#C7A46A;color:#1B1222}.lc-btn.lc-pri:hover{background:#b8935a}' +
    '.lc-overlay{position:fixed;inset:0;background:rgba(27,18,34,.6);z-index:2147483001;display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.lc-modal{background:#fff;border-radius:14px;max-width:620px;width:100%;max-height:90vh;overflow:auto;padding:22px}' +
    '.lc-modal h2{margin:0 0 6px;font-size:1.2rem;color:#2A1634}.lc-modal>p{font-size:.9rem;line-height:1.55;color:#43264F;margin:0 0 14px}' +
    '.lc-cat{border:1px solid #E3DDE8;border-radius:10px;padding:12px 14px;margin:0 0 10px;background:#F7F5F8}' +
    '.lc-cat-top{display:flex;justify-content:space-between;align-items:center;gap:12px}.lc-cat strong{font-size:.95rem;color:#2A1634}' +
    '.lc-cat p{margin:6px 0 0;font-size:.84rem;line-height:1.5;color:#5B5063}' +
    '.lc-switch{position:relative;display:inline-block;width:46px;height:26px;flex:none}' +
    '.lc-switch input{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}' +
    '.lc-switch span{position:absolute;inset:0;background:#B9AEC1;border-radius:26px;transition:.2s;pointer-events:none}' +
    '.lc-switch span:before{content:"";position:absolute;width:20px;height:20px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.2s}' +
    '.lc-switch input:checked+span{background:#6B4378}.lc-switch input:checked+span:before{transform:translateX(20px)}' +
    '.lc-switch input:disabled{cursor:not-allowed}.lc-switch input:disabled+span{opacity:.6}' +
    '.lc-note{font-size:.8rem;color:#8A5200;margin:4px 0 0}' +
    '@media (prefers-reduced-motion:reduce){.lc-switch span,.lc-switch span:before{transition:none}}';
  var banner, overlay, lastFocus;
  function rmBanner() { if (banner) { banner.remove(); banner = null; } }
  function showBanner() {
    if (banner || document.body.hasAttribute('data-noconsent')) return;
    banner = el('div', { 'class': 'lc-banner', role: 'dialog', 'aria-labelledby': 'lc-b-t' },
      '<h2 id="lc-b-t">Your privacy choices</h2><p>We use essential storage to keep your bag, sign-in and orders working. With your permission, Google AdSense may use cookies to show ads, and optional reminders can send up to two helpful notifications a day. Read our <a href="/pages/cookie-policy">Cookie Policy</a> and <a href="/pages/privacy-policy">Privacy Policy</a>.</p>' +
      '<div class="lc-row"><button type="button" class="lc-btn" data-lc="reject">Reject non-essential</button><button type="button" class="lc-btn" data-lc="custom">Customize</button><button type="button" class="lc-btn lc-pri" data-lc="accept">Accept all</button></div>');
    document.body.appendChild(banner);
    banner.addEventListener('click', function (e) { var a = e.target.getAttribute && e.target.getAttribute('data-lc'); if (a === 'accept') save(true, true); else if (a === 'reject') save(false, false); else if (a === 'custom') openModal(); });
  }
  function openModal() {
    if (overlay) return;
    var st = state || { ads: false, remind: false }; lastFocus = document.activeElement;
    var ns = supported();
    overlay = el('div', { 'class': 'lc-overlay' },
      '<div class="lc-modal" role="dialog" aria-modal="true" aria-labelledby="lc-m-t"><h2 id="lc-m-t">Cookie &amp; reminder settings</h2>' +
      '<p>Choose what you are comfortable with. You can change this any time from the footer link “Cookie settings”. See the <a href="/pages/cookie-policy">Cookie Policy</a>.</p>' +
      '<div class="lc-cat"><div class="lc-cat-top"><strong>Strictly necessary</strong><label class="lc-switch"><input type="checkbox" checked disabled aria-label="Strictly necessary, always on"><span></span></label></div><p>Bag, sign-in, checkout, payment security and your consent choice. These cannot be switched off because the store cannot work without them.</p></div>' +
      '<div class="lc-cat"><div class="lc-cat-top"><strong>Advertising (Google AdSense)</strong><label class="lc-switch"><input type="checkbox" id="lc-ads" ' + (st.ads ? 'checked' : '') + ' aria-label="Advertising cookies"><span></span></label></div><p>Lets Google and its partners use cookies to personalise and measure ads on content pages. If off, ads shown are non-personalised. Ads never appear on bag, checkout, account or tracking pages.</p></div>' +
      '<div class="lc-cat"><div class="lc-cat-top"><strong>Morning &amp; evening reminders</strong><label class="lc-switch"><input type="checkbox" id="lc-rem" ' + (st.remind ? 'checked' : '') + (ns ? '' : ' disabled') + ' aria-label="Reminder notifications"><span></span></label></div><p>Up to two browser notifications a day (one morning, one evening) with a shopping or care tip, shown when you open or return to the site while online. Needs your browser’s permission.</p>' + (ns ? '' : '<p class="lc-note">This browser does not support notifications.</p>') + '</div>' +
      '<div class="lc-row"><button type="button" class="lc-btn" data-lc="reject">Reject non-essential</button><button type="button" class="lc-btn" data-lc="save">Save my choices</button><button type="button" class="lc-btn lc-pri" data-lc="accept">Accept all</button></div></div>');
    document.body.appendChild(overlay);
    var modal = overlay.querySelector('.lc-modal');
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) return closeModal();
      var a = e.target.getAttribute && e.target.getAttribute('data-lc');
      if (a === 'accept') save(true, true); else if (a === 'reject') save(false, false);
      else if (a === 'save') save(overlay.querySelector('#lc-ads').checked, overlay.querySelector('#lc-rem').checked);
    });
    overlay.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') return closeModal();
      if (e.key === 'Tab') { var f = modal.querySelectorAll('a,button,input:not([disabled])'); if (!f.length) return; var a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    });
    modal.querySelector('input:not([disabled]),button').focus();
  }
  function closeModal() { if (overlay) { overlay.remove(); overlay = null; } if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} } }
  function toast(m) { var t = el('div', { 'class': 'lc-banner', role: 'status' }, '<p style="margin:0">' + m + '</p>'); document.body.appendChild(t); setTimeout(function () { t.remove(); }, 7000); }
  function save(ads, remind) {
    function fin(ok) {
      state = { ads: !!ads, remind: !!ok }; write(state); applyAds(state.ads); rmBanner(); closeModal();
      try { window.dispatchEvent(new CustomEvent('fastway:consent', { detail: state })); } catch (e) {}
      if (state.remind) watch(); else if (remind) toast('Notifications are blocked in your browser, so reminders are off. Allow them in your browser’s site settings to enable reminders.');
    }
    if (remind && supported()) {
      if (Notification.permission === 'granted') return fin(true);
      if (Notification.permission === 'denied') return fin(false);
      try { var p = Notification.requestPermission(function (r) { fin(r === 'granted'); }); if (p && p.then) p.then(function (r) { fin(r === 'granted'); }, function () { fin(false); }); } catch (e) { fin(false); }
    } else fin(false);
  }
  window.FastwayConsent = { get: function () { return state; }, open: openModal };
  function init() {
    document.head.appendChild(el('style', {}, css));
    document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-consent-reset],[data-cookie-settings]'); if (t) { e.preventDefault(); e.stopImmediatePropagation(); openModal(); } }, true);
    state = read();
    if (state) { if (state.legacy) write(state); applyAds(!!state.ads); if (state.remind) watch(); try { window.dispatchEvent(new CustomEvent('fastway:consent', { detail: state })); } catch (e) {} }
    else showBanner();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
