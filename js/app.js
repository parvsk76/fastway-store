(function () {
  // Auto-inject clean, readable Google Fonts + anti-clipping base typography
  (function loadCleanFonts() {
    if (!document.getElementById('fastway-google-fonts')) {
      const p1 = document.createElement('link');
      p1.rel = 'preconnect';
      p1.href = 'https://fonts.googleapis.com';

      const p2 = document.createElement('link');
      p2.rel = 'preconnect';
      p2.href = 'https://fonts.gstatic.com';
      p2.crossOrigin = 'anonymous';

      const fontLink = document.createElement('link');
      fontLink.id = 'fastway-google-fonts';
      fontLink.rel = 'stylesheet';
      fontLink.href =
        'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap';

      document.head.append(p1, p2, fontLink);
    }

    if (!document.getElementById('fastway-font-fix-style')) {
      const style = document.createElement('style');
      style.id = 'fastway-font-fix-style';
      style.textContent = `
        :root {
          --font-body: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
          --font-heading: "Plus Jakarta Sans", "Inter", system-ui, sans-serif;
        }
        body {
          font-family: var(--font-body);
          font-size: clamp(0.95rem, 1vw + 0.5rem, 1.05rem);
          line-height: 1.65;
          letter-spacing: -0.005em;
          font-variant-numeric: tabular-nums;
          -webkit-font-smoothing: antialiased;
          text-rendering: optimizeLegibility;
        }
        h1, h2, h3, h4, .brand, .title, .heading {
          font-family: var(--font-heading);
          line-height: 1.3;
          letter-spacing: -0.01em;
          overflow: visible;
        }
        h1 { font-size: clamp(1.75rem, 3.2vw, 2.5rem); font-weight: 800; }
        h2 { font-size: clamp(1.35rem, 2.2vw, 1.85rem); font-weight: 700; }
        h3 { font-size: clamp(1.05rem, 1.4vw, 1.25rem); font-weight: 700; }
        .card, .price, .badge, .btn, button, input, select, textarea, label {
          font-family: var(--font-body);
          line-height: 1.45;
          letter-spacing: 0;
        }
        .price b { font-size: 1.15rem; font-weight: 700; }
        .btn, button { min-height: 40px; }
      `;
      document.head.appendChild(style);
    }
  })();

  const $ = (s) => document.querySelector(s);
  const INR = (n) => '₹' + Number(n).toLocaleString('en-IN');
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
    );
  const pct = (p) => Math.max(0, Math.round((1 - p.price / p.mrp) * 100));
  const TINT = { Cosmetics: '#C58B4B', Garments: '#3B1D2A', Footwear: '#B85D3B' };
  const CATS = ['All', 'Cosmetics', 'Garments', 'Footwear'];
  const ui = { cat: 'All', q: '' };
  const modal = $('#modal');

  const art = (p, idx = 0) =>
    p.images && p.images[idx]
      ? `<img src="${esc(p.images[idx])}" width="800" height="1000" alt="${esc(p.title)}" loading="lazy">`
      : `<svg viewBox="0 0 300 300" role="img" aria-label="${esc(p.category)} illustration">
          <rect width="300" height="300" fill="#FAF7F2"/>
          <rect x="52" y="52" width="196" height="196" rx="30" fill="${TINT[p.category] || '#3B1D2A'}"/>
          <text x="150" y="148" text-anchor="middle" font-family="'Plus Jakarta Sans', sans-serif" font-weight="700" font-size="22" fill="#fff">${esc(p.category)}</text>
          <text x="150" y="176" text-anchor="middle" font-family="'Inter', sans-serif" font-weight="600" font-size="12" letter-spacing="0.5" fill="#F3E9DC">${esc(p.sku)}</text>
        </svg>`;

  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2000);
  }

  function renderCats() {
    if ($('#cats')) {
      $('#cats').innerHTML = CATS.map(
        (c) => `<a href="#shop" data-cat="${c}" class="${ui.cat === c ? 'on' : ''}">${c}</a>`
      ).join('');
    }
    if ($('#categories')) {
      $('#categories').innerHTML = CATS.slice(1)
        .map((c) => {
          const n = Store.products().filter((p) => p.category === c).length;
          return `<button class="cat-card" data-cat="${c}" type="button"><span>${c}</span><small>${n} items</small></button>`;
        })
        .join('');
    }
  }

  function card(p) {
    const stock =
      p.stock > 0
        ? `<span class="badge ok">In stock (${p.stock})</span>`
        : `<span class="badge">Out of stock</span>`;
    return `<article class="card">
      <div class="thumb" data-view="${esc(p.id)}">${art(p, 0)}</div>
      <h3 data-view="${esc(p.id)}">${esc(p.title)}</h3>
      <p class="price"><b>${INR(p.price)}</b><s>${INR(p.mrp)}</s> <span class="disc">${pct(p)}% off</span></p>
      ${stock}
      <button class="btn gold" data-add="${esc(p.id)}" ${p.stock < 1 ? 'disabled' : ''}>Add to Cart</button>
    </article>`;
  }

  function renderGrid() {
    if ($('#cartCount')) $('#cartCount').textContent = Store.cartCount();
    renderCats();
    if (!$('#grid')) return;
    const q = ui.q.toLowerCase();
    const list = Store.products().filter(
      (p) =>
        (ui.cat === 'All' || p.category === ui.cat) &&
        (!q || [p.title, p.category, p.sku, p.desc].join(' ').toLowerCase().includes(q))
    );
    if ($('#shopTitle')) $('#shopTitle').textContent = ui.cat === 'All' ? 'All Products' : ui.cat;
    $('#grid').innerHTML = list.length ? list.map(card).join('') : '<p>No products match your search.</p>';
  }

  function open(html) {
    if (!modal) return;
    modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
      <button class="x" data-close aria-label="Close">×</button>${html}</div>`;
    modal.hidden = false;
  }
  function close() {
    if (modal) modal.hidden = true;
  }

  function showDetail(id) {
    const p = Store.product(id);
    if (!p) return;
    const thumbs =
      p.images && p.images.length > 1
        ? `<div class="thumbs-row">${p.images
            .map(
              (src, i) =>
                `<button type="button" class="${i === 0 ? 'active' : ''}" data-swap="${esc(p.id)}" data-idx="${i}">
            <img src="${esc(src)}" alt="View ${i + 1}">
          </button>`
            )
            .join('')}</div>`
        : '';
    open(`<div class="detail">
      <div>
        <div class="thumb" id="detailMainImg">${art(p, 0)}</div>
        ${thumbs}
      </div>
      <div>
        <h2>${esc(p.title)}</h2>
        <p class="note">SKU ${esc(p.sku)} · HSN ${esc(p.hsn)} · GST ${p.gst}% (inclusive)</p>
        <p class="price"><b>${INR(p.price)}</b><s>${INR(p.mrp)}</s> <span class="disc">${pct(p)}% off</span></p>
        <p>${esc(p.desc)}</p>
        <p class="note">Shipping: ${p.shipping ? INR(p.shipping) : 'Free Delivery'}</p>
        <ul>${(p.variants || []).map((v) => `<li>${esc(v)}</li>`).join('')}</ul>
        <button class="btn gold" data-add="${esc(p.id)}" ${p.stock < 1 ? 'disabled' : ''}>Add to Cart</button>
      </div>
    </div>`);
  }

  function showCart() {
    const lines = Store.cartLines();
    if (!lines.length) return open('<h2>Your cart</h2><p>Your cart is empty.</p>');
    const t = Store.totals();
    open(
      `<h2>Your cart</h2>` +
        lines
          .map(
            ({ product: p, qty }) => `
      <div class="line"><span>${esc(p.title)}</span>
        <span><button data-qty="${esc(p.id)}" data-d="-1" type="button">−</button> <b>${qty}</b>
        <button data-qty="${esc(p.id)}" data-d="1" type="button">+</button></span>
        <b>${INR(p.price * qty)}</b></div>`
          )
          .join('') +
        `<p>Items: ${INR(t.subtotal)} · Shipping: ${INR(t.shipping)}</p>
       <p><b>Total Payable: ${INR(t.total)}</b> <span class="note">(GST included in prices)</span></p>
       <button class="btn gold" id="toCheckout" type="button">Proceed to Checkout</button>`
    );
  }

  function showCheckout() {
    open(`<h2>Delivery address &amp; payment</h2>
    <form id="addr" class="form">
      <label>Full name<input name="name" placeholder="e.g. Ananya Sharma" required></label>
      <label>Mobile (10 digits)<input name="mobile" pattern="[6-9][0-9]{9}" placeholder="98XXXXXXXX" required></label>
      <label>Alternate phone (optional)<input name="alt" pattern="[6-9][0-9]{9}" placeholder="Optional"></label>
      <label>Pincode (6 digits)<input name="pincode" id="pin" pattern="[1-9][0-9]{5}" maxlength="6" placeholder="e.g. 700001" required></label>
      <label>City / District<input name="city" required></label>
      <label>State<input name="state" required></label>
      <label class="full">House / Flat / Building / Floor<input name="house" placeholder="Flat 4B, Green Residency" required></label>
      <label class="full">Street / Colony / Locality<input name="street" placeholder="MG Road, Sector 5" required></label>
      <label>Landmark (optional)<input name="landmark" placeholder="Near Metro Station"></label>
      <label>Address type<select name="type"><option>Home</option><option>Office</option></select></label>
      <label>Customer GSTIN (optional)<input name="gstin" placeholder="For B2B tax invoice"></label>
      <label>Payment mode<select name="pay">
        <option value="RAZORPAY_TEST">Razorpay (Test Mode — UPI / Card / Netbanking)</option>
        <option value="COD">Cash on Delivery (COD)</option></select></label>
      <button class="btn gold" type="submit">Place Order</button>
    </form>`);
  }

  async function payRazorpay(addr) {
    const t = Store.totals();
    const live = CONFIG.WORKER_URL && CONFIG.RAZORPAY_KEY_ID && window.Razorpay;
    if (!live) {
      return confirm(
        `RAZORPAY TEST MODE (${CONFIG.RAZORPAY_KEY_ID || 'Demo'}):\nSimulate successful payment of ${INR(t.total)}?`
      )
        ? 'pay_test_' + Date.now()
        : null;
    }
    const post = (path, body) =>
      fetch(CONFIG.WORKER_URL + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).then((r) => r.json());
    const order = await post('/create-order', { amount: Math.round(t.total * 100) });
    return new Promise((resolve) => {
      new window.Razorpay({
        key: CONFIG.RAZORPAY_KEY_ID,
        order_id: order.id,
        name: 'Fastway',
        description: 'Vaani Trading Order',
        prefill: { name: addr.name, contact: addr.mobile },
        handler: async (res) => {
          const v = await post('/verify', res);
          resolve(v.ok ? res.razorpay_payment_id : null);
        },
        modal: { ondismiss: () => resolve(null) }
      }).open();
    });
  }

  async function submitAddr(form) {
    const f = Object.fromEntries(new FormData(form));
    const pay = f.pay;
    delete f.pay;
    if (pay === 'COD') return finish(f, 'COD', 'COD-' + Date.now());
    const ref = await payRazorpay(f);
    if (ref) finish(f, 'RAZORPAY TEST', ref);
    else toast('Payment cancelled or not completed');
  }

  function finish(addr, mode, ref) {
    const o = Store.placeOrder(addr, mode, ref);
    open(`<h2>Order Confirmed!</h2>
      <p>Your Order ID is <b>${esc(o.id)}</b>. Please save this ID to track your shipment.</p>
      <p class="note">Payment: ${esc(mode)} (${esc(ref)}) · Total: ${INR(o.total)}</p>
      ${mode === 'RAZORPAY TEST' ? '<p class="note">Test Mode payment — no real money was deducted.</p>' : ''}`);
    renderGrid();
  }

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.dataset.close !== undefined || t === modal) return close();
    if (t.dataset.cat) {
      ui.cat = t.dataset.cat;
      renderGrid();
    }
    if (t.dataset.filter) {
      ui.cat = t.dataset.filter;
      renderGrid();
    }
    if (t.dataset.add) {
      Store.addToCart(t.dataset.add);
      renderGrid();
      toast('Added to cart');
    }
    if (t.dataset.view) showDetail(t.dataset.view);
    const swapBtn = t.closest('[data-swap]');
    if (swapBtn) {
      const p = Store.product(swapBtn.dataset.swap);
      const idx = Number(swapBtn.dataset.idx);
      if (p) {
        $('#detailMainImg').innerHTML = art(p, idx);
        document.querySelectorAll('.thumbs-row button').forEach((b) => b.classList.remove('active'));
        swapBtn.classList.add('active');
      }
    }
    if (t.dataset.qty) {
      Store.bumpQty(t.dataset.qty, Number(t.dataset.d));
      showCart();
      renderGrid();
    }
    if (t.id === 'cartBtn') showCart();
    if (t.id === 'toCheckout') showCheckout();
  });

  document.addEventListener('submit', (e) => {
    if (e.target.id === 'addr') {
      e.preventDefault();
      submitAddr(e.target);
    }
    if (e.target.id === 'trackForm') {
      e.preventDefault();
      const q = new FormData(e.target).get('q');
      const found = Store.findOrders(q);
      $('#trackResult').innerHTML = found.length
        ? found
            .map(
              (o) => `
        <div class="panel" style="margin:12px 0">
          <div class="row" style="justify-content:space-between">
            <b>Order #${esc(o.id)}</b>
            <span class="badge ok">${esc(o.status)}</span>
          </div>
          <ol class="timeline">${(o.timeline || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
          ${o.awb ? `<p><b>Courier:</b> ${esc(o.courier)} · <b>AWB Tracking:</b> ${esc(o.awb)}</p>` : ''}
          <p>${o.items.map((i) => `${esc(i.title)} × ${i.qty}`).join(', ')} — <b>${INR(o.total)}</b></p>
          <p class="note">Deliver to: ${esc(o.address.name)}, ${esc(o.address.house)}, ${esc(o.address.street)}, ${esc(o.address.city)}, ${esc(o.address.state)} - ${esc(o.address.pincode)}</p>
        </div>`
            )
            .join('')
        : '<p class="note" style="margin-top:10px">No order found for that Order ID or Mobile Number.</p>';
    }
  });

  document.addEventListener('input', async (e) => {
    if (e.target.id === 'search') {
      ui.q = e.target.value;
      renderGrid();
    }
    if (e.target.id === 'pin' && e.target.value.length === 6) {
      try {
        const [d] = await fetch('https://api.postalpincode.in/pincode/' + e.target.value).then((r) =>
          r.json()
        );
        if (d && d.Status === 'Success' && d.PostOffice && d.PostOffice[0]) {
          const po = d.PostOffice[0];
          e.target.form.city.value = po.District;
          e.target.form.state.value = po.State;
        }
      } catch (_) {}
    }
  });

  renderGrid();
})();
