/* Shared UI helpers: runs on every page (storefront, policies, guides). */
const UI = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const INR = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (p) => Math.max(0, Math.round((1 - p.price / p.mrp) * 100));
  const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

  function toast(msg) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  /* Product image / fallback illustration */
  function art(p, idx = 0) {
    if (p.images && p.images[idx]) return `<img src="${esc(p.images[idx])}" width="800" height="1000" alt="${esc(p.title)}${idx ? ' (view ' + (idx + 1) + ')' : ''}" loading="lazy" decoding="async">`;
    const c = p.category, t = p.title || '';
    let bg = '#EBD9DE', body = '';
    if (c === 'Cosmetics') {
      bg = '#EBD9DE';
      body = `<rect x="165" y="110" width="70" height="40" rx="8" fill="#1B1222"/><rect x="190" y="70" width="20" height="46" rx="6" fill="#43264F"/>
        <rect x="120" y="150" width="160" height="250" rx="26" fill="#43264F"/><rect x="140" y="215" width="120" height="110" rx="10" fill="#F7F0E4"/>
        <circle cx="200" cy="255" r="10" fill="#C7A46A"/><rect x="156" y="282" width="88" height="5" rx="2" fill="#80591F"/><rect x="170" y="296" width="60" height="4" rx="2" fill="#C7A46A"/>`;
    } else if (c === 'Garments') {
      bg = '#E5DBEE';
      const long = /kurta|dress|saree|set/i.test(t);
      const h = long ? 450 : 390;
      body = `<path d="M135 105 L175 88 Q200 115 225 88 L265 105 L330 160 L296 196 L268 176 L268 ${h} L132 ${h} L132 176 L104 196 L70 160 Z" fill="#43264F"/>
        <path d="M175 88 Q200 115 225 88" fill="none" stroke="#C7A46A" stroke-width="5"/>${long ? '<path d="M200 118 V245" stroke="#C7A46A" stroke-width="3"/>' : ''}`;
    } else {
      bg = '#EDE3D3';
      body = `<path d="M62 318 Q62 290 92 282 L168 262 Q198 232 232 244 L262 286 Q332 296 346 336 L346 362 L62 362 Z" fill="#1B1222"/>
        <path d="M168 262 L196 300 M205 252 L228 288" stroke="#C7A46A" stroke-width="5" fill="none"/>
        <path d="M54 358 H354 V382 Q354 394 342 394 H66 Q54 394 54 382 Z" fill="#F7F0E4" stroke="#C7A46A" stroke-width="3"/>`;
    }
    return `<svg viewBox="0 0 400 500" role="img" aria-label="${esc(c)} product illustration" preserveAspectRatio="xMidYMid slice"><rect width="400" height="500" fill="${bg}"/><circle cx="200" cy="230" r="170" fill="#fff" opacity=".35"/>${body}</svg>`;
  }

  function card(p) {
    const out = p.stock < 1, off = pct(p);
    return `<a class="pcard" href="/product?id=${encodeURIComponent(p.id)}">
      <div class="img">${art(p)}${out ? '<span class="tag out">Sold out</span>' : (off >= 5 ? `<span class="tag">${off}% off</span>` : '')}</div>
      <div><span class="cat">${esc(p.category)}</span><h3>${esc(p.title)}</h3></div>
      <div class="price"><b>${INR(p.price)}</b>${p.mrp > p.price ? `<s>${INR(p.mrp)}</s>` : ''}</div>
    </a>`;
  }

  function cartCount() {
    try { return JSON.parse(localStorage.getItem('fastway_cart_v2') || '[]').reduce((a, b) => a + b.qty, 0); } catch (_) { return 0; }
  }
  function refreshBag() { $$('#cartCount').forEach((el) => { el.textContent = cartCount(); }); }

  function fillConfig() {
    $$('[data-cfg]').forEach((el) => {
      const v = (window.CONFIG || {})[el.dataset.cfg];
      if (v) el.textContent = v;
      else { const row = el.closest('[data-cfg-row]'); if (row) row.hidden = true; }
    });
    $$('a[data-cfg-mail]').forEach((a) => { const v = CONFIG[a.dataset.cfgMail]; if (v) { a.href = 'mailto:' + v; a.textContent = v; } });
    $$('a[data-cfg-tel]').forEach((a) => { const v = CONFIG[a.dataset.cfgTel]; if (v) { a.href = 'tel:' + v.replace(/[^+\d]/g, ''); a.textContent = v; } });
  }

  function applySettings(s) {
    const a = $('.announce p'); if (a && s.announcement) a.textContent = s.announcement; else if (a && !s.announcement) a.parentElement.hidden = true;
  }

  function jsonLd(obj) {
    let el = $('#ld-dyn');
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'ld-dyn'; document.head.appendChild(el); }
    el.textContent = JSON.stringify(obj);
  }
  function setMeta(title, desc) {
    if (title) document.title = title;
    if (desc) { const m = $('meta[name="description"]'); if (m) m.content = desc; }
  }

  /* ----- Consent + AdSense ----- */
  /* Consent is handled by js/consent.js (banner, Google Consent Mode, reminders). */
  const getConsent = () => {
    const st = window.FastwayConsent && window.FastwayConsent.get();
    if (st) return st.ads ? 'all' : 'essential';
    try { return window.FastwayConsent ? null : localStorage.getItem('fastway_consent'); } catch (_) { return null; }
  };
  let adsLoaded = false;
  function loadAds() {
    const slots = $$('.ad[data-ad]');
    if (adsLoaded || !CONFIG.ADSENSE_CLIENT || !slots.length || !getConsent()) return;
    adsLoaded = true;
    window.adsbygoogle = window.adsbygoogle || [];
    if (getConsent() === 'essential') window.adsbygoogle.requestNonPersonalizedAds = 1;
    const s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(CONFIG.ADSENSE_CLIENT);
    document.head.appendChild(s);
    slots.forEach((el) => {
      if (!CONFIG.ADSENSE_SLOT) return;
      el.hidden = false;
      el.insertAdjacentHTML('beforeend', `<ins class="adsbygoogle" style="display:block" data-ad-client="${esc(CONFIG.ADSENSE_CLIENT)}" data-ad-slot="${esc(CONFIG.ADSENSE_SLOT)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
    });
  }

  function boot() {
    UI.root = document.body.dataset.root || '';
    fillConfig(); refreshBag();
    if (CONFIG.ADSENSE_CLIENT && !document.querySelector('meta[name="google-adsense-account"]')) { const m = document.createElement('meta'); m.name = 'google-adsense-account'; m.content = CONFIG.ADSENSE_CLIENT; document.head.appendChild(m); }
    window.addEventListener('cart:change', refreshBag);
    window.addEventListener('storage', refreshBag);
    const mb = $('.menu-btn'), nav = $('#primaryNav');
    if (mb && nav) mb.addEventListener('click', () => { const o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', o); });
    const cur = document.body.dataset.nav;
    if (cur) $$('#primaryNav a[data-nav="' + cur + '"]').forEach((a) => a.setAttribute('aria-current', 'page'));
    window.addEventListener('fastway:consent', loadAds);
    loadAds();
  }
  document.addEventListener('DOMContentLoaded', boot);

  return { $, $$, INR, esc, pct, toast, art, card, STATES, refreshBag, applySettings, jsonLd, setMeta, root: '' };
})();
