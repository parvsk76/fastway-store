/* LUUMIYA — Razorpay + Blue Dart Tracking Cloudflare Worker (free plan chalega).
   Endpoints:  POST /create-order    { amount (paise), receipt }  ->  { id, amount, currency }
               POST /verify          { razorpay_order_id, razorpay_payment_id, razorpay_signature } -> { ok }
               POST /bluedart-track  { awbs: ["1332213543232", ...] } -> { results: { [awb]: { status, scanNote } } }
   Secrets (Cloudflare dashboard > Worker > Settings > Variables, "Encrypt" karein):
     RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
   Optional Blue Dart API Secrets (jab Blue Dart API credentials mil jayein):
     BLUEDART_LOGIN_ID, BLUEDART_LICENCE_KEY, BLUEDART_CLIENT_ID, BLUEDART_CLIENT_SECRET
   Optional variable: ALLOWED_ORIGIN (comma-separated allowed origins)  */

const DEFAULT_ORIGINS = [
  'https://shop.luumiya.com',
  'https://luumiya.com',
  'https://www.luumiya.com',
  'https://studio.luumiya.com',
  'https://finance.luumiya.com',
  'https://parvsk76.github.io'
];

function timingSafeEqualHex(a, b) {
  const s1 = String(a || '').trim().toLowerCase();
  const s2 = String(b || '').trim().toLowerCase();
  if (!s1 || s1.length !== s2.length || !/^[0-9a-f]+$/.test(s1)) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function fetchWithTimeout(resource, options = {}, timeoutMs = 8000) {
  const signal = AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined;
  return fetch(resource, { ...options, signal });
}

function mapBlueDartScan(code, desc) {
  const c = String(code || '').toUpperCase().trim();
  const d = String(desc || '').toLowerCase();
  if (c === 'DL' || /delivered/.test(d)) return 'Delivered';
  if (c === 'RT' || /rto|returned to origin|return delivered/.test(d)) return 'Returned';
  if (/return|undelivered/.test(d)) return 'Return Requested';
  if (['PU', 'IT', 'OFD', 'UD'].includes(c) || /picked up|pickup|in transit|out for delivery|manifested|dispatched|arrived/.test(d)) {
    return 'Shipped';
  }
  return null;
}

async function fetchBlueDartSingle(awb, env) {
  const cleanAwb = String(awb || '').replace(/[^A-Za-z0-9]/g, '');
  if (!cleanAwb) return null;

  // 1. Official Blue Dart Tracking API (if credentials are configured in Worker secrets)
  if (env.BLUEDART_LOGIN_ID && env.BLUEDART_LICENCE_KEY) {
    try {
      const apiUrl =
        `https://api.bluedart.com/servlet/RoutingServlet?handler=tnt&action=custawbquery` +
        `&loginid=${encodeURIComponent(env.BLUEDART_LOGIN_ID)}` +
        `&awb=awb&numbers=${encodeURIComponent(cleanAwb)}` +
        `&format=xml&lickey=${encodeURIComponent(env.BLUEDART_LICENCE_KEY)}&verno=1.3&scan=1`;
      const r = await fetchWithTimeout(apiUrl, {}, 8000);
      const xml = await r.text();
      const statusType = ((xml.match(/<StatusType>([\s\S]*?)<\/StatusType>/i) || [])[1] || '').trim();
      const statusDesc = ((xml.match(/<Status>([\s\S]*?)<\/Status>/i) || [])[1] || '').trim();
      const scanLoc = ((xml.match(/<ScannedLocation>([\s\S]*?)<\/ScannedLocation>/i) || [])[1] || '').trim();
      const scanDate = ((xml.match(/<ScanDate>([\s\S]*?)<\/ScanDate>/i) || [])[1] || '').trim();
      const mapped = mapBlueDartScan(statusType, statusDesc);
      if (mapped || statusDesc) {
        return {
          status: mapped || 'Shipped',
          scanNote: [statusDesc || mapped, scanLoc, scanDate].filter(Boolean).join(' · ')
        };
      }
    } catch (_) {}
  }

  // 2. Fallback public Blue Dart tracking lookup (when AWB is booked & picked up)
  try {
    const pub = await fetchWithTimeout(
      `https://www.bluedart.com/trackdartresultthirdparty?trackFor=0&trackNo=${encodeURIComponent(cleanAwb)}`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } },
      8000
    );
    const html = await pub.text();
    if (/Shipment Delivered/i.test(html)) return { status: 'Delivered', scanNote: 'Shipment Delivered (Blue Dart)' };
    if (/Returned to Origin|RTO/i.test(html)) return { status: 'Returned', scanNote: 'Returned to Origin (Blue Dart)' };
    if (/Out for Delivery/i.test(html)) return { status: 'Shipped', scanNote: 'Out for Delivery (Blue Dart)' };
    if (/Shipment Picked Up|In Transit|Manifested/i.test(html)) return { status: 'Shipped', scanNote: 'Picked Up / In Transit (Blue Dart)' };
  } catch (_) {}

  return null;
}

export default {
  async fetch(req, env) {
    const allowedOrigins = (env.ALLOWED_ORIGIN || DEFAULT_ORIGINS.join(','))
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const reqOrigin = req.headers.get('Origin') || '';
    const isAllowed = !!reqOrigin && allowedOrigins.includes(reqOrigin);
    const corsOrigin = isAllowed ? reqOrigin : (allowedOrigins[0] || 'https://shop.luumiya.com');

    const cors = {
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin'
    };

    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json' }
      });

    if (req.method === 'OPTIONS') {
      if (!isAllowed) return new Response(null, { status: 403, headers: cors });
      return new Response(null, { status: 204, headers: cors });
    }
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    if (!isAllowed) return json({ error: 'Origin not allowed: ' + reqOrigin }, 403);

    const url = new URL(req.url);
    let body;
    try {
      body = await req.json();
    } catch (_) {
      return json({ error: 'Bad JSON' }, 400);
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json({ error: 'Invalid request payload' }, 400);
    }

    if (url.pathname === '/bluedart-track') {
      const awbs = Array.isArray(body.awbs) ? body.awbs.slice(0, 50) : [];
      const results = {};
      await Promise.all(
        awbs.map(async (awb) => {
          const info = await fetchBlueDartSingle(awb, env);
          if (info) results[String(awb)] = info;
        })
      );
      return json({ ok: true, results });
    }

    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      return json({ error: 'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET missing in Worker' }, 500);
    }

    if (url.pathname === '/create-order') {
      const amount = Number(body.amount);
      if (!Number.isInteger(amount) || amount < 100 || amount > 50000000) {
        return json({ error: 'Invalid amount' }, 400);
      }

      const rawReceipt = String(body.receipt || ('LM' + Date.now())).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40) || ('LM' + Date.now());

      let r;
      try {
        r = await fetchWithTimeout(
          'https://api.razorpay.com/v1/orders',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Basic ' + btoa(env.RAZORPAY_KEY_ID.trim() + ':' + env.RAZORPAY_KEY_SECRET.trim())
            },
            body: JSON.stringify({
              amount,
              currency: 'INR',
              receipt: rawReceipt
            })
          },
          8000
        );
      } catch (_) {
        return json({ error: 'Could not reach Razorpay orders API' }, 502);
      }

      let d = {};
      try {
        d = await r.json();
      } catch (_) {}

      if (!r.ok || !d || !d.id) {
        const rzMsg = (d && d.error && (d.error.description || d.error.reason || d.error.code)) || ('Razorpay HTTP ' + r.status);
        return json({ error: rzMsg }, 502);
      }

      return json({ id: d.id, amount: d.amount, currency: d.currency });
    }

    if (url.pathname === '/verify') {
      const { razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: s } = body;
      if (typeof o !== 'string' || typeof p !== 'string' || typeof s !== 'string' || !o.trim() || !p.trim() || !s.trim()) {
        return json({ ok: false, error: 'Missing payment verification fields' }, 400);
      }
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(env.RAZORPAY_KEY_SECRET.trim()),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(o.trim() + '|' + p.trim()));
      const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
      const ok = timingSafeEqualHex(hex, s);
      return json({ ok });
    }

    return json({ error: 'Not found' }, 404);
  }
};
