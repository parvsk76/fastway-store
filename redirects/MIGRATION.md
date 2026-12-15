# shop.luumiya.com migration: redirects and post-deploy steps

## A. 301 redirects from the old host (luumiya.com)
Option 1 (recommended if luumiya.com is a Cloudflare Pages project): copy `luumiya.com_redirects.txt` into that site's `_redirects` file.
Limit: Cloudflare Pages allows 2,000 static + 100 dynamic (splat) rules. This file uses about 8 dynamic rules.

Option 2 (any Cloudflare zone): Rules > Redirect Rules > Create rule.
- Name: Old store to shop subdomain
- When incoming requests match (Custom filter expression):
  `(http.host eq "luumiya.com" and (starts_with(http.request.uri.path, "/shop") or starts_with(http.request.uri.path, "/product") or starts_with(http.request.uri.path, "/cart") or starts_with(http.request.uri.path, "/checkout") or starts_with(http.request.uri.path, "/track") or starts_with(http.request.uri.path, "/account") or starts_with(http.request.uri.path, "/size-guide") or starts_with(http.request.uri.path, "/guides") or starts_with(http.request.uri.path, "/admin") or http.request.uri.path in {"/pages/shipping-policy" "/pages/refund-policy" "/faq"}))`
- Then: Dynamic redirect, expression `concat("https://shop.luumiya.com", http.request.uri.path)`, status 301, tick "Preserve query string".
- Also create the same rule for host `www.luumiya.com` if you use www.
Strip `.html` is handled on the shop host by this repo's `_redirects` (old `/shop.html` > `/shop`).

## B. Post-deploy checklist
1. DNS: add `CNAME shop -> <your hosting target>` (Cloudflare Pages: `<project>.pages.dev`; GitHub Pages: `parvsk76.github.io`). In the host's settings set custom domain `shop.luumiya.com` and keep HTTPS on. GitHub Pages: if the repo has a `CNAME` file, change it to `shop.luumiya.com`.
2. Firebase console > Authentication > Settings > Authorized domains > Add `shop.luumiya.com`. (Keep `luumiya.com` only if the new site also uses this Firebase project.)
3. Google Cloud console > APIs & Services > Credentials > the Web OAuth client used by Firebase > add `https://shop.luumiya.com` to Authorized JavaScript origins (only if you created a custom client; the default Firebase client is auto-managed).
4. Razorpay: Dashboard > Settings > Website and app settings: add `https://shop.luumiya.com` as the live website. Worker: deploy `worker/razorpay-worker.js`. If you set `ALLOWED_ORIGIN` in Cloudflare Worker variables, it overrides the code defaults, so it must include `https://shop.luumiya.com`.
5. Search Console: add a Domain/URL-prefix property for `https://shop.luumiya.com/`, submit `https://shop.luumiya.com/sitemap.xml`. Keep the old luumiya.com property for a few months. Search Console's Change of Address tool does not support moves to a subdomain, so rely on the 301 rules.
6. Test: open `/shop`, add to bag, sign in with Google, place a COD order, then a Razorpay test, open `/admin/`, and confirm the old URLs (for example `https://luumiya.com/shop?cat=Garments`) land on the new host with one 301.
7. Customers' carts and sign-in sessions start fresh on the new origin (browser storage is per origin). Order history is safe in Firestore.
