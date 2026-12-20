# fastway.live: Cloudflare and account checklist

## 1. Cloudflare: one canonical host (fastway.live, without www)
Search Console treats `www.fastway.live` and `fastway.live` as different sites, so redirect one to the other.

Rules > Redirect Rules > Create rule
- Name: www to apex
- If: Hostname equals `www.fastway.live`
- Then: Dynamic redirect, expression `concat("https://fastway.live", http.request.uri.path)`, status 301, Preserve query string ON.
- DNS: `www` must exist as a proxied (orange cloud) CNAME to the same target as the apex, otherwise the rule never runs.

SSL/TLS > Overview: mode Full (strict). SSL/TLS > Edge Certificates: Always Use HTTPS ON, Automatic HTTPS Rewrites ON.
(HSTS is already sent by `_headers`.)

## 2. Optional: 301 from the old store domain (only if shop.luumiya.com still points at Cloudflare)
Rules > Redirect Rules
- If: Hostname equals `shop.luumiya.com`
- Then: Dynamic redirect `concat("https://fastway.live", http.request.uri.path)`, 301, Preserve query string ON.
Keep the old DNS record for a few months so Google can follow the 301s. If the old domain no longer serves this site, skip this.

## 3. Cloudflare Pages / GitHub Pages
- Custom domain: `fastway.live` (add `www.fastway.live` too so the redirect works). If you deploy from GitHub Pages and the repo has a `CNAME` file, its content must be `fastway.live`.
- After the first deploy, open https://fastway.live/sitemap.xml and https://fastway.live/robots.txt to confirm they show the new domain.
- The GitHub Action rebuilds pages from `tools/build_pages.py` and `js/config.js`. Do a push (or run the workflow manually) after merging so all pages carry the new domain.

## 4. Cloudflare Worker (Razorpay)
- Worker code allows `https://fastway.live` and `https://www.fastway.live` by default. If you set the variable `ALLOWED_ORIGIN` in Worker > Settings > Variables, it overrides the code, so it must contain `https://fastway.live` (comma-separated).
- Worker variables `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` stay as they are. Redeploy the worker after pasting the new `worker/razorpay-worker.js`.
- If you route the worker on your own domain (for example `pay.fastway.live`), update `WORKER_URL` in `js/config.js`.

## 5. Razorpay dashboard
- Account & Settings > Website and app settings: add `https://fastway.live` (and remove or leave the old domain). Live mode needs the website listed with policy pages visible: Terms, Privacy, Shipping, Refund and Contact are all live on this site.
- Check the business support email in Razorpay settings. If you want customers to see `mytechthala@gmail.com` on receipts, update it there too.

## 6. Firebase
- Authentication > Settings > Authorized domains: add `fastway.live` and `www.fastway.live`. Without this Google sign-in shows `auth/unauthorized-domain`.
- Firestore rules: no change needed (they check admin emails, not domains). Admin emails are unchanged.
- Google Cloud Console > APIs & Services > Credentials: if the API key `AIzaSy...` has HTTP referrer restrictions, add `https://fastway.live/*` and `https://www.fastway.live/*`. Also check the OAuth client's Authorized JavaScript origins if you use a custom client.

## 7. Google Search Console
1. Add a Domain property `fastway.live` (DNS TXT verification) so www/http/https are all covered.
2. Sitemaps > submit `https://fastway.live/sitemap.xml`.
3. URL Inspection > Request indexing for: `/`, `/shop`, `/guides`, and 3 to 4 important guides.
4. If the old domain was already in Search Console, use Settings > Change of address (works for a domain-to-domain move) after the 301 rules in section 2 are live.
5. After a week, open Pages (Indexing) and look at the reasons list. "Excluded by noindex" for /cart, /checkout and /account is expected and correct.

## 8. Other
- AdSense (if used): add `fastway.live` as a site and put the publisher line in `ads.txt`. `ADSENSE_CLIENT` is empty by default so no ads load until you fill it.
- Support email `mytechthala@gmail.com` appears on contact, policy and footer pages through `js/config.js`.
