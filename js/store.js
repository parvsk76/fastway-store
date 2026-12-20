/* Fastway data layer.
   Mode 'local'    : sab kuch browser localStorage me (Demo). Customer ke orders admin ko nahi dikhenge jab tak alag browser ho.
   Mode 'firebase' : Firestore + Firebase Auth (CONFIG.FIREBASE set hone par). Real store ke liye yahi use karein. */
const Store = (() => {
  const MODE = (window.CONFIG && CONFIG.FIREBASE && CONFIG.FIREBASE.projectId) ? 'firebase' : 'local';
  const BASE_SETTINGS = (typeof DEFAULT_SETTINGS === 'object' && DEFAULT_SETTINGS) ? DEFAULT_SETTINGS : {
    freeShipAbove: 999,
    shippingFee: 79,
    codEnabled: true,
    codFee: 49,
    codMax: 5000,
    returnDays: 7,
    announcement: ''
  };
  const LKEY = 'fastway_v2', CKEY = 'fastway_cart_v2', AKEY = 'fastway_admin_hash', SKEY = 'fastway_admin_session';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const r2 = (n) => Math.round(n * 100) / 100;
  const hasSeed = Array.isArray(window.SEED_PRODUCTS) && window.SEED_PRODUCTS.length > 0;
  const isLiveDoc = (p) => !!p && p.active !== false && p.deleted !== true;
  const cache = {
    products: MODE === 'firebase' ? [] : (hasSeed ? clone(window.SEED_PRODUCTS) : []),
    settings: clone(BASE_SETTINGS)
  };
  let ldb = null, fb = null, ready = null, authReady = null;
  let syncInFlight = null;
  const loadedScripts = new Set();

  /* ---------- helpers ---------- */
  async function sha256(s) {
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
    } catch (_) { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return 'x' + h; }
  }
  const withTimeout = (p, ms, label) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(label + ' timed out after ' + ms + 'ms')), ms);
    Promise.resolve(p).then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
  const loadScript = (src) => {
    if (loadedScripts.has(src)) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      const to = setTimeout(() => rej(new Error('Timed out loading ' + src)), 15000);
      s.onload = () => { clearTimeout(to); loadedScripts.add(src); res(); };
      s.onerror = () => { clearTimeout(to); rej(new Error('Failed to load ' + src)); };
      document.head.appendChild(s);
    });
  };
  function localLoad() {
    try {
      const raw = JSON.parse(localStorage.getItem(LKEY) || 'null');
      if (raw && Array.isArray(raw.products)) { raw.orders ||= []; raw.messages ||= []; raw.settings ||= {}; return raw; }
    } catch (_) {}
    return { products: hasSeed ? clone(window.SEED_PRODUCTS) : [], orders: [], messages: [], settings: {} };
  }
  function localSave() {
    try { localStorage.setItem(LKEY, JSON.stringify(ldb)); }
    catch (e) { throw new Error('Browser storage full. Remove some product photos or export a backup.'); }
  }
  const clean = (o) => JSON.parse(JSON.stringify(o));
  const newOrderId = () => {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return 'LM' + String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate()) + '-' + (1000 + Math.floor(Math.random() * 9000));
  };
  const authErrorText = (e) => {
    const code = (e && e.code) || '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return 'Incorrect email or password.';
    if (code === 'auth/email-already-in-use') return 'An account with this email already exists. Try signing in.';
    if (code === 'auth/weak-password') return 'Password should be at least 6 characters.';
    if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
    if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a minute and try again.';
    if (code === 'auth/operation-not-allowed') return 'Email/password sign-in is not enabled in Firebase.';
    return (e && e.message) || 'Authentication failed. Please try again.';
  };

  function attachAuthListener() {
    if (!fb || !fb.auth || fb._listenerAttached) return;
    fb._listenerAttached = true;
    fb.auth.onAuthStateChanged((u) => {
      fb.user = u;
      window.dispatchEvent(new Event('auth:change'));
    });
  }

  /* ---------- Firebase loading ----------
     Public pages (home, shop, product, guides) read products and settings over plain HTTPS,
     so they never open the long-lived Firestore "Listen" channel and never download the
     Firestore SDK. The SDK loads only when a page reads or writes private data. */
  const FB_BASE = 'https://www.gstatic.com/firebasejs/10.12.2/';
  let appReady = null;
  let dbReady = null;

  function loadApp() {
    if (!appReady) {
      appReady = loadScript(FB_BASE + 'firebase-app-compat.js')
        .then(() => {
          if (!window.firebase.apps.length) window.firebase.initializeApp(CONFIG.FIREBASE);
        })
        .catch((e) => {
          appReady = null;
          throw e;
        });
    }
    return appReady;
  }

  function ensureDb() {
    if (MODE === 'local') return init();
    if (fb && fb.db) return Promise.resolve();
    if (!dbReady) {
      dbReady = (async () => {
        await loadApp();
        await loadScript(FB_BASE + 'firebase-firestore-compat.js');
        const db = firebase.firestore();
        try {
          db.settings({ experimentalAutoDetectLongPolling: true, merge: true });
        } catch (_) {}
        if (!fb) fb = { db, auth: null, user: null, _listenerAttached: false };
        else fb.db = db;
      })().catch((e) => {
        dbReady = null;
        throw e;
      });
    }
    return dbReady;
  }

  /* ---------- plain HTTPS reads (public pages) ---------- */
  const fsBase = () =>
    'https://firestore.googleapis.com/v1/projects/' +
    encodeURIComponent(CONFIG.FIREBASE.projectId) +
    '/databases/(default)/documents';

  const decodeValue = (v) => {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('booleanValue' in v) return !!v.booleanValue;
    if ('timestampValue' in v) return v.timestampValue;
    if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(decodeValue);
    if ('mapValue' in v) return decodeFields((v.mapValue && v.mapValue.fields) || {});
    return null;
  };
  const decodeFields = (f) => {
    const o = {};
    for (const k of Object.keys(f || {})) o[k] = decodeValue(f[k]);
    return o;
  };

  async function fetchActiveProducts() {
    const body = {
      structuredQuery: {
        from: [{ collectionId: 'products' }],
        where: { fieldFilter: { field: { fieldPath: 'active' }, op: 'EQUAL', value: { booleanValue: true } } }
      }
    };
    const r = await fetch(fsBase() + ':runQuery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!r.ok) throw new Error('Products request failed: ' + r.status);
    const rows = await r.json();
    return rows
      .filter((row) => row && row.document)
      .map((row) => ({ id: row.document.name.split('/').pop(), ...decodeFields(row.document.fields) }))
      .filter(isLiveDoc);
  }

  async function fetchSettings() {
    // Collection query: returns 200 even when settings/main does not exist yet (no 404 in console)
    const r = await fetch(fsBase() + ':runQuery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'settings' }] } })
    });
    if (!r.ok) throw new Error('Settings request failed: ' + r.status);
    const rows = await r.json();
    const row = rows.find((x) => x && x.document && /\/settings\/main$/.test(x.document.name));
    return row ? decodeFields(row.document.fields) : null;
  }

  async function syncRemote() {
    if (MODE !== 'firebase') return;
    if (syncInFlight) return syncInFlight;
    syncInFlight = (async () => {
      try {
        const [items, settings] = await withTimeout(
          Promise.all([fetchActiveProducts(), fetchSettings()]),
          8000,
          'Catalogue sync'
        );
        if (items.length > 0) cache.products = items;
        else if (!hasSeed) cache.products = [];
        if (settings) cache.settings = { ...clone(BASE_SETTINGS), ...settings };
        window.dispatchEvent(new Event('store:updated'));
      } catch (e) {
        console.warn('Catalogue sync skipped:', e && e.message);
      } finally {
        syncInFlight = null;
      }
    })();
    return syncInFlight;
  }

  /* ---------- lazy auth loader (avoids the auth SDK on home/shop) ---------- */
  async function ensureAuth() {
    if (MODE === 'local') return;
    await init();
    if (authReady) return authReady;
    authReady = (async () => {
      await loadApp();
      await loadScript(FB_BASE + 'firebase-auth-compat.js');
      if (!fb) fb = { db: null, auth: null, user: null, _listenerAttached: false };
      fb.auth = firebase.auth();
      fb.user = await withTimeout(
        new Promise((res) => {
          const off = fb.auth.onAuthStateChanged((u) => { off(); res(u); });
        }),
        8000,
        'Auth'
      ).catch(() => fb.auth.currentUser || null);
      attachAuthListener();
    })();
    return authReady;
  }

  /* ---------- init ---------- */
  function init() {
    if (ready) return ready;
    ready = (async () => {
      if (MODE === 'local') {
        ldb = localLoad();
        cache.products = ldb.products;
        cache.settings = { ...clone(BASE_SETTINGS), ...ldb.settings };
        return;
      }
      const page = (document.body && document.body.dataset && document.body.dataset.page) || '';
      const isHome = page === 'home' || location.pathname === '/' || location.pathname === '/index.html';
      const needsAuthNow =
        ['account', 'cart', 'checkout', 'admin'].includes(page) || /account|cart|checkout|admin/i.test(location.pathname);

      if (needsAuthNow) {
        await ensureDb();
        await loadScript(FB_BASE + 'firebase-auth-compat.js');
        fb.auth = firebase.auth();
        authReady = (async () => {
          fb.user = await new Promise((res) => {
            const off = fb.auth.onAuthStateChanged((u) => { off(); res(u); });
          });
          attachAuthListener();
        })();
        await withTimeout(authReady, 8000, 'Auth').catch((e) => console.warn(e));
      }

      if (isHome && hasSeed) {
        if (document.readyState === 'complete') syncRemote();
        else window.addEventListener('load', () => syncRemote(), { once: true });
      } else {
        await syncRemote();
      }
    })();
    return ready;
  }

  /* ---------- catalogue ---------- */
  const products = () => cache.products.filter((p) => p.active !== false);
  const product = (id) => products().find((p) => p.id === id);
  const settings = () => cache.settings;
  const categories = () => ['Cosmetics', 'Garments', 'Footwear'];

  /* ---------- cart (always local) ---------- */
  const readCart = () => { try { return JSON.parse(localStorage.getItem(CKEY) || '[]'); } catch (_) { return []; } };
  const writeCart = (c) => { try { localStorage.setItem(CKEY, JSON.stringify(c)); } catch (_) {} window.dispatchEvent(new Event('cart:change')); };
  const lineKey = (id, size, color) => [id, size || '', color || ''].join('|');
  const cart = {
    add(id, qty = 1, size = '', color = '') {
      const p = product(id); if (!p) return { ok: false, msg: 'This product is no longer available.' };
      const c = readCart(), k = lineKey(id, size, color), l = c.find((x) => x.key === k);
      const want = (l ? l.qty : 0) + qty;
      if (want > p.stock) return { ok: false, msg: p.stock > 0 ? 'Only ' + p.stock + ' left in stock.' : 'Out of stock.' };
      if (l) l.qty = want; else c.push({ key: k, id, size, color, qty });
      writeCart(c); return { ok: true };
    },
    setQty(key, qty) {
      const c = readCart(), l = c.find((x) => x.key === key); if (!l) return;
      const p = product(l.id);
      if (qty <= 0) c.splice(c.indexOf(l), 1); else l.qty = Math.min(qty, p ? p.stock : qty);
      writeCart(c);
    },
    remove(key) { writeCart(readCart().filter((x) => x.key !== key)); },
    clear() { writeCart([]); },
    count: () => readCart().reduce((a, b) => a + b.qty, 0),
    lines() {
      return readCart().map((l) => ({ ...l, product: product(l.id) })).filter((l) => l.product);
    }
  };
  function totals(payMode) {
    const s = settings(), lines = cart.lines();
    const subtotal = r2(lines.reduce((a, l) => a + l.product.price * l.qty, 0));
    let shipping = 0;
    if (lines.length) {
      const defaultFee = subtotal >= Number(s.freeShipAbove) ? 0 : Number(s.shippingFee || 0);
      const customLines = lines.filter((l) => Number(l.product.customShipping) > 0);
      const standardLines = lines.filter((l) => !(Number(l.product.customShipping) > 0));
      const customShip = customLines.reduce((a, l) => a + Number(l.product.customShipping) * l.qty, 0);
      const standardShip = standardLines.length ? defaultFee : 0;
      shipping = r2(customShip + standardShip);
    }
    const codFee = payMode === 'COD' && lines.length ? Number(s.codFee || 0) : 0;
    return {
      subtotal, shipping, codFee, total: r2(subtotal + shipping + codFee),
      count: lines.reduce((a, l) => a + l.qty, 0),
      freeLeft: Math.max(0, r2(Number(s.freeShipAbove) - subtotal))
    };
  }

  /* ---------- customer sign-in (Email, Sign-up, Reset & Google) ---------- */
  const DKEY = 'fastway_demo_user';
  const Auth = {
    user() {
      if (MODE === 'firebase') {
        const u = (fb && fb.user) || (fb && fb.auth && fb.auth.currentUser) || null;
        return u ? { uid: u.uid, name: u.displayName || '', email: u.email || '', photo: u.photoURL || '' } : null;
      }
      try { return JSON.parse(localStorage.getItem(DKEY) || 'null'); } catch (_) { return null; }
    },
    async signInWithEmail(email, password) {
      await ensureAuth();
      const em = String(email || '').trim();
      if (MODE === 'firebase') {
        try {
          const cred = await fb.auth.signInWithEmailAndPassword(em, password);
          fb.user = cred.user;
          window.dispatchEvent(new Event('auth:change'));
          return;
        } catch (e) { throw new Error(authErrorText(e)); }
      }
      localStorage.setItem(DKEY, JSON.stringify({ uid: 'demo-' + em.toLowerCase(), name: em.split('@')[0], email: em, photo: '' }));
      window.dispatchEvent(new Event('auth:change'));
    },
    async signUpWithEmail(email, password, name) {
      await ensureAuth();
      const em = String(email || '').trim();
      const nm = String(name || '').trim() || em.split('@')[0];
      if (MODE === 'firebase') {
        try {
          const cred = await fb.auth.createUserWithEmailAndPassword(em, password);
          if (cred.user && typeof cred.user.updateProfile === 'function') {
            await cred.user.updateProfile({ displayName: nm });
          }
          fb.user = fb.auth.currentUser || cred.user;
          window.dispatchEvent(new Event('auth:change'));
          return;
        } catch (e) { throw new Error(authErrorText(e)); }
      }
      localStorage.setItem(DKEY, JSON.stringify({ uid: 'demo-' + em.toLowerCase(), name: nm, email: em, photo: '' }));
      window.dispatchEvent(new Event('auth:change'));
    },
    async resetPassword(email) {
      await ensureAuth();
      const em = String(email || '').trim();
      if (MODE === 'firebase') {
        try { await fb.auth.sendPasswordResetEmail(em); return; }
        catch (e) { throw new Error(authErrorText(e)); }
      }
    },
    async signIn() {
      await ensureAuth();
      if (MODE === 'firebase') {
        const provider = new firebase.auth.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
        try {
          const cred = await fb.auth.signInWithPopup(provider);
          if (cred && cred.user) {
            fb.user = cred.user;
            window.dispatchEvent(new Event('auth:change'));
          }
        } catch (e) {
          if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') return fb.auth.signInWithRedirect(provider);
          if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') throw new Error('Sign-in was cancelled.');
          console.error(e); throw new Error('Google sign-in failed. Please try again.');
        }
        return;
      }
      const email = prompt('DEMO SIGN-IN (real Google sign-in works after Firebase setup).\nEnter an email address:');
      if (!email || !/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error('Sign-in was cancelled.');
      const name = prompt('Your name:') || email.split('@')[0];
      localStorage.setItem(DKEY, JSON.stringify({ uid: 'demo-' + email.trim().toLowerCase(), name: name.trim(), email: email.trim(), photo: '' }));
      window.dispatchEvent(new Event('auth:change'));
    },
    async signOut() {
      await ensureAuth();
      if (MODE === 'firebase' && fb.auth) {
        await fb.auth.signOut();
        fb.user = null;
        window.dispatchEvent(new Event('auth:change'));
      } else {
        localStorage.removeItem(DKEY);
        window.dispatchEvent(new Event('auth:change'));
      }
    }
  };
  async function listMyOrders() {
    await ensureAuth(); const u = Auth.user(); if (!u) return [];
    if (MODE === 'local') return ldb.orders.filter((o) => o.uid === u.uid);
    await ensureDb();
    const s = await fb.db.collection('orders').where('uid', '==', u.uid).get();
    return s.docs.map((d) => d.data()).sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  /* ---------- orders (customer side) ---------- */
  async function placeOrder(address, paymentMode, paymentRef) {
    await ensureDb();
    await ensureAuth();
    const s = settings(), lines = cart.lines(), user = Auth.user();
    if (!user) throw new Error('Please sign in to place your order.');
    if (!lines.length) throw new Error('Your bag is empty.');
    for (const l of lines) if (l.qty > l.product.stock) throw new Error(l.product.title + ' has only ' + l.product.stock + ' left.');
    const t = totals(paymentMode === 'COD' ? 'COD' : 'ONLINE');
    const inter = address.state.trim().toLowerCase() !== String(CONFIG.SELLER_STATE).trim().toLowerCase();
    const items = lines.map((l) => {
      const p = l.product, lineTotal = r2(p.price * l.qty), rate = Number(p.gst);
      const taxable = r2(lineTotal / (1 + rate / 100)), gst = r2(lineTotal - taxable);
      return {
        id: p.id, sku: p.sku, hsn: p.hsn, title: p.title, size: l.size, color: l.color, qty: l.qty,
        unitPrice: p.price, customShipping: Number(p.customShipping) || 0, gstRate: rate, taxable, gst,
        cgst: inter ? 0 : r2(gst / 2), sgst: inter ? 0 : r2(gst / 2), igst: inter ? gst : 0
      };
    });
    const sRate = Math.max(...items.map((i) => i.gstRate));
    const chg = r2(t.shipping + t.codFee), chgTaxable = r2(chg / (1 + sRate / 100)), chgGst = r2(chg - chgTaxable);
    const now = new Date().toISOString();
    const order = {
      id: '', uid: user.uid, email: user.email, date: now, status: 'Order Placed',
      timeline: ['Order Placed (' + new Date().toLocaleDateString('en-IN') + ')'],
      address, paymentMode, paymentRef, items,
      subtotal: t.subtotal, shipping: t.shipping, codFee: t.codFee, total: t.total,
      shipRate: sRate, shipTaxable: chgTaxable, shipGst: chgGst,
      shipCgst: inter ? 0 : r2(chgGst / 2), shipSgst: inter ? 0 : r2(chgGst / 2), shipIgst: inter ? chgGst : 0,
      interstate: inter, courier: 'Blue Dart', awb: '', isReturn: false, returnDate: '',
      stockDeducted: true, restocked: false
    };
    const mobileHash = await sha256(String(address.mobile).trim());
    const trackDoc = (o) => ({
      id: o.id, mobileHash, status: o.status, timeline: o.timeline, courier: o.courier, awb: o.awb,
      items: o.items.map((i) => ({ title: i.title, size: i.size, color: i.color, qty: i.qty })),
      total: o.total, city: address.city, state: address.state, date: o.date
    });

    if (MODE === 'local') {
      order.id = newOrderId();
      order.mobileHash = mobileHash;
      lines.forEach((l) => { const p = cache.products.find((x) => x.id === l.id); if (p) p.stock = Math.max(0, p.stock - l.qty); });
      ldb.orders.unshift(order); localSave();
    } else {
      let lastErr;
      for (let i = 0; i < 3; i++) {
        order.id = newOrderId();
        try {
          const b = fb.db.batch();
          b.set(fb.db.collection('orders').doc(order.id), clean(order));
          b.set(fb.db.collection('tracking').doc(order.id), clean(trackDoc(order)));
          lines.forEach((l) => b.update(fb.db.collection('products').doc(l.id), { stock: firebase.firestore.FieldValue.increment(-l.qty) }));
          await b.commit(); lastErr = null; break;
        } catch (e) { lastErr = e; if (!/exists|already/i.test(String(e.message))) break; }
      }
      if (lastErr) { console.error(lastErr); throw new Error('Could not save your order. Please try again or contact support.'); }
      lines.forEach((l) => { const p = cache.products.find((x) => x.id === l.id); if (p) p.stock = Math.max(0, p.stock - l.qty); });
    }
    cart.clear();
    return order;
  }

  // Live Blue Dart auto-refresh when customer opens /track
  async function liveBlueDartPull(doc) {
    if (!doc || !doc.awb || !CONFIG.WORKER_URL) return doc;
    if (['Delivered', 'Returned', 'Cancelled'].includes(doc.status)) return doc;
    try {
      const r = await fetch(CONFIG.WORKER_URL.replace(/\/$/, '') + '/bluedart-track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ awbs: [doc.awb] })
      });
      const d = await r.json();
      const tr = d && d.results && d.results[doc.awb];
      if (!tr || !tr.status) return doc;
      const nextTimeline = [...(doc.timeline || [])];
      if (tr.status !== doc.status) {
        nextTimeline.push(tr.status + ' (' + new Date().toLocaleDateString('en-IN') + ')');
      }
      if (tr.scanNote && !nextTimeline.includes(tr.scanNote)) {
        nextTimeline.push(tr.scanNote);
      }
      const updated = { ...doc, status: tr.status, timeline: nextTimeline, courier: doc.courier || 'Blue Dart' };
      if (MODE === 'firebase' && fb && fb.db && (tr.status !== doc.status || nextTimeline.length !== (doc.timeline || []).length)) {
        fb.db.collection('tracking').doc(doc.id).update(clean({ status: updated.status, timeline: updated.timeline })).catch(() => {});
      }
      return updated;
    } catch (_) {
      return doc;
    }
  }

  async function track(orderId, mobile) {
    await ensureDb();
    const id = orderId.trim().toUpperCase(), mh = await sha256(String(mobile).trim());
    if (MODE === 'local') {
      const o = ldb.orders.find((x) => x.id.toUpperCase() === id && x.mobileHash === mh);
      if (!o) return null;
      return liveBlueDartPull({ id: o.id, status: o.status, timeline: o.timeline, courier: o.courier, awb: o.awb, items: o.items, total: o.total, city: o.address.city, state: o.address.state, date: o.date });
    }
    try {
      const d = await fb.db.collection('tracking').doc(id).get();
      if (!d.exists || d.data().mobileHash !== mh) return null;
      return liveBlueDartPull(d.data());
    } catch (_) { return null; }
  }

  async function sendMessage(m) {
    await ensureDb();
    const doc = { name: m.name, email: m.email, phone: m.phone || '', orderId: m.orderId || '', message: m.message, date: new Date().toISOString(), read: false };
    if (MODE === 'local') { doc.id = 'MSG' + Date.now(); ldb.messages.unshift(doc); localSave(); }
    else await fb.db.collection('messages').add(doc);
  }

  /* ---------- admin ---------- */
  const Admin = {
    mode: MODE,
    async hasLocalPassword() { return !!localStorage.getItem(AKEY); },
    async setLocalPassword(pw) { localStorage.setItem(AKEY, await sha256(pw)); sessionStorage.setItem(SKEY, '1'); },
    async login(a, b) {
      await ensureAuth();
      if (MODE === 'firebase') {
        if (a === 'google') await Auth.signIn(); else await fb.auth.signInWithEmailAndPassword(a, b);
        if (!(await Admin.isAuthed())) { await fb.auth.signOut(); throw new Error('This account is not the store admin.'); }
        return true;
      }
      if ((await sha256(a)) === localStorage.getItem(AKEY)) { sessionStorage.setItem(SKEY, '1'); return true; }
      throw new Error('Wrong password');
    },
    async logout() { sessionStorage.removeItem(SKEY); if (fb && fb.auth) await fb.auth.signOut(); },
    async isAuthed() {
      await ensureAuth();
      if (MODE === 'firebase') {
        const u = fb && fb.user;
        const allowed = []
          .concat(CONFIG.ADMIN_EMAILS || [])
          .concat(CONFIG.ADMIN_EMAIL || [])
          .map((e) => String(e || '').trim().toLowerCase())
          .filter(Boolean);
        return !!u && !!u.email && allowed.includes(String(u.email).trim().toLowerCase());
      }
      return sessionStorage.getItem(SKEY) === '1';
    },
    async allProducts() {
      await ensureDb();
      if (MODE === 'local') return ldb.products;
      const s = await fb.db.collection('products').get(); cache.products = s.docs.map((d) => ({ id: d.id, ...d.data() })); return cache.products;
    },
    async saveProduct(p) {
      await ensureDb();
      p.id = p.id || 'LM-' + Date.now().toString(36).toUpperCase();
      p.images = (p.images || []).slice(0, 4); p.createdAt ||= new Date().toISOString();
      if (MODE === 'local') {
        const i = ldb.products.findIndex((x) => x.id === p.id);
        if (i > -1) ldb.products[i] = p; else ldb.products.unshift(p);
        cache.products = ldb.products; localSave();
      } else {
        await fb.db.collection('products').doc(p.id).set(clean(p));
        const i = cache.products.findIndex((x) => x.id === p.id); if (i > -1) cache.products[i] = p; else cache.products.unshift(p);
      }
      return p;
    },
    async deleteProduct(id) {
      await ensureDb();
      if (MODE === 'local') { ldb.products = ldb.products.filter((p) => p.id !== id); cache.products = ldb.products; localSave(); }
      else { await fb.db.collection('products').doc(id).delete(); cache.products = cache.products.filter((p) => p.id !== id); }
    },
    async saveSettings(s) {
      await ensureDb(); cache.settings = { ...cache.settings, ...s };
      if (MODE === 'local') { ldb.settings = cache.settings; localSave(); }
      else await fb.db.collection('settings').doc('main').set(clean(cache.settings));
    },
    async listOrders() {
      await ensureDb();
      if (MODE === 'local') return ldb.orders;
      const s = await fb.db.collection('orders').orderBy('date', 'desc').limit(1000).get(); return s.docs.map((d) => d.data());
    },
    async updateOrder(order, patch, extraNote) {
      await ensureDb();
      const o = clone(order);
      o.timeline = [...(o.timeline || [])];
      if (patch.status && patch.status !== o.status) {
        o.timeline.push(patch.status + ' (' + new Date().toLocaleDateString('en-IN') + ')');
        if (patch.status === 'Returned' && !o.isReturn) { o.isReturn = true; o.returnDate = new Date().toISOString(); }
      }
      if (extraNote && !o.timeline.includes(extraNote)) {
        o.timeline.push(extraNote);
      }
      Object.assign(o, patch);
      const restock = (o.status === 'Cancelled' || o.status === 'Returned') && o.stockDeducted && !o.restocked;
      if (restock) o.restocked = true;
      if (MODE === 'local') {
        const i = ldb.orders.findIndex((x) => x.id === o.id); ldb.orders[i] = o;
        if (restock) o.items.forEach((it) => { const p = ldb.products.find((x) => x.id === it.id); if (p) p.stock += it.qty; });
        localSave();
      } else {
        const b = fb.db.batch();
        b.set(fb.db.collection('orders').doc(o.id), clean(o));
        b.update(fb.db.collection('tracking').doc(o.id), clean({ status: o.status, timeline: o.timeline, courier: o.courier, awb: o.awb }));
        if (restock) o.items.forEach((it) => b.update(fb.db.collection('products').doc(it.id), { stock: firebase.firestore.FieldValue.increment(it.qty) }));
        await b.commit();
      }
      return o;
    },
    async listMessages() {
      await ensureDb();
      if (MODE === 'local') return ldb.messages;
      const s = await fb.db.collection('messages').orderBy('date', 'desc').limit(300).get();
      return s.docs.map((d) => ({ ...d.data(), id: d.id }));
    },
    async setMessageRead(id, read) {
      if (MODE === 'local') { const m = ldb.messages.find((x) => x.id === id); if (m) { m.read = read; localSave(); } }
      else await fb.db.collection('messages').doc(id).update({ read });
    },
    async deleteMessage(id) {
      if (MODE === 'local') { ldb.messages = ldb.messages.filter((x) => x.id !== id); localSave(); }
      else await fb.db.collection('messages').doc(id).delete();
    },
    exportData: () => JSON.stringify(ldb || localLoad(), null, 1),
    importData(txt) {
      const o = JSON.parse(txt); if (!o || !Array.isArray(o.products)) throw new Error('Invalid backup file');
      ldb = { products: o.products, orders: o.orders || [], messages: o.messages || [], settings: o.settings || {} }; localSave(); location.reload();
    },
    resetLocal() { localStorage.removeItem(LKEY); location.reload(); }
  };

  return { mode: MODE, init, products, product, settings, categories, cart, totals, placeOrder, track, sendMessage, listMyOrders, Auth, Admin, sha256 };
})();
