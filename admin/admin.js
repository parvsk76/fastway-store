(function () {
  const { $, $$, INR, esc, toast, art } = UI;
  const A = Store.Admin;
  const STATUSES = ['Order Placed', 'Packed', 'Shipped', 'Delivered', 'Return Requested', 'Returned', 'Cancelled'];
  const cfg = () => window.CONFIG || {};

  const r2 = (n) => {
    const num = Number(n);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
  };

  const validDate = (iso) => {
    const d = iso ? new Date(iso) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  };

  const dkey = (iso) => validDate(iso).toLocaleDateString('en-CA');
  const fdate = (iso) => validDate(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const invDate = (iso) => validDate(iso).toLocaleDateString('en-GB').replace(/\//g, '.');

  const state = {
    view: 'dashboard',
    products: [],
    orders: [],
    messages: [],
    sel: new Set(),
    ofilter: { status: 'ALL', q: '' },
    pfilter: { cat: 'ALL', q: '' }
  };

  let draftImages = ['', '', '', ''];
  const TITLES = {
    dashboard: 'Dashboard',
    products: 'Products',
    orders: 'Orders',
    messages: 'Messages',
    gst: 'GST reports',
    settings: 'Settings'
  };

  const upsertOrderInState = (nextOrder) => {
    if (!nextOrder || !nextOrder.id) return;
    const idx = state.orders.findIndex((x) => x.id === nextOrder.id);
    if (idx >= 0) state.orders[idx] = nextOrder;
    else state.orders.unshift(nextOrder);
  };

  /* ---------------- auth ---------------- */
  async function gate() {
    const modeTag = $('#modeTag');
    const demoBanner = $('#demoBanner');
    const loginGate = $('#loginGate');
    const appEl = $('#app');

    if (modeTag) {
      modeTag.textContent = A.mode === 'firebase' ? 'Live database' : 'Demo mode';
      modeTag.classList.toggle('live', A.mode === 'firebase');
    }
    if (demoBanner) demoBanner.hidden = A.mode === 'firebase';

    const authed = await A.isAuthed();
    if (loginGate) loginGate.hidden = authed;
    if (appEl) appEl.hidden = !authed;

    if (authed) {
      await loadAll();
      show(state.view);
      const ed = new URLSearchParams(location.search).get('edit');
      const targetProd = ed ? state.products.find((p) => p.id === ed) : null;
      if (targetProd) {
        show('products');
        productForm(targetProd);
      }
      return;
    }

    const first = A.mode === 'local' && !(await A.hasLocalPassword());
    if ($('#emailRow')) $('#emailRow').hidden = A.mode !== 'firebase';
    if ($('#confirmRow')) $('#confirmRow').hidden = !first;
    if ($('#googleAdmin')) $('#googleAdmin').hidden = A.mode !== 'firebase';
    if ($('#gateTitle')) $('#gateTitle').textContent = first ? 'Create admin password' : 'Seller admin';
    if ($('#gateHint')) {
      $('#gateHint').textContent = first
        ? 'First time here. Choose a password of at least 8 characters. It is stored only in this browser.'
        : A.mode === 'firebase'
          ? 'Sign in with the admin email you created in Firebase, or use Google if the admin email is a Google account.'
          : 'Enter your admin password.';
    }
    if ($('#loginBtn')) $('#loginBtn').textContent = first ? 'Create password and continue' : 'Sign in';
    if ($('#loginForm')) $('#loginForm').dataset.first = first ? '1' : '';
  }

  const loginForm = $('#loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const err = $('#loginErr');
      if (err) err.textContent = '';
      try {
        if (e.target.dataset.first) {
          if (String(f.pass || '').length < 8) {
            if (err) err.textContent = 'Use at least 8 characters.';
            return;
          }
          if (f.pass !== f.pass2) {
            if (err) err.textContent = 'Passwords do not match.';
            return;
          }
          await A.setLocalPassword(f.pass);
        } else if (A.mode === 'firebase') {
          await A.login(f.email, f.pass);
        } else {
          await A.login(f.pass);
        }
        e.target.reset();
        await gate();
      } catch (x) {
        if (err) {
          err.textContent =
            A.mode === 'firebase'
              ? /not the store admin/i.test((x && x.message) || '')
                ? x.message
                : 'Could not sign in. Check your email and password.'
              : 'Wrong password.';
        }
      }
    });
  }

  const googleAdminBtn = $('#googleAdmin');
  if (googleAdminBtn) {
    googleAdminBtn.addEventListener('click', async () => {
      const err = $('#loginErr');
      if (err) err.textContent = '';
      try {
        await A.login('google');
        await gate();
      } catch (x) {
        if (err) err.textContent = (x && x.message) || 'Google sign-in failed.';
      }
    });
  }

  const logoutBtn = $('#logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await A.logout();
      await gate();
    });
  }

  async function loadAll() {
    const [p, o, m] = await Promise.all([
      A.allProducts(),
      A.listOrders(),
      A.listMessages().catch(() => [])
    ]);
    state.products = Array.isArray(p) ? p : [];
    state.orders = Array.isArray(o) ? o : [];
    state.messages = Array.isArray(m) ? m : [];
    pills();
  }

  function pills() {
    const pend = state.orders.filter((o) => o.status === 'Order Placed').length;
    const unread = state.messages.filter((m) => !m.read).length;
    const pendPill = $('#pendPill');
    const msgPill = $('#msgPill');
    if (pendPill) {
      pendPill.hidden = !pend;
      pendPill.textContent = pend;
    }
    if (msgPill) {
      msgPill.hidden = !unread;
      msgPill.textContent = unread;
    }
  }

  /* ---------------- modal ---------------- */
  const modal = $('#modal');
  const open = (html, wide) => {
    if (!modal) return;
    modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" ${
      wide ? 'style="max-width:900px"' : ''
    }><button class="x" data-close aria-label="Close" type="button">×</button>${html}</div>`;
    modal.hidden = false;
  };
  const close = () => {
    if (!modal) return;
    modal.hidden = true;
    modal.innerHTML = '';
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && !modal.hidden) close();
  });

  /* ---------------- navigation ---------------- */
  const viewMap = { dashboard, products, orders, messages, gst, settings };
  function show(v) {
    const targetView = viewMap[v] ? v : 'dashboard';
    state.view = targetView;
    $$('.side nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === targetView));
    const titleEl = $('#viewTitle');
    if (titleEl) titleEl.textContent = TITLES[targetView] || 'Dashboard';
    const sideEl = $('#side');
    if (sideEl) sideEl.classList.remove('open');
    viewMap[targetView]();
    const viewEl = $('#view');
    if (viewEl && typeof viewEl.focus === 'function') viewEl.focus({ preventScroll: true });
  }

  const sideNav = $('.side nav');
  if (sideNav) {
    sideNav.addEventListener('click', (e) => {
      const b = e.target.closest('[data-view]');
      if (b) show(b.dataset.view);
    });
  }
  const sideBtn = $('#sideBtn');
  if (sideBtn) {
    sideBtn.addEventListener('click', () => {
      const sideEl = $('#side');
      if (sideEl) sideEl.classList.toggle('open');
    });
  }

  /* ---------------- dashboard ---------------- */
  function dashboard() {
    const viewEl = $('#view');
    if (!viewEl) return;
    const live = state.orders.filter((o) => o.status !== 'Cancelled');
    const today = dkey(new Date().toISOString());
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(dkey(d.toISOString()));
    }
    const byDay = Object.fromEntries(days.map((d) => [d, 0]));
    live.forEach((o) => {
      const k = dkey(o.date);
      if (k in byDay) byDay[k] += Number(o.total) || 0;
    });
    const net30 = live.filter((o) => !o.isReturn && Date.now() - validDate(o.date).getTime() < 30 * 864e5);
    const rev30 = net30.reduce((a, o) => a + (Number(o.total) || 0), 0);
    const todayOrders = live.filter((o) => dkey(o.date) === today).length;
    const pend = state.orders.filter((o) => o.status === 'Order Placed' || o.status === 'Packed').length;
    const low = state.products
      .filter((p) => p.active !== false && (Number(p.stock) || 0) <= 5)
      .sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));
    const max = Math.max(1, ...Object.values(byDay));
    const W = 640;
    const H = 200;
    const bw = W / 14;

    const bars = days
      .map((d, i) => {
        const h = Math.round(((Number(byDay[d]) || 0) / max) * (H - 40));
        return `<g><rect class="bar-rect ${d === today ? 'today' : ''}" x="${i * bw + 8}" y="${
          H - 22 - h
        }" width="${bw - 16}" height="${h}" rx="3"><title>${esc(d)}: ${INR(byDay[d])}</title></rect><text x="${
          i * bw + bw / 2
        }" y="${H - 6}" text-anchor="middle">${esc(d.slice(8))}</text></g>`;
      })
      .join('');

    viewEl.innerHTML = `
      <div class="kpis"><div class="kpi"><small>Sales, last 30 days</small><strong>${INR(rev30)}</strong><span>${
      net30.length
    } orders, excl. returns</span></div>
        <div class="kpi"><small>Orders today</small><strong>${todayOrders}</strong><span>${
      state.orders.length
    } in total</span></div>
        <div class="kpi"><small>To dispatch</small><strong>${pend}</strong><span>Placed or packed</span></div>
        <div class="kpi"><small>Low stock items</small><strong>${low.length}</strong><span>5 or fewer left</span></div></div>
      <div class="cols"><div class="card"><h2>Sales, last 14 days</h2><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily sales for the last 14 days. Highest day ${esc(
      INR(max)
    )}">${bars}</svg></div>
        <div class="card"><h2>Low stock</h2>${
          low.length
            ? low
                .slice(0, 7)
                .map(
                  (p) =>
                    `<p style="display:flex;justify-content:space-between;gap:10px;margin:0 0 8px"><span>${esc(
                      p.title
                    )}</span><span class="badge ${
                      Number(p.stock) > 0 ? 'warn' : 'bad'
                    }">${Number(p.stock) > 0 ? esc(p.stock) + ' left' : 'Sold out'}</span></p>`
                )
                .join('')
            : '<p class="hint">All products are well stocked.</p>'
        }</div></div>
      <div class="card"><h2>Recent orders</h2>${
        state.orders.length
          ? `<div class="tbl" style="border:0"><table class="t"><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead><tbody>${state.orders
              .slice(0, 6)
              .map(
                (o) =>
                  `<tr><td><b>${esc(o.id)}</b><div class="sub">${esc(fdate(o.date))}</div></td><td>${esc(
                    o.address && o.address.name
                  )}<div class="sub">${esc(o.address && o.address.city)}, ${esc(
                    o.address && o.address.state
                  )}</div></td><td>${INR(o.total)}</td><td>${statusBadge(o)}</td></tr>`
              )
              .join('')}</tbody></table></div>`
          : '<p class="hint">No orders yet. When a customer places one, it appears here.</p>'
      }</div>`;
  }

  const statusBadge = (o) =>
    `<span class="badge ${
      o.status === 'Delivered'
        ? 'ok'
        : o.status === 'Cancelled' || o.isReturn || o.status === 'Returned'
          ? 'bad'
          : 'warn'
    }">${esc(o.status)}</span>`;

  /* ---------------- products ---------------- */
  function products() {
    const viewEl = $('#view');
    if (!viewEl) return;
    const f = state.pfilter;
    const q = f.q.toLowerCase();
    const list = state.products.filter(
      (p) =>
        (f.cat === 'ALL' || p.category === f.cat) &&
        (!q || (String(p.title || '') + String(p.sku || '')).toLowerCase().includes(q))
    );
    const binIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`;

    viewEl.innerHTML = `<div class="toolrow"><input id="pq" type="search" placeholder="Search title or SKU" value="${esc(
      f.q
    )}" class="grow" aria-label="Search products">
      <select id="pc" aria-label="Category"><option value="ALL">All categories</option>${Store.categories()
        .map((c) => `<option value="${esc(c)}" ${f.cat === c ? 'selected' : ''}>${esc(c)}</option>`)
        .join('')}</select>
      <button class="btn gold" id="newProd" type="button">Add product</button></div>
      <div class="tbl"><table class="t"><thead><tr><th></th><th>Product</th><th>Category</th><th>HSN / GST</th><th class="num">MRP / Price</th><th>Shipping</th><th>Stock</th><th>Status</th><th></th></tr></thead><tbody>
      ${
        list.length
          ? list
              .map((p) => {
                const stockNum = Number(p.stock) || 0;
                return `<tr><td><span class="thumb">${art(p)}</span></td><td><b>${esc(
                  p.title
                )}</b><div class="sub">SKU ${esc(p.sku)} · ${
                  (Array.isArray(p.images) ? p.images : []).filter(Boolean).length
                }/4 photos</div></td><td>${esc(p.category)}</td><td>${esc(p.hsn)}<div class="sub">${esc(
                  p.gst
                )}%</div></td><td class="num"><s class="sub">${INR(p.mrp)}</s><br><b>${INR(p.price)}</b></td>
      <td>${
        Number(p.customShipping) > 0
          ? `<b>${INR(p.customShipping)}</b><div class="sub">Custom</div>`
          : '<span class="sub">Default</span>'
      }</td>
      <td><span class="badge ${stockNum > 5 ? 'ok' : stockNum ? 'warn' : 'bad'}">${stockNum}</span></td><td>${
                  p.active === false ? '<span class="badge">Hidden</span>' : '<span class="badge ok">Live</span>'
                }${p.featured ? ' <span class="badge">Featured</span>' : ''}</td>
      <td><div class="acts" style="flex-wrap:nowrap;gap:5px"><button class="btn ghost sm" data-edit="${esc(
        p.id
      )}" type="button">Edit</button><button class="btn ghost sm" data-dup="${esc(
        p.id
      )}" type="button">Duplicate</button><button class="btn ghost sm" data-tog="${esc(
        p.id
      )}" type="button">${
        p.active === false ? 'Show' : 'Hide'
      }</button><button class="btn danger sm" data-del="${esc(
        p.id
      )}" type="button" title="Delete product" aria-label="Delete product" style="padding:5px 7px;line-height:1">${binIcon}</button></div></td></tr>`;
              })
              .join('')
          : `<tr><td colspan="9" class="hint" style="padding:30px;text-align:center">${
              state.products.length
                ? 'No products match your search.'
                : 'Your catalogue is empty. Add your first product, or <button class="btn ghost sm" data-seed type="button">load sample products</button>.'
            }</td></tr>`
      }</tbody></table></div>`;

    const pq = $('#pq');
    if (pq) {
      pq.addEventListener('input', (e) => {
        f.q = e.target.value;
        products();
        const i = $('#pq');
        if (i && typeof i.focus === 'function') {
          i.focus();
          try {
            i.setSelectionRange(f.q.length, f.q.length);
          } catch (_) {}
        }
      });
    }
    const pc = $('#pc');
    if (pc) {
      pc.addEventListener('change', (e) => {
        f.cat = e.target.value;
        products();
      });
    }
  }

  const GST_HINT = {
    Cosmetics: 'Skincare HSN 3304, GST usually 18%.',
    Garments: 'Apparel up to ₹2,500 per piece is usually 5%, above that 18%. Confirm HSN with your CA.',
    Footwear: 'Footwear up to ₹2,500 per pair is usually 5%, above that 18%. Confirm HSN with your CA.'
  };

  function productForm(ex, asNew) {
    const p = ex || {
      id: '',
      title: '',
      category: 'Cosmetics',
      sku: '',
      hsn: '3304',
      gst: 18,
      mrp: '',
      price: '',
      customShipping: '',
      stock: 20,
      weight: 200,
      featured: false,
      active: true,
      desc: '',
      specs: [],
      sizes: [],
      colors: [],
      origin: 'India',
      maker: 'Marketed by Vaani Trading, Kolkata, West Bengal, India',
      returnable: false,
      images: []
    };
    draftImages = [0, 1, 2, 3].map((i) => (Array.isArray(p.images) ? p.images[i] || '' : ''));

    open(`<h2>${ex && !asNew ? 'Edit product' : 'Add product'}</h2><form id="pform" class="fg" novalidate>
      <input type="hidden" name="pid" value="${esc(p.id)}">
      <label class="f full">Product title<input name="title" value="${esc(p.title)}" required></label>
      <label class="f">Category<select name="category" id="pcat">${Store.categories()
        .map((c) => `<option value="${esc(c)}" ${p.category === c ? 'selected' : ''}>${esc(c)}</option>`)
        .join('')}</select></label>
      <label class="f">SKU<input name="sku" value="${esc(p.sku)}" placeholder="LM-COS-004" required></label>
      <label class="f">HSN code<input name="hsn" value="${esc(p.hsn)}" required></label>
      <label class="f">GST rate<select name="gst">${[0, 5, 12, 18, 28]
        .map((r) => `<option value="${r}" ${Number(p.gst) === r ? 'selected' : ''}>${r}%</option>`)
        .join('')}</select></label>
      <p class="hint full" id="gstHint" style="margin:-6px 0 0">${esc(GST_HINT[p.category] || '')}</p>
      <label class="f">MRP (₹)<input name="mrp" type="number" min="1" step="0.01" value="${esc(p.mrp)}" required></label>
      <label class="f">Selling price (₹, GST included)<input name="price" type="number" min="1" step="0.01" value="${esc(
        p.price
      )}" required></label>
      <label class="f">Custom shipping fee (₹)<small>Optional. Leave empty or 0 to use store shipping rule.</small><input name="customShipping" type="number" min="0" step="0.01" value="${esc(
        p.customShipping ?? ''
      )}" placeholder="e.g. 49"></label>
      <label class="f">Stock quantity<input name="stock" type="number" min="0" value="${esc(
        p.stock
      )}" required></label>
      <label class="f">Weight (grams)<input name="weight" type="number" min="1" value="${esc(
        p.weight || 200
      )}"></label>
      <label class="f full">Description<textarea name="desc" required>${esc(p.desc)}</textarea></label>
      <label class="f full">Details, one per line<small>Material, key ingredients, net quantity, shelf life, wash care…</small><textarea name="specs">${esc(
        (p.specs || []).join('\n')
      )}</textarea></label>
      <label class="f">Sizes<small>Comma separated, e.g. S, M, L, XL. Leave empty if none.</small><input name="sizes" value="${esc(
        (p.sizes || []).join(', ')
      )}"></label>
      <label class="f">Colours<small>Comma separated. Leave empty if none.</small><input name="colors" value="${esc(
        (p.colors || []).join(', ')
      )}"></label>
      <label class="f">Country of origin<input name="origin" value="${esc(p.origin || 'India')}" required></label>
      <label class="f">Manufacturer, packer or marketer<input name="maker" value="${esc(
        p.maker || ''
      )}"></label>
      <div class="full" style="display:flex;gap:22px;flex-wrap:wrap">
        <label class="chk"><input type="checkbox" name="active" ${
          p.active !== false ? 'checked' : ''
        }> Visible in store</label>
        <label class="chk"><input type="checkbox" name="featured" ${
          p.featured ? 'checked' : ''
        }> Feature on homepage</label>
        <label class="chk"><input type="checkbox" name="returnable" ${
          p.returnable ? 'checked' : ''
        }> Returnable</label></div>
      <div class="full"><div class="lbl" style="font-weight:700;font-size:.9rem;margin-bottom:6px">Photos (up to 4, first is the cover)</div><div class="slots" id="slots"></div></div>
      <p class="err full" id="perr" role="alert"></p>
      <div class="full"><button class="btn gold" type="submit">${
        ex && !asNew ? 'Save changes' : 'Publish product'
      }</button></div></form>`);
    slots();
  }

  const slots = () => {
    const w = $('#slots');
    if (!w) return;
    w.innerHTML = draftImages
      .map(
        (s, i) =>
          `<div class="slot">${
            s
              ? `<img src="${esc(s)}" alt="Photo ${i + 1}">`
              : `<div class="ph">Photo ${i + 1}</div>`
          }<input type="file" accept="image/*" data-img="${i}" aria-label="Upload photo ${i + 1}">${
            s
              ? `<button type="button" class="btn danger sm block" data-rmimg="${i}" style="margin-top:6px">Remove</button>`
              : ''
          }</div>`
      )
      .join('');
  };

  const compress = (file) =>
    new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = rej;
      fr.onload = () => {
        const im = new Image();
        im.onerror = rej;
        im.onload = () => {
          const max = 900;
          let w = im.width;
          let h = im.height;
          if (w > max || h > max) {
            if (w > h) {
              h = Math.round((h * max) / w);
              w = max;
            } else {
              w = Math.round((w * max) / h);
              h = max;
            }
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (!ctx) return rej(new Error('Canvas unavailable'));
          ctx.drawImage(im, 0, 0, w, h);
          res(c.toDataURL('image/jpeg', 0.8));
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });

  const list = (s) =>
    String(s || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);

  async function saveProduct(form) {
    const f = Object.fromEntries(new FormData(form));
    const err = $('#perr');
    if (err) err.textContent = '';

    const mrp = Number(f.mrp);
    const price = Number(f.price);
    const customShipping = Math.max(0, Number(f.customShipping) || 0);
    const title = String(f.title || '').trim();
    const sku = String(f.sku || '').trim();
    const hsn = String(f.hsn || '').trim();
    const desc = String(f.desc || '').trim();

    if (!title || !sku || !desc) {
      if (err) err.textContent = 'Title, SKU and description are required.';
      return;
    }
    if (!(price > 0) || !(mrp > 0)) {
      if (err) err.textContent = 'Enter a valid MRP and selling price.';
      return;
    }
    if (price > mrp) {
      if (err) err.textContent = 'Selling price cannot be higher than MRP.';
      return;
    }
    if (!/^\d{4,8}$/.test(hsn)) {
      if (err) err.textContent = 'HSN code should be 4 to 8 digits.';
      return;
    }
    if (state.products.some((x) => x.sku === sku && x.id !== f.pid)) {
      if (err) err.textContent = 'Another product already uses this SKU.';
      return;
    }

    const old = state.products.find((x) => x.id === f.pid) || {};
    const p = {
      ...old,
      id: f.pid,
      title,
      category: f.category,
      sku,
      hsn,
      gst: Number(f.gst),
      mrp,
      price,
      customShipping,
      stock: Math.max(0, parseInt(f.stock, 10) || 0),
      weight: Number(f.weight) || 200,
      desc,
      specs: String(f.specs || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      sizes: list(f.sizes),
      colors: list(f.colors),
      origin: String(f.origin || '').trim() || 'India',
      maker: String(f.maker || '').trim(),
      active: !!(form.active && form.active.checked),
      featured: !!(form.featured && form.featured.checked),
      returnable: !!(form.returnable && form.returnable.checked),
      images: draftImages.filter(Boolean)
    };

    try {
      await A.saveProduct(p);
      await loadAll();
      close();
      toast(f.pid ? 'Product saved' : 'Product published');
      products();
    } catch (x) {
      if (err) err.textContent = (x && x.message) || 'Could not save product.';
    }
  }

  /* ---------------- orders + Blue Dart auto-tracking ---------------- */
  const filteredOrders = () => {
    const f = state.ofilter;
    const q = f.q.toLowerCase();
    return state.orders.filter(
      (o) =>
        (f.status === 'ALL' || o.status === f.status) &&
        (!q ||
          (
            String(o.id || '') +
            String((o.address && o.address.name) || '') +
            String((o.address && o.address.mobile) || '') +
            String(o.awb || '')
          )
            .toLowerCase()
            .includes(q))
    );
  };

  function orders() {
    const viewEl = $('#view');
    if (!viewEl) return;
    const f = state.ofilter;
    const list = filteredOrders();
    const allChecked = list.length > 0 && list.every((o) => state.sel.has(o.id));

    viewEl.innerHTML = `<div class="toolrow"><input id="oq" type="search" class="grow" placeholder="Search order ID, name, mobile or AWB" value="${esc(
      f.q
    )}" aria-label="Search orders">
      <select id="os" aria-label="Status"><option value="ALL">All statuses</option>${STATUSES.map(
        (s) => `<option value="${esc(s)}" ${f.status === s ? 'selected' : ''}>${esc(s)}</option>`
      ).join('')}</select>
      <button class="btn ghost" id="syncBd" type="button">Sync Blue Dart</button>
      <button class="btn ghost" id="selPend" type="button">Select to dispatch</button>
      <button class="btn gold" id="printSel" type="button" ${
        state.sel.size ? '' : 'disabled'
      }>Download ${state.sel.size || ''} label${state.sel.size === 1 ? '' : 's'}</button></div>
      <div class="tbl"><table class="t orders"><thead><tr><th><input type="checkbox" id="selAllOrders" ${
        allChecked ? 'checked' : ''
      } aria-label="Select all orders" style="width:auto"></th><th>Order</th><th>Customer</th><th>Items</th><th class="num">Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      ${
        list.length
          ? list
              .map(
                (o) =>
                  `<tr><td><input type="checkbox" data-sel="${esc(o.id)}" ${
                    state.sel.has(o.id) ? 'checked' : ''
                  } aria-label="Select ${esc(o.id)}" style="width:auto"></td>
      <td><b>${esc(o.id)}</b><div class="sub">${esc(fdate(o.date))}</div></td>
      <td><b>${esc(o.address && o.address.name)}</b><div class="sub">${esc(
                    o.address && o.address.mobile
                  )}<br>${esc(o.address && o.address.city)}, ${esc(o.address && o.address.state)} ${esc(
                    o.address && o.address.pincode
                  )}</div></td>
      <td>${(Array.isArray(o.items) ? o.items : [])
        .map(
          (i) =>
            esc(i.title) +
            (i.size || i.color
              ? ` <span class="sub">(${[i.size, i.color].filter(Boolean).map(esc).join(', ')})</span>`
              : '') +
            ' × ' +
            esc(i.qty)
        )
        .join('<br>')}</td>
      <td class="num"><b>${INR(o.total)}</b><div class="sub">${
                    o.paymentMode === 'COD' ? 'COD' : 'Prepaid'
                  }</div></td>
      <td>${statusBadge(o)}${
                    o.awb
                      ? `<div class="sub">${esc(o.courier || 'Blue Dart')}<br>${esc(o.awb)}</div>`
                      : ''
                  }</td>
      <td><div class="acts stack"><button class="btn ghost sm" data-view-o="${esc(
        o.id
      )}" type="button">Manage</button><button class="btn ghost sm" data-label="${esc(
        o.id
      )}" type="button">Label</button><button class="btn ghost sm" data-inv="${esc(
        o.id
      )}" type="button">Invoice</button></div></td></tr>`
              )
              .join('')
          : '<tr><td colspan="7" class="hint" style="padding:30px;text-align:center">No orders found.</td></tr>'
      }</tbody></table></div>`;

    const oq = $('#oq');
    if (oq) {
      oq.addEventListener('input', (e) => {
        f.q = e.target.value;
        orders();
        const i = $('#oq');
        if (i && typeof i.focus === 'function') {
          i.focus();
          try {
            i.setSelectionRange(f.q.length, f.q.length);
          } catch (_) {}
        }
      });
    }
    const os = $('#os');
    if (os) {
      os.addEventListener('change', (e) => {
        f.status = e.target.value;
        orders();
      });
    }
  }

  const getOrder = (id) => state.orders.find((o) => o.id === id);

  function syncSelectionUi() {
    const list = filteredOrders();
    const allBox = $('#selAllOrders');
    if (allBox) allBox.checked = list.length > 0 && list.every((o) => state.sel.has(o.id));
    const b = $('#printSel');
    if (b) {
      b.disabled = !state.sel.size;
      b.textContent = 'Download ' + (state.sel.size || '') + ' label' + (state.sel.size === 1 ? '' : 's');
    }
  }

  async function syncBlueDartTracking(singleOrder) {
    const targets = singleOrder
      ? [singleOrder]
      : state.orders.filter(
          (o) =>
            o.awb &&
            !['Delivered', 'Returned', 'Cancelled'].includes(o.status) &&
            (!o.courier || /blue\s*dart/i.test(o.courier))
        );
    if (!targets.length) return toast('No active Blue Dart AWB orders to sync');
    const workerUrl = String(cfg().WORKER_URL || '').trim().replace(/\/+$/, '');
    if (!workerUrl) return toast('WORKER_URL is not configured in js/config.js');

    const btn = $('#syncBd');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Syncing...';
    }
    let updated = 0;
    try {
      const res = await fetch(workerUrl + '/bluedart-track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ awbs: targets.map((o) => o.awb) })
      });
      const data = await res.json();
      if (!res.ok || !data || !data.results) {
        throw new Error((data && data.error) || 'Blue Dart tracking error');
      }
      for (const o of targets) {
        const tr = data.results[o.awb];
        if (!tr || !tr.status) continue;
        const patch = { courier: o.courier || 'Blue Dart' };
        if (tr.status !== o.status) patch.status = tr.status;
        if (tr.scanNote) patch.lastScan = tr.scanNote;
        if (patch.status || (tr.scanNote && tr.scanNote !== o.lastScan)) {
          const next = await A.updateOrder(o, patch, tr.scanNote);
          upsertOrderInState(next);
          updated++;
        }
      }
      await loadAll();
      if (state.view === 'orders') orders();
      toast(updated ? `Updated ${updated} order(s) from Blue Dart` : 'All Blue Dart statuses are already up to date');
    } catch (e) {
      toast('Blue Dart sync failed: ' + ((e && e.message) || 'Unknown error'));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Sync Blue Dart';
      }
    }
  }

  function orderModal(id) {
    const o = getOrder(id);
    if (!o) return;
    const a = o.address || {};
    open(`<h2>Order ${esc(o.id)}</h2><div class="det"><div><h3 style="font-size:1rem">Ship to</h3><p class="small">${esc(
      a.name
    )}<br>${esc(a.house)}, ${esc(a.street)}${
      a.landmark ? '<br>Landmark: ' + esc(a.landmark) : ''
    }<br>${esc(a.city)}, ${esc(a.state)} ${esc(a.pincode)}<br>Mobile ${esc(a.mobile)}${
      a.alt ? ', ' + esc(a.alt) : ''
    }<br>${esc(a.email || '')}${a.gstin ? '<br>GSTIN ' + esc(a.gstin) : ''}</p>
      <p class="small"><a href="https://wa.me/91${esc(
        String(a.mobile || '').replace(/\D/g, '')
      )}" target="_blank" rel="noopener">Message on WhatsApp</a>${
      a.email
        ? ` · <a href="mailto:${esc(a.email)}?subject=${encodeURIComponent(
            'Your LUUMIYA order ' + o.id
          )}">Email</a>`
        : ''
    }${
      o.awb
        ? ` · <button type="button" class="btn ghost sm" id="syncOneBd" data-oid="${esc(
            o.id
          )}">Refresh Blue Dart status</button>`
        : ''
    }</p></div>
      <div><dl class="kv"><div><dt>Placed</dt><dd>${esc(fdate(o.date))}</dd></div><div><dt>Payment</dt><dd>${
      o.paymentMode === 'COD' ? 'Cash on delivery' : 'Prepaid'
    }</dd></div>${
      o.paymentMode !== 'COD' ? `<div><dt>Payment ref</dt><dd>${esc(o.paymentRef)}</dd></div>` : ''
    }
      <div><dt>Subtotal</dt><dd>${INR(o.subtotal ?? o.total)}</dd></div><div><dt>Shipping</dt><dd>${INR(
      o.shipping
    )}</dd></div>${
      o.codFee ? `<div><dt>COD fee</dt><dd>${INR(o.codFee)}</dd></div>` : ''
    }<div><dt><b>Total</b></dt><dd><b>${INR(o.total)}</b></dd></div><div><dt>Tax type</dt><dd>${
      o.interstate ? 'IGST' : 'CGST + SGST'
    }</dd></div></dl></div></div>
      <form id="oform" class="fg" style="margin-top:18px"><input type="hidden" name="oid" value="${esc(o.id)}">
      <label class="f">Status<select name="status">${STATUSES.map(
        (s) => `<option value="${esc(s)}" ${o.status === s ? 'selected' : ''}>${esc(s)}</option>`
      ).join('')}</select></label>
      <label class="f">Courier<input name="courier" value="${esc(
        o.courier || 'Blue Dart'
      )}" placeholder="Blue Dart"></label>
      <label class="f full">Tracking / AWB number<input name="awb" value="${esc(
        o.awb || ''
      )}" placeholder="Enter Blue Dart AWB (auto-tracks once picked up)"></label>
      <p class="hint full" style="margin:0">Once AWB is saved, Blue Dart pickup & delivery scans automatically update status and customer tracking timeline. Cancelled/Returned orders restock items.</p>
      <p class="err full" id="oerr" role="alert"></p><div class="full"><button class="btn gold" type="submit">Save order</button></div></form>
      <h3 style="font-size:1rem;margin-top:20px">History</h3><ol class="timeline">${(o.timeline || [])
        .map((t) => `<li>${esc(t)}</li>`)
        .join('')}</ol>`);
  }

  /* ---- printable combined Shipping Label + Tax Invoice ---- */
  const win = (title, css, html) => {
    const w = window.open('', '_blank');
    if (!w) return toast('Allow pop-ups to download/print labels');
    w.document.write(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(
        title
      )}</title><style>*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0;padding:12px;background:#f4f4f4}${css}.bar{text-align:center;padding:10px;background:#fff;border-bottom:1px solid #ddd;margin-bottom:12px}@media print{body{background:#fff;padding:0}.bar{display:none}}</style></head><body><div class="bar"><button onclick="print()" style="padding:9px 20px;font-weight:700;cursor:pointer;background:#111;color:#fff;border:0;border-radius:4px">Print / Save All Labels as PDF</button></div>${html}</body></html>`
    );
    w.document.close();
  };

  const C128 = [
    '11011001100','11001101100','11001100110','10010011000','10010001100','10001001100','10011001000','10011000100','10001100100','11001001000','11001000100','11000100100','10110011100','10011011100','10011001110','10111001100','10011101100','10011100110','11001110010','11001011100','11001001110','11011100100','11001110100','11101101110','11101001100','11100101100','11100100110','11101100100','11100110100','11100110010','11011011000','11011000110','11000110110','10100011000','10001011000','10001000110','10110001000','10001101000','10001100010','11010001000','11000101000','11000100010','10110111000','10110001110','10001101110','10111011000','10111000110','10001110110','11101110110','11010001110','11000101110','11011101000','11011100010','11011101110','11101011000','11101000110','11100010110','11101101000','11101100010','11100011010','11101111010','11001000010','11110001010','10100110000','10100001100','10010110000','10010000110','10000101100','10000100110','10110010000','10110000100','10011010000','10011000010','10000110100','10000110010','11000010010','11001010000','11110111010','11000010100','10001111010','10100111100','10010111100','10010011110','10111100100','10011110100','10011110010','11110100100','11110010100','11110010010','11011011110','11011110110','11110110110','10101111000','10100011110','10001011110','10111101000','10111100010','11110101000','11110100010','10111011110','10111101110','11101011110','11110101110','11010000100','11010010000','11010011100','1100011101011'
  ];

  function barcodeSvg(text) {
    const raw = String(text || 'LUUMIYA').replace(/[^\x20-\x7E]/g, '') || 'LUUMIYA';
    const codes = [104];
    let sum = 104;
    for (let i = 0; i < raw.length; i++) {
      const c = Math.max(0, Math.min(102, raw.charCodeAt(i) - 32));
      codes.push(c);
      sum += c * (i + 1);
    }
    codes.push(sum % 103, 106);
    const bits = codes.map((c) => C128[c] || C128[0]).join('');
    let rects = '';
    for (let i = 0; i < bits.length; i++) {
      if (bits[i] === '1') rects += `<rect x="${i}" y="0" width="1" height="32" fill="#000"/>`;
    }
    return `<svg viewBox="0 0 ${bits.length} 32" preserveAspectRatio="none" style="width:100%;height:32px;display:block">${rects}</svg>`;
  }

  function qrImgHtml(payload) {
    const url = 'https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=0&data=' + encodeURIComponent(payload);
    return `<img src="${esc(
      url
    )}" alt="QR" style="width:62px;height:62px;display:block;border:1px solid #000" onerror="this.style.display='none'">`;
  }

  const addrLines = (o) => {
    const a = o.address || {};
    return `${esc(a.house)}, ${esc(a.street)}${
      a.landmark ? '<br>' + esc(a.landmark) : ''
    }<br>${esc(a.city)}, ${esc(a.state)}, ${esc(a.pincode)}`;
  };

  const labelHtml = (o) => {
    const c = cfg();
    const a = o.address || {};
    const awb = o.awb || o.id;
    const courier = o.courier || 'Blue Dart';
    const dt = validDate(o.date);
    const pickupTag =
      String(dt.getDate()).padStart(2, '0') + '/' + String(dt.getMonth() + 1).padStart(2, '0');
    const pinPrefix = String(a.pincode || '').slice(0, 3);
    const stateCode = String(a.state || '').slice(0, 2).toUpperCase();
    const isCod = o.paymentMode === 'COD';
    const tax = Boolean(o.interstate);
    const gstin = c.SELLER_GSTIN || '06EVWPK8164C1Z9';
    const returnAddr =
      c.RETURN_ADDRESS ||
      'SHREE SHYAM JI TRADER, (VAANI TRADING) GROUND FLOOR BUILDING NO. 137, JAGDISH COLONY, NEARBY RADHE SHYAM MANDIR, HANSI, HISAR, HARYANA, PINCODE 125033';
    const items = Array.isArray(o.items) ? o.items : [];

    const prodRows = items
      .map(
        (i) => `
      <tr>
        <td>${esc(i.sku || '-')}</td>
        <td>${esc(i.size || 'Free Size')}</td>
        <td>${esc(i.qty)}</td>
        <td>${esc(i.color || 'NA')}</td>
        <td>${esc(o.id)}</td>
      </tr>`
      )
      .join('');

    const invRows = items
      .map((i) => {
        const p = Store.product(i.id) || state.products.find((x) => x.id === i.id);
        const gstRate = Number(i.gstRate) || 0;
        const unitPrice = Number(i.unitPrice) || 0;
        const qty = Number(i.qty) || 1;
        const taxable = Number(i.taxable) || 0;
        const mrpGross = r2(
          ((p && Number(p.mrp) > unitPrice ? Number(p.mrp) : unitPrice) * qty) / (1 + gstRate / 100)
        );
        const disc = Math.max(0, r2(mrpGross - taxable));
        const taxStr = tax
          ? `IGST @${gstRate}.0%<br>Rs.${(Number(i.igst) || 0).toFixed(2)}`
          : `CGST @${(gstRate / 2).toFixed(1)}% Rs.${(Number(i.cgst) || 0).toFixed(2)}<br>SGST @${(
              gstRate / 2
            ).toFixed(1)}% Rs.${(Number(i.sgst) || 0).toFixed(2)}`;
        return `<tr>
        <td>${esc(i.title)}${
          i.size || i.color ? ' - ' + [i.size, i.color].filter(Boolean).map(esc).join(', ') : ''
        }</td>
        <td>${esc(i.hsn || '3304')}</td>
        <td>${esc(qty)}</td>
        <td>Rs.${mrpGross.toFixed(2)}</td>
        <td>Rs.${disc.toFixed(2)}</td>
        <td>Rs.${taxable.toFixed(2)}</td>
        <td>${taxStr}</td>
        <td>Rs.${r2(unitPrice * qty).toFixed(2)}</td>
      </tr>`;
      })
      .join('');

    const chg = r2((Number(o.shipping) || 0) + (Number(o.codFee) || 0));
    const shipRate = Number(o.shipRate) || 18;
    const sTaxStr = tax
      ? `IGST @${shipRate}.0%<br>Rs.${(Number(o.shipIgst) || 0).toFixed(2)}`
      : `CGST @${(shipRate / 2).toFixed(1)}% Rs.${(Number(o.shipCgst) || 0).toFixed(2)}<br>SGST @${(
          shipRate / 2
        ).toFixed(1)}% Rs.${(Number(o.shipSgst) || 0).toFixed(2)}`;
    const otherRow = `<tr>
      <td>Other Charges</td>
      <td>${esc((items[0] && items[0].hsn) || '3304')}</td>
      <td>NA</td>
      <td>Rs.${(Number(o.shipTaxable) || 0).toFixed(2)}</td>
      <td>Rs.0.00</td>
      <td>Rs.${(Number(o.shipTaxable) || 0).toFixed(2)}</td>
      <td>${sTaxStr}</td>
      <td>Rs.${chg.toFixed(2)}</td>
    </tr>`;

    const totalTax = r2(
      items.reduce(
        (s, i) => s + (Number(i.cgst) || 0) + (Number(i.sgst) || 0) + (Number(i.igst) || 0),
        0
      ) + (Number(o.shipGst) || 0)
    );

    return `<div class="lb">
      <div class="top-grid">
        <div class="left-col">
          <div class="cust-box">
            <div class="lbl-sm">Customer Address</div>
            <div class="cust-name">${esc(a.name)}</div>
            <div class="addr-txt">${addrLines(o)}<br>Ph: <b>${esc(a.mobile)}</b></div>
          </div>
          <div class="ret-box">
            <div class="lbl-sm">If undelivered, return to:</div>
            <div class="ret-txt"><b>${esc(c.LEGAL_NAME || 'Vaani Trading')}</b><br>${esc(returnAddr)}</div>
          </div>
        </div>
        <div class="right-col">
          <div class="pay-banner">${
            isCod
              ? 'COD: Collect Rs.' + (Number(o.total) || 0).toFixed(2)
              : 'Prepaid: Do not collect cash'
          }</div>
          <div class="cour-row">
            <div>
              <div class="cour-line"><b>${esc(courier)}</b> <span class="pk-badge">Pickup</span> <span class="dt-box">${esc(
      pickupTag
    )}</span></div>
              <div class="route-code">${esc(stateCode || 'IN')}-${esc(pinPrefix || '000')}</div>
              <div class="hub-codes">
                <div><b>${esc(stateCode || 'WB')}/${esc(pinPrefix || '700')}</b></div>
                <div><b>BD/${esc(String(a.city || 'HUB').slice(0, 4).toUpperCase())}</b></div>
                <div><b>${o.interstate ? 'AIR/SFC' : 'LOC/SFC'}</b></div>
              </div>
            </div>
            <div class="qr-wrap">${qrImgHtml(`${awb}|${o.id}|${a.pincode || ''}`)}</div>
          </div>
          <div class="awb-wrap">
            <div class="awb-num">${esc(awb)}</div>
            ${barcodeSvg(awb)}
          </div>
        </div>
      </div>

      <div class="prod-sec">
        <div class="sec-hd">Product Details</div>
        <table class="ptbl">
          <thead><tr><th>SKU</th><th>Size</th><th>Qty</th><th>Color</th><th>Order No.</th></tr></thead>
          <tbody>${prodRows}</tbody>
        </table>
      </div>

      <div class="inv-bar">
        <span><b>TAX INVOICE</b></span>
        <span>Original For Recipient</span>
      </div>

      <div class="inv-meta">
        <div class="bill-to">
          <b>BILL TO / SHIP TO</b><br>
          ${esc(a.name)} - ${esc(a.house)}, ${esc(a.street)}${
      a.landmark ? ', ' + esc(a.landmark) : ''
    }, ${esc(a.city)}, ${esc(a.state)}, ${esc(a.pincode)}, Place of Supply: ${esc(a.state)}${
      a.gstin ? '<br>GSTIN: ' + esc(a.gstin) : ''
    }
        </div>
        <div class="sold-by">
          Sold by : ${esc(c.SELLER_PERSON || c.GRIEVANCE_OFFICER || 'Parveen Kumar')}<br>
          ${esc(c.LEGAL_NAME || 'Vaani Trading')}, ${esc(c.SELLER_ADDRESS || '')}<br>
          <b>GSTIN - ${esc(gstin)}</b>
          <table class="meta-sub">
            <tr><th>Purchase Order No.</th><th>Invoice No.</th><th>Order Date</th><th>Invoice Date</th></tr>
            <tr><td>${esc(o.id)}</td><td>INV-${esc(o.id)}</td><td>${esc(invDate(o.date))}</td><td>${esc(
      invDate(o.date)
    )}</td></tr>
          </table>
        </div>
      </div>

      <table class="itbl">
        <thead>
          <tr><th>Description</th><th>HSN</th><th>Qty</th><th>Gross Amount</th><th>Discount</th><th>Taxable Value</th><th>Taxes</th><th>Total</th></tr>
        </thead>
        <tbody>
          ${invRows}
          ${otherRow}
          <tr class="tot-row"><td colspan="6"><b>Total</b></td><td><b>Rs.${totalTax.toFixed(
            2
          )}</b></td><td><b>Rs.${(Number(o.total) || 0).toFixed(2)}</b></td></tr>
        </tbody>
      </table>

      <div class="foot-note">
        Tax is not payable on reverse charge basis. This is a computer generated invoice and does not require signature. Other charges are charges that are applicable to your order and include charges for logistics fee (where applicable). Includes discounts for your city and/or for online payments (as applicable).
      </div>
    </div>`;
  };

  const labelCss = `
    @page{size:4in 6in;margin:4mm 4mm 6mm 4mm}
    .lb{width:calc(4in - 8mm);height:auto;background:#fff;border:1.5px solid #000;margin:0 auto 14px auto;page-break-after:always;break-after:page;page-break-inside:avoid;break-inside:avoid;font-size:7.3px;line-height:1.2;display:block}
    .lb:last-child{page-break-after:auto;break-after:auto}
    @media print{.lb{margin:0 auto}}
    .top-grid{display:flex;border-bottom:1.5px solid #000}
    .left-col{width:44%;border-right:1.5px solid #000;display:flex;flex-direction:column}
    .right-col{width:56%;display:flex;flex-direction:column;justify-content:space-between}
    .cust-box{padding:4px 5px;border-bottom:1px solid #000}
    .lbl-sm{font-weight:700;font-size:6.8px;margin-bottom:2px}
    .cust-name{font-weight:700;font-size:8.2px;margin-bottom:1px}
    .addr-txt{font-size:7px}
    .ret-box{padding:4px 5px;flex:1}
    .ret-txt{font-size:6.2px;line-height:1.16}
    .pay-banner{background:#000;color:#fff;font-weight:700;font-size:8.2px;padding:3px 5px;letter-spacing:.2px}
    .cour-row{display:flex;justify-content:space-between;padding:4px 5px 2px;gap:4px}
    .cour-line{font-size:9.5px;display:flex;align-items:center;gap:3px;flex-wrap:wrap}
    .pk-badge{background:#000;color:#fff;font-size:6.8px;padding:1px 3px;font-weight:700}
    .dt-box{border:1px solid #000;padding:0 3px;font-size:8px;font-weight:700}
    .route-code{font-size:8.5px;font-weight:700;margin-top:2px}
    .hub-codes{margin-top:3px;font-size:8px;line-height:1.22}
    .awb-wrap{padding:2px 6px 4px;text-align:center}
    .awb-num{font-size:8.2px;font-weight:700;letter-spacing:.5px;margin-bottom:2px}
    .prod-sec{border-bottom:1.5px solid #000;padding:3px 5px}
    .sec-hd{font-weight:700;font-size:7.6px;margin-bottom:2px}
    .ptbl,.itbl,.meta-sub{width:100%;border-collapse:collapse}
    .ptbl th,.ptbl td{text-align:left;padding:1px 2px;font-size:6.8px}
    .inv-bar{display:flex;justify-content:space-between;padding:2px 5px;border-bottom:1px solid #000;font-size:7.2px;background:#f7f7f7}
    .inv-meta{display:flex;border-bottom:1px solid #000;font-size:6.3px}
    .bill-to{width:43%;padding:3px 5px;border-right:1px solid #000}
    .sold-by{width:57%;padding:3px 5px}
    .meta-sub{margin-top:2px}
    .meta-sub th,.meta-sub td{text-align:left;padding:1px 2px 0 0;font-size:5.8px}
    .itbl th,.itbl td{border-bottom:1px solid #000;padding:2px 2.5px;text-align:left;font-size:6.2px;vertical-align:top}
    .itbl th{font-weight:700;background:#fafafa}
    .tot-row td{border-bottom:1px solid #000}
    .foot-note{padding:3px 5px;font-size:5.6px;line-height:1.16;color:#222}
  `;

  const printLabels = (ids) => {
    const os = (Array.isArray(ids) ? ids : []).map(getOrder).filter(Boolean);
    if (os.length) win('LUUMIYA Labels (' + os.length + ')', labelCss, os.map(labelHtml).join(''));
  };

  const ONES = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
  const three = (n) =>
    n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + two(n % 100) : '') : two(n);

  function words(n) {
    const safeNum = Math.max(0, Number(n) || 0);
    let totalPaise = Math.round(safeNum * 100);
    let rs = Math.floor(totalPaise / 100);
    const ps = totalPaise % 100;
    if (!rs && !ps) return 'Zero Rupees Only';
    const parts = [];
    [
      [10000000, 'Crore'],
      [100000, 'Lakh'],
      [1000, 'Thousand']
    ].forEach(([d, l]) => {
      if (rs >= d) {
        parts.push(three(Math.floor(rs / d)) + ' ' + l);
        rs %= d;
      }
    });
    if (rs) parts.push(three(rs));
    return 'Rupees ' + parts.join(' ') + (ps ? ' and ' + two(ps) + ' Paise' : '') + ' Only';
  }

  function invoice(id) {
    const o = getOrder(id);
    if (!o) return;
    const c = cfg();
    const a = o.address || {};
    const tax = Boolean(o.interstate);
    const items = Array.isArray(o.items) ? o.items : [];

    const rows = items
      .map((i, n) => {
        const gstRate = Number(i.gstRate) || 0;
        const unitPrice = Number(i.unitPrice) || 0;
        const qty = Number(i.qty) || 1;
        const taxable = Number(i.taxable) || 0;
        const taxAmt = tax ? Number(i.igst) || 0 : (Number(i.cgst) || 0) + (Number(i.sgst) || 0);
        return `<tr><td>${n + 1}</td><td>${esc(i.title)}${
          i.size || i.color
            ? '<br><small>' + [i.size, i.color].filter(Boolean).map(esc).join(', ') + '</small>'
            : ''
        }</td><td>${esc(i.hsn)}</td><td class="r">${esc(qty)}</td><td class="r">${(
          unitPrice /
          (1 + gstRate / 100)
        ).toFixed(2)}</td><td class="r">${taxable.toFixed(2)}</td><td class="r">${esc(
          gstRate
        )}%</td><td class="r">${taxAmt.toFixed(2)}</td><td class="r">${(unitPrice * qty).toFixed(2)}</td></tr>`;
      })
      .join('');

    const chg = r2((Number(o.shipping) || 0) + (Number(o.codFee) || 0));
    const shipTaxable = Number(o.shipTaxable) || 0;
    const shipGst = Number(o.shipGst) || 0;
    const shipRow = chg
      ? `<tr><td></td><td>Shipping and handling</td><td></td><td class="r">1</td><td class="r">${shipTaxable.toFixed(
          2
        )}</td><td class="r">${shipTaxable.toFixed(2)}</td><td class="r">${esc(
          Number(o.shipRate) || 18
        )}%</td><td class="r">${shipGst.toFixed(2)}</td><td class="r">${chg.toFixed(2)}</td></tr>`
      : '';

    const taxable = r2(items.reduce((s, i) => s + (Number(i.taxable) || 0), 0) + shipTaxable);
    const cg = r2(items.reduce((s, i) => s + (Number(i.cgst) || 0), 0) + (Number(o.shipCgst) || 0));
    const sg = r2(items.reduce((s, i) => s + (Number(i.sgst) || 0), 0) + (Number(o.shipSgst) || 0));
    const ig = r2(items.reduce((s, i) => s + (Number(i.igst) || 0), 0) + (Number(o.shipIgst) || 0));
    const gstin = c.SELLER_GSTIN || '';
    const totalAmt = Number(o.total) || 0;

    win(
      'Invoice ' + o.id,
      '@page{size:A4;margin:12mm}.inv{max-width:190mm;margin:auto;padding:8mm;font-size:12px}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #444;padding:5px 6px;text-align:left;vertical-align:top}th{background:#eee}.r{text-align:right}.two{display:flex;gap:16px}.two>div{flex:1;border:1px solid #444;padding:8px}.tot td{font-weight:700}small{color:#444}',
      `<div class="inv"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><h1>${
        gstin ? 'TAX INVOICE' : 'INVOICE'
      }</h1><b style="font-size:16px">${esc(c.LEGAL_NAME || 'Vaani Trading')}</b> (LUUMIYA)<br>${esc(
        c.SELLER_ADDRESS || ''
      )}<br>${gstin ? 'GSTIN: <b>' + esc(gstin) + '</b><br>' : ''}${
        c.SELLER_PHONE ? esc(c.SELLER_PHONE) + ' · ' : ''
      }${esc(c.SUPPORT_EMAIL || '')}</div>
      <div style="text-align:right"><b>Invoice no:</b> INV-${esc(o.id)}<br><b>Date:</b> ${esc(
        fdate(o.date)
      )}<br><b>Order ID:</b> ${esc(o.id)}<br><b>Payment:</b> ${
        o.paymentMode === 'COD' ? 'Cash on delivery' : 'Prepaid (' + esc(o.paymentRef) + ')'
      }</div></div>
      <div class="two" style="margin-top:12px"><div><b>Bill to / Ship to</b><br>${esc(a.name)}<br>${addrLines(
        o
      )}<br>Mobile: ${esc(a.mobile)}${
        a.gstin ? '<br>GSTIN: ' + esc(a.gstin) : ''
      }</div><div><b>Place of supply:</b> ${esc(a.state)}<br><b>Supply type:</b> ${
        tax ? 'Inter-state (IGST)' : 'Intra-state (CGST + SGST)'
      }<br><b>Reverse charge:</b> No</div></div>
      <table><thead><tr><th>#</th><th>Description</th><th>HSN</th><th class="r">Qty</th><th class="r">Rate (₹)</th><th class="r">Taxable (₹)</th><th class="r">GST</th><th class="r">Tax (₹)</th><th class="r">Amount (₹)</th></tr></thead><tbody>${rows}${shipRow}</tbody>
      <tfoot><tr class="tot"><td colspan="5" class="r">Total</td><td class="r">${taxable.toFixed(
        2
      )}</td><td></td><td class="r">${r2(cg + sg + ig).toFixed(2)}</td><td class="r">${totalAmt.toFixed(
        2
      )}</td></tr></tfoot></table>
      <p style="margin-top:10px">${
        tax ? 'IGST: ₹' + ig.toFixed(2) : 'CGST: ₹' + cg.toFixed(2) + ' · SGST: ₹' + sg.toFixed(2)
      }</p><p><b>Amount in words:</b> ${esc(words(totalAmt))}</p>
      <p><small>Unit rate and amounts include GST. This is a computer generated invoice and does not require a signature. Goods once sold can be returned only as per the return policy at ${esc(
        c.SITE_URL || 'https://shop.luumiya.com'
      )}/pages/refund-policy.html. Subject to Kolkata jurisdiction.</small></p></div>`
    );
  }

  /* ---------------- messages ---------------- */
  function messages() {
    const viewEl = $('#view');
    if (!viewEl) return;
    viewEl.innerHTML = state.messages.length
      ? state.messages
          .map(
            (m) =>
              `<div class="card" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b>${esc(
                m.name
              )}</b> ${
                m.read ? '' : '<span class="badge warn">New</span>'
              }<div class="sub small muted">${esc(fdate(m.date))} · <a href="mailto:${esc(
                m.email
              )}?subject=${encodeURIComponent('Re: your message to LUUMIYA')}">${esc(m.email)}</a>${
                m.phone ? ' · ' + esc(m.phone) : ''
              }${m.orderId ? ' · Order ' + esc(m.orderId) : ''}</div></div>
      <div class="acts"><button class="btn ghost sm" data-mread="${esc(m.id)}" type="button">${
                m.read ? 'Mark unread' : 'Mark read'
              }</button><button class="btn danger sm" data-mdel="${esc(
                m.id
              )}" type="button">Delete</button></div></div><p style="margin:12px 0 0;white-space:pre-wrap">${esc(
                m.message
              )}</p></div>`
          )
          .join('')
      : '<div class="empty"><h3>No messages yet</h3><p class="muted">Messages from your contact page will appear here.</p></div>';
  }

  /* ---------------- GST ---------------- */
  function gstRows() {
    const month = ($('#gm') && $('#gm').value) || '';
    const from = ($('#gf') && $('#gf').value) || '';
    const to = ($('#gt') && $('#gt').value) || '';
    const type = ($('#gtype') && $('#gtype').value) || 'ALL';
    const rows = [];
    const inRange = (d) => !((month && !d.startsWith(month)) || (from && d < from) || (to && d > to));

    state.orders.forEach((o) => {
      if (o.status === 'Cancelled') return;
      const dStr = dkey(o.date);
      if (!inRange(dStr)) return;
      const isRet = Boolean(o.isReturn || o.status === 'Returned');
      if (type === 'SALES' && isRet) return;
      if (type === 'RETURNS' && !isRet) return;
      const factor = isRet ? 0 : 1;
      const delStatus = isRet ? 'Returned' : o.status === 'Delivered' ? 'Delivered' : o.status;
      const totalChg = r2((Number(o.shipping) || 0) + (Number(o.codFee) || 0));
      const items = Array.isArray(o.items) ? o.items : [];
      const addr = o.address || {};

      items.forEach((i, idx) => {
        const qty = Number(i.qty) || 0;
        const unitPrice = Number(i.unitPrice) || 0;
        const iTaxable = Number(i.taxable) || 0;
        const iCgst = Number(i.cgst) || 0;
        const iSgst = Number(i.sgst) || 0;
        const iIgst = Number(i.igst) || 0;
        const lineGross = r2(unitPrice * qty);
        const shipTaxable = idx === 0 ? r2(Number(o.shipTaxable) || 0) : 0;
        const shipCgst = idx === 0 ? r2(Number(o.shipCgst) || 0) : 0;
        const shipSgst = idx === 0 ? r2(Number(o.shipSgst) || 0) : 0;
        const shipIgst = idx === 0 ? r2(Number(o.shipIgst) || 0) : 0;
        const shipTotal = idx === 0 ? totalChg : 0;

        const grossTaxable = r2(iTaxable + shipTaxable);
        const cgst = r2(iCgst + shipCgst);
        const sgst = r2(iSgst + shipSgst);
        const igst = r2(iIgst + shipIgst);
        const grossInv = r2(lineGross + shipTotal);

        rows.push({
          'Invoice No.': 'INV-' + o.id,
          'Order ID': o.id,
          Date: dStr,
          'Delivery Status': delStatus,
          'Return Date': isRet ? dkey(o.returnDate || o.date) : '',
          Customer: addr.name || '',
          'Place of supply': addr.state || '',
          'Customer GSTIN': addr.gstin || 'URP',
          Payment: o.paymentMode || '',
          Item: i.title || '',
          SKU: i.sku || '',
          HSN: i.hsn || '',
          Qty: qty,
          'Product Taxable (₹)': r2(iTaxable),
          'Shipping Taxable (₹)': shipTaxable,
          'Total Taxable (₹)': grossTaxable,
          'GST rate %': Number(i.gstRate) || 0,
          'CGST (₹)': cgst,
          'SGST (₹)': sgst,
          'IGST (₹)': igst,
          'Shipping Total (₹)': shipTotal,
          'Gross Invoice Value (₹)': grossInv,
          'Net Final Qty': factor * qty,
          'Net Final Taxable Value (₹)': r2(factor * grossTaxable),
          'Net Final CGST (₹)': r2(factor * cgst),
          'Net Final SGST (₹)': r2(factor * sgst),
          'Net Final IGST (₹)': r2(factor * igst),
          'Net Final Invoice Value (₹)': r2(factor * grossInv)
        });
      });
    });
    return rows;
  }

  const sum = (rows, k) => r2(rows.reduce((a, r) => a + (Number(r[k]) || 0), 0));

  function gst() {
    const viewEl = $('#view');
    if (!viewEl) return;
    viewEl.innerHTML = `<div class="card"><h2>Sales, returns and GST</h2><p class="hint">Shipping is shown as a column right next to each product (never a separate row). Returned orders are marked <b>Returned</b> so <b>Net Final Taxable Value</b> automatically deducts returns. Seller state: <b>${esc(
      cfg().SELLER_STATE || ''
    )}</b>.</p>
      <div class="fg" style="margin-top:12px"><label class="f">Month<input type="month" id="gm"></label><label class="f">Include<select id="gtype"><option value="ALL">All orders (Delivered + In-Transit + Returned)</option><option value="SALES">Active / Delivered only (Excl. Returns)</option><option value="RETURNS">Returned orders only</option></select></label>
      <label class="f">From date<input type="date" id="gf"></label><label class="f">To date<input type="date" id="gt"></label>
      <div class="full"><button class="btn gold" id="gx" type="button">Download Multi-Sheet Excel (.xlsx)</button></div></div><div id="gp" style="margin-top:18px"></div></div>`;
    gstPreview();
  }

  function gstPreview() {
    const rows = gstRows();
    const box = $('#gp');
    if (!box) return;
    if (!rows.length) {
      box.innerHTML = '<p class="hint">No transactions match these filters.</p>';
      return;
    }
    const netGst = r2(
      sum(rows, 'Net Final CGST (₹)') + sum(rows, 'Net Final SGST (₹)') + sum(rows, 'Net Final IGST (₹)')
    );
    box.innerHTML = `<p><b>${rows.length}</b> items · Net Final Taxable <b>${INR(
      sum(rows, 'Net Final Taxable Value (₹)')
    )}</b> · Net GST <b>${INR(netGst)}</b> · Net Invoice Value <b>${INR(
      sum(rows, 'Net Final Invoice Value (₹)')
    )}</b></p>
      <div class="tbl"><table class="t"><thead><tr><th>Invoice</th><th>Date</th><th>Delivery</th><th>Item</th><th>HSN</th><th class="num">Prod. Tax.</th><th class="num">Ship. Tax.</th><th class="num">Net Taxable</th><th class="num">Net Total</th></tr></thead><tbody>${rows
        .slice(0, 200)
        .map(
          (r) =>
            `<tr><td>${esc(r['Invoice No.'])}</td><td>${esc(r.Date)}</td><td><span class="badge ${
              r['Delivery Status'] === 'Delivered'
                ? 'ok'
                : r['Delivery Status'] === 'Returned'
                  ? 'bad'
                  : 'warn'
            }">${esc(r['Delivery Status'])}</span></td><td>${esc(r.Item)}</td><td>${esc(
              r.HSN
            )}</td><td class="num">${esc(r['Product Taxable (₹)'])}</td><td class="num">${esc(
              r['Shipping Taxable (₹)']
            )}</td><td class="num"><b>${esc(
              r['Net Final Taxable Value (₹)']
            )}</b></td><td class="num"><b>${esc(r['Net Final Invoice Value (₹)'])}</b></td></tr>`
        )
        .join('')}</tbody></table></div>${
      rows.length > 200
        ? '<p class="hint">Showing first 200 lines. The Excel file has all of them + State & HSN summary sheets.</p>'
        : ''
    }`;
  }

  function gstExport() {
    if (!window.XLSX) return toast('Excel exporter library not loaded');
    const rows = gstRows();
    if (!rows.length) return toast('No records in this period');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Order Line Items');

    const sellerState = String(cfg().SELLER_STATE || '').trim().toLowerCase();
    const stMap = {};
    rows.forEach((r) => {
      const st = String(r['Place of supply'] || 'Unknown').trim();
      const x = (stMap[st] ||= {
        'Place of Supply (State)': st,
        'Tax Type':
          st.toLowerCase() === sellerState ? 'Intra-State (CGST+SGST)' : 'Inter-State (IGST)',
        'Total Line Items': 0,
        'Delivered / Active Items': 0,
        'Returned Items': 0,
        'Gross Taxable (₹)': 0,
        'Returned Taxable (₹)': 0,
        'Net Final Taxable Value (₹)': 0,
        'Net CGST (₹)': 0,
        'Net SGST (₹)': 0,
        'Net IGST (₹)': 0,
        'Net Total Tax (₹)': 0,
        'Net Final Invoice Value (₹)': 0
      });
      const isRet = r['Delivery Status'] === 'Returned';
      x['Total Line Items'] += 1;
      if (isRet) {
        x['Returned Items'] += 1;
        x['Returned Taxable (₹)'] += r['Total Taxable (₹)'];
      } else {
        x['Delivered / Active Items'] += 1;
      }
      x['Gross Taxable (₹)'] += r['Total Taxable (₹)'];
      x['Net Final Taxable Value (₹)'] += r['Net Final Taxable Value (₹)'];
      x['Net CGST (₹)'] += r['Net Final CGST (₹)'];
      x['Net SGST (₹)'] += r['Net Final SGST (₹)'];
      x['Net IGST (₹)'] += r['Net Final IGST (₹)'];
      x['Net Total Tax (₹)'] += r['Net Final CGST (₹)'] + r['Net Final SGST (₹)'] + r['Net Final IGST (₹)'];
      x['Net Final Invoice Value (₹)'] += r['Net Final Invoice Value (₹)'];
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        Object.values(stMap).map((x) =>
          Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'number' ? r2(v) : v]))
        )
      ),
      'State-wise Summary'
    );

    const hsnMap = {};
    rows.forEach((r) => {
      const key = (r.HSN || 'NA') + '|' + r['GST rate %'];
      const x = (hsnMap[key] ||= {
        HSN: r.HSN || 'NA',
        'GST Rate %': r['GST rate %'],
        'Gross Qty': 0,
        'Returned Qty': 0,
        'Net Final Qty': 0,
        'Gross Taxable (₹)': 0,
        'Returned Taxable (₹)': 0,
        'Net Final Taxable Value (₹)': 0,
        'Net CGST (₹)': 0,
        'Net SGST (₹)': 0,
        'Net IGST (₹)': 0,
        'Net Total Tax (₹)': 0,
        'Net Final Invoice Value (₹)': 0
      });
      const isRet = r['Delivery Status'] === 'Returned';
      x['Gross Qty'] += r.Qty;
      if (isRet) {
        x['Returned Qty'] += r.Qty;
        x['Returned Taxable (₹)'] += r['Total Taxable (₹)'];
      }
      x['Net Final Qty'] += r['Net Final Qty'];
      x['Gross Taxable (₹)'] += r['Total Taxable (₹)'];
      x['Net Final Taxable Value (₹)'] += r['Net Final Taxable Value (₹)'];
      x['Net CGST (₹)'] += r['Net Final CGST (₹)'];
      x['Net SGST (₹)'] += r['Net Final SGST (₹)'];
      x['Net IGST (₹)'] += r['Net Final IGST (₹)'];
      x['Net Total Tax (₹)'] += r['Net Final CGST (₹)'] + r['Net Final SGST (₹)'] + r['Net Final IGST (₹)'];
      x['Net Final Invoice Value (₹)'] += r['Net Final Invoice Value (₹)'];
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        Object.values(hsnMap).map((x) =>
          Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'number' ? r2(v) : v]))
        )
      ),
      'HSN-wise Summary'
    );

    const gmVal = ($('#gm') && $('#gm').value) || '';
    const gfVal = ($('#gf') && $('#gf').value) || '';
    const gtVal = ($('#gt') && $('#gt').value) || '';
    const tag = gmVal || (gfVal ? gfVal + '_to_' + (gtVal || 'now') : 'All');
    XLSX.writeFile(wb, 'LUUMIYA_GST_' + tag + '.xlsx');
    toast('3-Sheet GST Excel downloaded');
  }

  /* ---------------- settings ---------------- */
  function settings() {
    const viewEl = $('#view');
    if (!viewEl) return;
    const c = cfg();
    const s = Store.settings();
    viewEl.innerHTML = `<div class="setgrid"><div>
      <form class="card" id="sform"><h2>Store rules</h2><div class="fg">
        <label class="f">Shipping fee (₹)<input name="shippingFee" type="number" min="0" value="${esc(
          s.shippingFee
        )}"></label>
        <label class="f">Free shipping above (₹)<input name="freeShipAbove" type="number" min="0" value="${esc(
          s.freeShipAbove
        )}"></label>
        <label class="chk full"><input type="checkbox" name="codEnabled" ${
          s.codEnabled ? 'checked' : ''
        }> Accept cash on delivery</label>
        <label class="f">COD handling fee (₹)<input name="codFee" type="number" min="0" value="${esc(
          s.codFee
        )}"></label>
        <label class="f">Max COD order value (₹)<input name="codMax" type="number" min="0" value="${esc(
          s.codMax
        )}"></label>
        <label class="f">Return window (days)<input name="returnDays" type="number" min="0" value="${esc(
          s.returnDays
        )}"></label>
        <label class="f full">Announcement bar text<small>Leave empty to hide the bar.</small><input name="announcement" value="${esc(
          s.announcement
        )}" maxlength="140"></label>
        <p class="hint full" style="margin:0">If you change shipping or return rules, also update the Shipping Policy and Refund Policy pages so that they match.</p>
        <div class="full"><button class="btn gold" type="submit">Save settings</button></div></div></form></div>
      <div><div class="card" style="margin-bottom:18px"><h2>Business details</h2><dl class="kv"><div><dt>Seller</dt><dd>${esc(
        c.LEGAL_NAME || ''
      )}</dd></div><div><dt>State</dt><dd>${esc(c.SELLER_STATE || '')}</dd></div><div><dt>GSTIN</dt><dd>${esc(
      c.SELLER_GSTIN || 'Not set'
    )}</dd></div><div><dt>Phone</dt><dd>${esc(c.SELLER_PHONE || 'Not set')}</dd></div><div><dt>Email</dt><dd>${esc(
      c.SUPPORT_EMAIL || ''
    )}</dd></div><div><dt>Online payments</dt><dd>${
      c.WORKER_URL && c.RAZORPAY_KEY_ID ? 'Razorpay on' : 'Off (COD only)'
    }</dd></div><div><dt>Courier</dt><dd>Blue Dart (Auto-tracking enabled)</dd></div></dl>
        <p class="hint" style="margin-top:12px">These are shared with the footer, policies and invoices, so they live in <code>js/config.js</code>. Edit that file and upload it to GitHub.</p></div>
      ${
        A.mode === 'local'
          ? `<div class="card"><h2>Backup (demo mode)</h2><p class="hint">Your data lives in this browser only. Download a backup regularly.</p><div class="acts"><button class="btn ghost" id="bk" type="button">Download backup</button><label class="btn ghost" style="cursor:pointer">Restore backup<input type="file" id="rs" accept=".json" hidden></label><button class="btn danger" id="rst" type="button">Reset demo data</button></div></div>`
          : `<div class="card"><h2>Live database</h2><p class="hint">Connected to Firebase project <b>${esc(
              c.FIREBASE && c.FIREBASE.projectId
            )}</b>. Orders from every customer device appear in the Orders tab.</p></div>`
      }</div></div>`;
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', async (e) => {
    const t = e.target;
    if (!t) return;
    if (t.dataset.close !== undefined || (modal && t === modal)) return close();
    if (t.id === 'newProd') return productForm(null);

    const ed = t.closest('[data-edit]');
    if (ed) return productForm(state.products.find((p) => p.id === ed.dataset.edit));

    const dp = t.closest('[data-dup]');
    if (dp) {
      const o = state.products.find((p) => p.id === dp.dataset.dup);
      if (!o) return;
      return productForm(
        {
          ...JSON.parse(JSON.stringify(o)),
          id: '',
          title: o.title + ' (copy)',
          sku: o.sku + '-COPY',
          active: false,
          featured: false
        },
        true
      );
    }

    const tg = t.closest('[data-tog]');
    if (tg) {
      const o = state.products.find((p) => p.id === tg.dataset.tog);
      if (!o) return;
      await A.saveProduct({ ...o, active: o.active === false });
      await loadAll();
      products();
      return toast(o.active === false ? 'Product is now live' : 'Product hidden from store');
    }

    if (t.closest('[data-seed]')) {
      const seeds = Array.isArray(window.SEED_PRODUCTS) ? window.SEED_PRODUCTS : [];
      if (!seeds.length) return toast('No sample products bundled');
      for (const sp of seeds) {
        await A.saveProduct(JSON.parse(JSON.stringify(sp)));
      }
      await loadAll();
      products();
      return toast('Sample products added');
    }

    const dl = t.closest('[data-del]');
    if (dl && confirm('Delete this product permanently? Hide it instead if you may sell it again.')) {
      await A.deleteProduct(dl.dataset.del);
      await loadAll();
      products();
      toast('Product deleted');
    }

    const ri = t.closest('[data-rmimg]');
    if (ri) {
      draftImages[Number(ri.dataset.rmimg)] = '';
      slots();
    }

    const vo = t.closest('[data-view-o]');
    if (vo) orderModal(vo.dataset.viewO);

    const lb = t.closest('[data-label]');
    if (lb) printLabels([lb.dataset.label]);

    const iv = t.closest('[data-inv]');
    if (iv) invoice(iv.dataset.inv);

    if (t.id === 'selPend') {
      state.orders
        .filter((o) => o.status === 'Order Placed' || o.status === 'Packed')
        .forEach((o) => state.sel.add(o.id));
      orders();
    }
    if (t.id === 'printSel') printLabels([...state.sel]);
    if (t.id === 'syncBd') await syncBlueDartTracking(null);

    const sOne = t.closest('#syncOneBd');
    if (sOne) {
      const o = getOrder(sOne.dataset.oid);
      if (o) {
        await syncBlueDartTracking(o);
        orderModal(o.id);
      }
    }

    const mr = t.closest('[data-mread]');
    if (mr) {
      const m = state.messages.find((x) => x.id === mr.dataset.mread);
      if (!m) return;
      await A.setMessageRead(m.id, !m.read);
      m.read = !m.read;
      pills();
      messages();
    }

    const md = t.closest('[data-mdel]');
    if (md && confirm('Delete this message?')) {
      await A.deleteMessage(md.dataset.mdel);
      state.messages = state.messages.filter((x) => x.id !== md.dataset.mdel);
      pills();
      messages();
    }

    if (t.id === 'gx') gstExport();

    if (t.id === 'bk') {
      const url = URL.createObjectURL(new Blob([A.exportData()], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'luumiya-backup-' + dkey(new Date().toISOString()) + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    if (t.id === 'rst' && confirm('Delete ALL demo products, orders and messages in this browser?')) {
      A.resetLocal();
    }
  });

  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (!t) return;
    if (t.dataset.img !== undefined && t.files && t.files[0]) {
      try {
        draftImages[Number(t.dataset.img)] = await compress(t.files[0]);
        slots();
      } catch (_) {
        toast('Could not read that image');
      }
    }
    if (t.id === 'selAllOrders') {
      const list = filteredOrders();
      list.forEach((o) => (t.checked ? state.sel.add(o.id) : state.sel.delete(o.id)));
      $$('[data-sel]').forEach((cb) => {
        cb.checked = t.checked;
      });
      syncSelectionUi();
    }
    if (t.dataset.sel) {
      t.checked ? state.sel.add(t.dataset.sel) : state.sel.delete(t.dataset.sel);
      syncSelectionUi();
    }
    if (t.id === 'pcat') {
      const hintEl = $('#gstHint');
      if (hintEl) hintEl.textContent = GST_HINT[t.value] || '';
      const f = t.form;
      if (f && f.pid && !f.pid.value) {
        if (f.hsn) f.hsn.value = { Cosmetics: '3304', Garments: '6109', Footwear: '6404' }[t.value] || '3304';
        if (f.gst) f.gst.value = t.value === 'Cosmetics' ? 18 : 5;
      }
    }
    if (['gm', 'gtype', 'gf', 'gt'].includes(t.id)) gstPreview();
    if (t.id === 'rs' && t.files && t.files[0]) {
      try {
        A.importData(await t.files[0].text());
      } catch (x) {
        toast((x && x.message) || 'Could not import backup');
      }
    }
  });

  document.addEventListener('submit', async (e) => {
    const t = e.target;
    if (!t) return;
    if (t.id === 'pform') {
      e.preventDefault();
      await saveProduct(t);
    }
    if (t.id === 'oform') {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(t));
      const o = getOrder(f.oid);
      if (!o) return;
      const awbVal = String(f.awb || '').trim();
      if (f.status === 'Shipped' && !awbVal && !confirm('No tracking number entered. Mark as shipped anyway?')) {
        return;
      }
      const oerr = $('#oerr');
      if (oerr) oerr.textContent = '';
      try {
        const n = await A.updateOrder(o, {
          status: f.status,
          courier: String(f.courier || '').trim() || 'Blue Dart',
          awb: awbVal
        });
        upsertOrderInState(n);
        await loadAll();
        close();
        show(state.view);
        toast('Order updated');
      } catch (x) {
        if (oerr) oerr.textContent = 'Could not save: ' + ((x && x.message) || 'Unknown error');
      }
    }
    if (t.id === 'sform') {
      e.preventDefault();
      const f = new FormData(t);
      const n = (k) => Math.max(0, Number(f.get(k)) || 0);
      try {
        await A.saveSettings({
          shippingFee: n('shippingFee'),
          freeShipAbove: n('freeShipAbove'),
          codEnabled: !!(t.codEnabled && t.codEnabled.checked),
          codFee: n('codFee'),
          codMax: n('codMax'),
          returnDays: n('returnDays'),
          announcement: String(f.get('announcement') || '').trim()
        });
        toast('Settings saved');
      } catch (x) {
        toast('Could not save: ' + ((x && x.message) || 'Unknown error'));
      }
    }
  });

  Store.init()
    .then(gate)
    .catch((e) => {
      console.error(e);
      document.body.insertAdjacentHTML(
        'afterbegin',
        '<p style="padding:20px;color:#a31f2b">Could not connect to the database. Check your Firebase config in js/config.js.</p>'
      );
    });
})();
