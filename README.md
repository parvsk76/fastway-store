# LUUMIYA Store (Vaani Trading) — Final Publish-Ready Project

Static e-commerce site for `shop.luumiya.com` (GitHub Pages / Cloudflare). Main domain `luumiya.com` ab alag tool/content site hai + Seller Admin Panel at `/admin/`.
Customer **Google sign-in** ke bina order place nahi hota. Orders, products, messages **Firebase Firestore** me save hote hain.

> Abhi ye project **Demo Mode** me chalta hai (data sirf browser me, sign-in simulated). Real store ke liye neeche **Step 2 (Firebase)** zaroor karein.

---------------------------------------------------------------------
## Aapko alag se kya karna hai (Checklist)

| # | Kaam | Zaroori? | Time |
|---|------|----------|------|
| 1 | GitHub me files upload + Pages on | Haan | 10 min |
| 2 | Firebase project + Google sign-in + rules | **Haan** (iske bina real orders/Google login nahi) | 20 min |
| 3 | `js/config.js` me apni details bharna | Haan | 5 min |
| 4 | Admin se apne products + photos daalna, demo hatana | Haan | aap par |
| 5 | Razorpay (online payment) | Optional (bina iske sirf COD) | 20 min |
| 6 | AdSense apply + ads.txt + pub ID | Jab site ready ho | approval time |

---------------------------------------------------------------------
## Step 1 — GitHub Pages
1. Is ZIP ke **andar ki saari files/folders** `luumiya-store` repo ke root me upload karein (`.nojekyll` aur `CNAME` bhi).
2. Repo → **Settings → Pages** → Branch `main`, folder `/ (root)`. Custom domain `shop.luumiya.com` (DNS: CNAME `shop` → hosting target), **Enforce HTTPS** on.
3. Store: `https://luumiya.com/` · Admin: `https://luumiya.com/admin/`

## Step 2 — Firebase (Google login + shared database)
1. https://console.firebase.google.com → **Add project** (naam: `luumiya-store`).
2. **Build → Firestore Database → Create database** → *Production mode* → location **asia-south1 (Mumbai)**.
3. **Build → Authentication → Get started → Sign-in method**
   - **Google** → Enable → support email chunein → Save. (Customers ke liye)
   - **Email/Password** → Enable. (Admin ke liye)
   - ⚠ Settings → User actions me "Enable create (sign-up)" **band mat karna**, warna naye customers Google se sign-in nahi kar payenge.
4. **Authentication → Users → Add user**: admin email + strong password (same email jo `ADMIN_EMAIL` me hai).
5. **Authentication → Settings → Authorized domains → Add domain**: `shop.luumiya.com` (aur purane `luumiya.com` ko sirf tab rakhein jab wahan bhi login chahiye).
6. **Project settings (gear) → General → Your apps → Web `</>`** → app register karein → `firebaseConfig` copy karein.
7. `js/config.js` me paste karein:
   ```js
   FIREBASE: { apiKey:'...', authDomain:'...', projectId:'...', appId:'...' },
   ```
   (Ye keys public hoti hain, security Firestore rules se aati hai.)
8. **Firestore → Rules** me `firestore.rules` ka poora text paste karke **Publish**. Pehle line `vaniparveenhindi@gmail.com` ko apni admin email se badlein (config.js ke `ADMIN_EMAIL` ke same).
9. `/admin/` kholein → admin email/password se login → **Products** me agar list khali ho to **"load 7 sample products"** dabayein.
10. Test: incognito window me store kholein → product → bag → checkout → **Continue with Google** → COD order. Admin → Orders me dikhna chahiye.

## Step 3 — `js/config.js` (single place for business details)
`SELLER_GSTIN`, `SELLER_PHONE`, `SELLER_ADDRESS` (poora pata), `SUPPORT_EMAIL`, `GRIEVANCE_OFFICER`, `ADMIN_EMAIL`.
Khali field ki line footer/policy se apne aap chhup jaati hai. Phone + poora pata dene se AdSense aur E-commerce Rules dono me trust badhta hai.
Seller state Haryana (Hansi) hai: same-state order me CGST+SGST, baaki states me IGST lagta hai.

## Step 4 — Apne products daalna
`/admin/` → **Products**:
- **Edit** (title, price, GST, stock, sizes, colours, 4 photos), **Duplicate**, **Hide/Show** (store se chhupana), **Delete**.
- Har product me HSN, GST %, Country of origin, Manufacturer/Marketer bharna zaroori hai (E-commerce Rules + Legal Metrology).
- Demo products ki photos **illustrated placeholders** hain (`images/products/`). Apni asli photos admin se upload karke replace karein; demo products delete kar dein.
- Product page par admin login ho to "Edit this product" button dikhta hai.

Sizes ka chart `size-guide.html` me generic hai — apne actual measurements ke hisaab se badlein.

## Step 5 — Razorpay online payment (optional)
Bina iske checkout me sirf **Cash on Delivery** dikhega (fake payment kabhi nahi).
1. Razorpay account → API keys (Test pehle).
2. Cloudflare → Workers → naya Worker → `worker/razorpay-worker.js` paste → Deploy.
3. Worker → Settings → Variables: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (Encrypt), `ALLOWED_ORIGIN` = `https://luumiya.com`.
4. `js/config.js`: `RAZORPAY_KEY_ID: 'rzp_test_...'`, `WORKER_URL: 'https://<worker>.workers.dev'`.
5. Live jaane se pehle Test payment karke dekhein; phir live keys lagayein.
Note: prepaid order me admin ko Razorpay dashboard me payment amount order total se ek baar match kar lena chahiye.

## Step 6 — Google AdSense
1. Pehle: asli products + photos, phone/pata, sab policy pages live, kuch din ka traffic.
2. AdSense (agar kabhi chalu karein) me `shop.luumiya.com` add karein; abhi `ADSENSE_CLIENT` khali hai, isliye ads load nahi hote. Verification ke liye **Meta tag** option chunein; `js/config.js` me `ADSENSE_CLIENT: 'ca-pub-XXXX'` daalne par site khud ye meta tag laga deti hai. (Static pages me bhi chahiye to `python3 tools/build_pages.py` chalayein.)
3. Approval ke baad `ads.txt` me line uncomment karein: `google.com, pub-XXXX, DIRECT, f08c47fec0942fa0`.
4. Ad unit banakar uska slot ID `ADSENSE_SLOT` me daalein.
Ads sirf Home, Shop, About, FAQ, Size guide aur Guides par aate hain; cart/checkout/account/track/admin par kabhi nahi. Cookie banner me "Essential only" par non-personalised ads maange jate hain.

---------------------------------------------------------------------
## Site me kya-kya hai
- **Storefront:** Home, Shop (filter/sort/search), Product page (gallery, size/colour, JSON-LD), Bag, Checkout (Google sign-in required, GST-inclusive pricing, COD / Razorpay), Order tracking (Order ID + mobile), My Account (order history).
- **Admin:** Dashboard (sales chart, low stock), Products (add/edit/duplicate/hide/delete, 4 photos), Orders (status, courier/AWB, 4x6 shipping labels, bulk print, GST Tax Invoice), Messages, GST Reports (Excel: sales register + HSN summary + credit notes), Settings (shipping, COD, return days, announcement).
- **Policy/SEO:** Privacy, Terms, Shipping, Refund & Returns, Disclaimer, Cookie policy, About, Contact (with Grievance Officer), FAQ, Size guide, 3 Guides, 404, sitemap.xml, robots.txt, consent banner.
- Pages edit karne ho to `tools/build_pages.py` me text badal kar `python3 tools/build_pages.py` chalayein (ya HTML files seedhe edit karein).

## Dhyan rakhne wali baatein
- Policy pages **template** hain, legal advice nahi. Live jaane se pehle CA/vakeel se ek baar dikhwa lein.
- GST rates (apparel/footwear ≤ ₹2,500 = 5%, cosmetics 18%) aur HSN codes CA se verify karwayein.
- Shipping ₹49 / free above ₹999 / 7-day returns policy pages me likhe hain. Admin Settings me badlein to policy pages bhi badlein.
- Order total browser me banta hai; admin me har order ka amount dekhte rahein (small-shop level risk).
- Admin panel ko sirf `ADMIN_EMAIL` wala account khol sakta hai; Firestore rules server-side bhi yahi check karte hain.
- Browser (demo) mode me Google sign-in simulate hota hai aur data sirf usi browser me rehta hai.


## Hosting, SEO and AdSense notes (updated)

- **Hosting:** Cloudflare Pages (code on GitHub). Cloudflare serves clean URLs, so all canonicals, sitemap entries and internal links are extensionless (`/shop`, not `/shop.html`). Keep new links in this form to avoid double indexing.
- **Do not re-run `tools/build_pages.py`:** the HTML pages were edited by hand (content, FAQs, schema) and the generator would overwrite them.
- **Consent and reminders:** `js/consent.js` provides the cookie banner (Google Consent Mode v2, denied by default), a settings modal and twice-daily (morning/evening) browser reminders via `sw.js`. Reminders only fire while the site is open. The footer link "Cookie settings" reopens the preferences.
- **AdSense:** set `ADSENSE_CLIENT` and `ADSENSE_SLOT` in `js/config.js`, and add your publisher line to `ads.txt`. Ads load only after consent. For EEA/UK personalised ads, use a certified CMP (for example Google Funding Choices); the built-in banner is not certified.
- **Sitemap:** product pages come from Firestore and are not listed in `sitemap.xml`; each `/product?id=` page sets its own canonical in JS.
- **Review before launch:** legal text (governing law, grievance officer), phone number and GSTIN in `js/config.js`.


## Subdomain migration (shop.luumiya.com)
Store ab `https://shop.luumiya.com` par chalta hai. `https://luumiya.com` alag site hai. Purane store URLs ko 301 redirect karne ke rules `redirects/luumiya.com_redirects.txt` aur `redirects/MIGRATION.md` me hain.
