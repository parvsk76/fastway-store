/* ============================================================
   LUUMIYA — site configuration. Sirf yahi file edit karni hai.
   ============================================================ */
if (!window.CONFIG) {
  window.CONFIG = {
    BRAND: 'LUUMIYA',
    LEGAL_NAME: 'Vaani Trading',
    SITE_URL: 'https://shop.luumiya.com',

    /* Seller / contact details (footer, policies, invoices me dikhte hain).
       Khali chhodne par wo line site par chhup jaati hai. */
    SELLER_STATE: 'Haryana',                   // Same state = CGST+SGST, baaki IGST
    SELLER_ADDRESS: 'Hansi, Haryana, India',
    SELLER_GSTIN: '',                          // e.g. '06ABCDE1234F1Z5' — Haryana GST registration ke baad bharein
    SELLER_PHONE: '',                          // e.g. '+91 98XXXXXXXX' (AdSense/E-commerce Rules ke liye recommended)
    SUPPORT_EMAIL: 'vaniparveenhindi@gmail.com',
    ADMIN_EMAIL: 'vaniparveenhindi@gmail.com', // Sirf yehi email admin panel khol sakti hai (firestore.rules me bhi same likhein)
    ADMIN_EMAILS: [
      'vaniparveenhindi@gmail.com',
      'vijayhansi850@gmail.com'
    ],
    GRIEVANCE_OFFICER: 'Parveen Kumar',        // Consumer Protection (E-Commerce) Rules, 2020
    GRIEVANCE_EMAIL: 'vaniparveenhindi@gmail.com',

    /* Payments: Razorpay ka live checkout sirf tab chalega jab WORKER_URL set ho
       (worker/razorpay-worker.js deploy karke URL yahan daalein). Warna sirf COD dikhega. */
    RAZORPAY_KEY_ID: 'rzp_live_U8K1uAt4IJ9BPk', // rzp_test_xxx ya rzp_live_xxx  (key_secret kabhi yahan nahi)
    WORKER_URL: 'https://luumiya-store-pay.parvsk76.workers.dev',

    /* Shared database (customer orders admin ko dikhane ke liye zaroori).
       Firebase console se web-app config paste karein. Khali = Demo Mode (sirf isi browser me data). */
    FIREBASE: {
      apiKey: 'AIzaSyBNLXyVgnZgYXVyEPATLYZjeQj8gGwQtOU',
      authDomain: 'skykidsplay13.firebaseapp.com',
      projectId: 'skykidsplay13',
      appId: '1:273213293792:web:ca3d7b2c4d270839e9fc85'
    },

    /* Google AdSense: approval ke baad pub ID daalein. Ads sirf content pages par dikhenge,
       cart/checkout/track/admin par kabhi nahi. */
    ADSENSE_CLIENT: '',                        // 'ca-pub-XXXXXXXXXXXXXXXX'
    ADSENSE_SLOT: ''                           // ad unit ka slot ID
  };
}

/* Store defaults — admin panel > Settings se override ho jaate hain */
if (!window.DEFAULT_SETTINGS) {
  window.DEFAULT_SETTINGS = {
    announcement: 'Free shipping on orders above ₹999. 7-day easy returns on garments and footwear.',
    shippingFee: 49,
    freeShipAbove: 999,
    codEnabled: true,
    codFee: 0,
    codMax: 5000,
    returnDays: 7
  };
}
