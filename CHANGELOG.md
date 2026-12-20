# Move to fastway.live (20 Dec 2026)
- SITE_URL, canonicals, OpenGraph/schema, sitemap.xml, robots.txt and llms.txt now use https://fastway.live (apex, no www).
- Support and grievance email changed to mytechthala@gmail.com. Admin emails unchanged.
- Razorpay worker: https://fastway.live and https://www.fastway.live added to allowed origins.
- robots.txt: removed Disallow for /cart, /checkout and /account. These pages carry `noindex`, and Google can only see that tag if it may crawl them (fixes "Indexed, though blocked by robots.txt"). /admin/ stays blocked.
- Storefront brand is now Fastway (header, titles, footer, schema, policies, emails, Razorpay popup). LUUMIYA stays only as the product label (footer note, About page, Product schema brand).
- Removed the Luumiya Finance / Luumiya Studio cards and footer links from every page (and their images and CSS).
- Browser storage keys, cookie name and JS globals renamed from luumiya_* to fastway_* (fastway_cart_v2, fastway_consent_v2, fastway_remind_v1, FastwayConsent). Cookie policy table updated to match. Worker CORS list now only fastway.live, www.fastway.live and the GitHub Pages preview.
- redirects/ now holds the www to apex rule and optional 301s from the old shop.luumiya.com host.

# Optimisation & SEO fixes (9 Dec 2026)

## Indexing / SEO
- product.html shell is now indexable (was noindex). Each product sets its own canonical `/product?id=...` (created if missing); the wrong static canonical to `/product` is removed.
- Removed fake `/product` breadcrumb item; schema offer URL now matches the canonical (`/product?id=`).
- track.html: removed self-canonical on a noindex page (still noindex).
- robots.txt: removed Disallow on /cart, /checkout, /account so their `noindex` tags can be read by Google. /admin/ still blocked.
- All internal links are clean URLs (no `.html`, no duplicate `pages/x.html` vs `/pages/x`).
- `_redirects`: 301 from every old `.html` URL to its clean URL.
- sitemap.xml validated: every URL maps to an existing file.

## Performance / loading
- Firebase: script loads time out after 15s; auth waits max 8s; Firestore sync max 12s. A timeout now shows the page instead of hanging, and triggers a re-render.
- Firestore offline persistence enabled (faster repeat visits).
- Product JPEGs re-encoded (progressive, q80): 422 KB -> 391 KB, same size and names.

## Layout stability (CLS)
- Hero images: width/height now match real 800x1000 ratio (was 380x1000, 477x1000, 438x1000).
- Product card images: intrinsic width/height added.

## Headers
- HSTS, X-Frame-Options SAMEORIGIN, COOP same-origin-allow-popups (keeps Google sign-in popup working), Permissions-Policy.
- Images cached 30 days; JS/CSS cached 1 day.

## Docs
- README: seller state corrected to Haryana (Hansi), matching js/config.js.

## Still to do (needs you)
- Razorpay: config.js has a LIVE key and WORKER_URL set. Confirm this is intended before real customers pay.
- Product pages are rendered in JS from Firestore. For full SEO, pre-render or generate product sitemap entries from Firestore.
- ads.txt: add the publisher line after AdSense approval.
- Google Fonts is still an external request; self-hosting would remove it.

## Full SEO / indexing audit fixes
- pages/contact.html was truncated (no main content, no form, no footer, no scripts). Rebuilt with H1, contact form (#contactForm, honeypot, order-id field), footer and scripts (config, seed, store, ui, shop).
- Titles over 60 characters shortened (index, refund policy, terms, skincare guide, sneaker guide).
- Meta descriptions over 160 characters shortened on 15 pages; no duplicate titles or descriptions remain.
- product.html shell: short static description; per-product title and canonical set by JS.
- shop.js: product not-found page now sends noindex (prevents soft 404 indexing).
- Verified: every canonical matches its URL, og:url matches canonical, sitemap has no noindex pages, redirect targets exist, no broken internal links, JSON-LD parses.
- store.js: removed deprecated enablePersistence() call (Firestore warning). Checkout/account still work; products load over HTTPS.
