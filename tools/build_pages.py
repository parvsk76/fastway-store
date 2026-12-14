#!/usr/bin/env python3
"""Generates all static, crawlable HTML pages, sitemap.xml and robots.txt for luumiya.com.
Run from the project root:  python3 tools/build_pages.py
Reads js/config.js and js/seed-products.js so updates in js/ automatically sync into
static HTML shells, featured product fallbacks, ecosystem cards, JSON-LD metadata, sitemap.xml and robots.txt."""
from datetime import datetime, timezone
from html import escape
import json
import os
import re
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOW_UTC = datetime.now(timezone.utc)
TODAY = NOW_UTC.strftime("%-d %B %Y") if os.name != "nt" else NOW_UTC.strftime("%d %B %Y").lstrip("0")
ISO = NOW_UTC.strftime("%Y-%m-%d")

# ---------------------------------------------------------------- read js/config.js
config_path = os.path.join(ROOT, "js", "config.js")
_cfg = ""
if os.path.exists(config_path):
    with open(config_path, encoding="utf-8") as f:
        _cfg = f.read()


def read_cfg(key, default):
    m = re.search(rf"{re.escape(key)}\s*:\s*(['\"])(.*?)\1", _cfg)
    val = m.group(2).strip() if m else ""
    return val if val else default


SITE = read_cfg("SITE_URL", "https://luumiya.com").rstrip("/")
SELLER_NAME = read_cfg("SELLER_NAME", "Vaani Trading")
SELLER_CITY = read_cfg("SELLER_CITY", "Hansi")
SELLER_STATE = read_cfg("SELLER_STATE", "Haryana")
SELLER_ADDRESS = read_cfg("SELLER_ADDRESS", f"{SELLER_CITY}, {SELLER_STATE}, India")
SUPPORT_EMAIL = read_cfg("SUPPORT_EMAIL", "vaniparveenhindi@gmail.com")
GRIEVANCE_OFFICER = read_cfg("GRIEVANCE_OFFICER", "Parveen Kumar")
adsense_id = read_cfg("ADSENSE_CLIENT", "")
ADSENSE_META = f'<meta name="google-adsense-account" content="{adsense_id}">' if adsense_id else ""

# ---------------------------------------------------------------- Ecosystem Cards (Auto-adjusts for 2, 3, or 4+ cards)
# Kal ko koi naya card add karna ho to bas is list me ek dict add karein —
# footer links aur sabhi allowed pages ke cards apne aap adjust ho jayenge.
ECOSYSTEM_CARDS = [
    {
        "title": "Luumiya Finance",
        "badge": "Finance Hub",
        "url": "https://finance.luumiya.com/",
        "domain": "finance.luumiya.com",
        "cta": "Open Finance",
        "img": "/eco-finance.jpg",
        "alt": "Luumiya Finance stock research and planning tools preview",
        "desc": "Research NSE and BSE stocks, run SIP, EMI, tax and PPF calculators, and read educational guides for everyday planning.",
    },
    {
        "title": "Luumiya Studio",
        "badge": "Creator Tools",
        "url": "https://studio.luumiya.com/",
        "domain": "studio.luumiya.com",
        "cta": "Open Studio",
        "img": "/eco-studio.jpg",
        "alt": "Luumiya Studio browser-local AI image and audio tools preview",
        "desc": "Remove backgrounds, compress and resize images, and clean voice recordings right in your browser with zero uploads.",
    },
]


def ecosystem_section():
    if not ECOSYSTEM_CARDS:
        return ""
    cards_html = []
    for c in ECOSYSTEM_CARDS:
        cards_html.append(f'''    <a class="eco-card" href="{escape(c['url'])}" target="_blank" rel="noopener">
      <div class="eco-media">
        <img src="{escape(c['img'])}" alt="{escape(c['alt'])}" width="800" height="450" loading="lazy" decoding="async">
      </div>
      <div class="eco-body">
        <span class="eco-badge">{escape(c['badge'])}</span>
        <h3>{escape(c['title'])}</h3>
        <p>{escape(c['desc'])}</p>
      </div>
      <div class="eco-foot">
        <span class="eco-meta">{escape(c['domain'])}</span>
        <span class="eco-cta">{escape(c['cta'])} &rarr;</span>
      </div>
    </a>''')
    return f'''<section class="section eco-wrap" aria-label="More from LUUMIYA"><div class="wrap">
  <div class="sec-head">
    <div>
      <h2>More from LUUMIYA</h2>
      <p>Explore our dedicated finance tools and browser-based creator studio.</p>
    </div>
  </div>
  <div class="eco-grid">
{chr(10).join(cards_html)}
  </div>
</div></section>'''


# ---------------------------------------------------------------- read js/seed-products.js
def load_seed_products():
    seed_path = os.path.join(ROOT, "js", "seed-products.js")
    if not os.path.exists(seed_path):
        return []
    try:
        node_script = (
            "const fs = require('fs');"
            "const vm = require('vm');"
            "const ctx = { window: {}, globalThis: {} };"
            "vm.createContext(ctx);"
            f"vm.runInContext(fs.readFileSync({json.dumps(seed_path)}, 'utf8'), ctx);"
            "const list = ctx.SEED_PRODUCTS || ctx.window.SEED_PRODUCTS || ctx.PRODUCTS || ctx.window.PRODUCTS || [];"
            "process.stdout.write(JSON.stringify(Array.isArray(list) ? list : []));"
        )
        res = subprocess.run(["node", "-e", node_script], capture_output=True, text=True, check=True, timeout=10)
        data = json.loads(res.stdout or "[]")
        if isinstance(data, list):
            return data
    except Exception:
        pass

    with open(seed_path, encoding="utf-8") as f:
        raw = f.read()
    m = re.search(r"=\s*(\[[\s\S]*?\])\s*;?\s*$", raw)
    if m:
        try:
            return json.loads(m.group(1))
        except Exception:
            return []
    return []


SEED_PRODUCTS = load_seed_products()
ACTIVE_PRODUCTS = [p for p in SEED_PRODUCTS if isinstance(p, dict) and p.get("active", True) is not False]


def cat_count(cat_name):
    return sum(1 for p in ACTIVE_PRODUCTS if str(p.get("category", "")).lower() == cat_name.lower())


def fmt_inr(val):
    try:
        num = int(round(float(val)))
        return f"₹{num:,}"
    except Exception:
        return ""


def render_featured_fallback():
    if not ACTIVE_PRODUCTS:
        return '<div class="loading" style="grid-column:1/-1">Loading products…</div>'
    featured = [p for p in ACTIVE_PRODUCTS if p.get("featured")] or ACTIVE_PRODUCTS
    cards = []
    for p in featured[:4]:
        pid = escape(str(p.get("id", "")))
        name = escape(str(p.get("name", "LUUMIYA Product")))
        cat = escape(str(p.get("category", "")))
        imgs = p.get("images") or ([p["image"]] if p.get("image") else [])
        img = escape(str(imgs[0])) if imgs else "/images/products/LM-VC30-1.jpg"
        price = p.get("price", 0)
        mrp = p.get("mrp", 0)
        stock = p.get("stock", 10)
        out_tag = '<span class="tag out">Out of stock</span>' if stock == 0 else ""
        mrp_html = f" <s>{fmt_inr(mrp)}</s>" if mrp and mrp > price else ""
        off_pct = round((1 - price / mrp) * 100) if mrp and mrp > price else 0
        off_html = f' <span class="off">{off_pct}% off</span>' if off_pct > 0 else ""
        cards.append(
            f'<a class="pcard" href="/product?id={pid}">'
            f'<div class="img">{out_tag}<img src="{img}" alt="{name}" width="600" height="600" loading="lazy" decoding="async"></div>'
            f'<span class="cat">{cat}</span>'
            f'<h3>{name}</h3>'
            f'<div class="price"><b>{fmt_inr(price)}</b>{mrp_html}{off_html}</div>'
            f'</a>'
        )
    return "\n".join(cards)


pages_written = []

FONTS = (
    '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
    '<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800'
    '&family=Inter:wght@400;600;700&display=swap">\n'
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800'
    '&family=Inter:wght@400;600;700&display=swap" media="print" onload="this.media=\'all\'">\n'
    '<noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800'
    '&family=Inter:wght@400;600;700&display=swap"></noscript>'
)

FAVICONS = (
    '<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">\n'
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any">\n'
    '<link rel="shortcut icon" href="/favicon-96x96.png" type="image/png">\n'
    '<link rel="apple-touch-icon" sizes="96x96" href="/favicon-96x96.png">'
)

LOGO = (
    '<svg viewBox="0 0 40 48" width="30" height="36" aria-hidden="true">'
    '<path d="M5 44V20C5 10 12 4 20 4s15 6 15 16v24" fill="none" stroke="currentColor" stroke-width="3"/>'
    '<circle cx="20" cy="26" r="5" fill="#C7A46A"/></svg>'
)

# Compact & auto-adjustable grid CSS for ecosystem cards + AdSense safe spacing
ECO_CSS = '''<style>
  .eco-wrap {
    padding-top: 36px;
    padding-bottom: 44px;
  }
  .eco-wrap .eco-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 18px;
    align-items: stretch;
  }
  .eco-wrap .eco-card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 14px;
    border-radius: 14px;
    gap: 10px;
  }
  .eco-wrap .eco-media {
    width: 100%;
    aspect-ratio: 16 / 9;
    max-height: 170px;
    border-radius: 10px;
    overflow: hidden;
  }
  .eco-wrap .eco-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .eco-wrap .eco-body h3 {
    font-size: 1.05rem;
    margin: 6px 0 4px;
    line-height: 1.3;
  }
  .eco-wrap .eco-body p {
    font-size: 0.87rem;
    line-height: 1.45;
    margin: 0;
  }
  .eco-wrap .eco-foot {
    padding-top: 8px;
    font-size: 0.82rem;
  }
  /* AdSense safe buffer zone so ecosystem cards never touch ad containers */
  .eco-wrap + .ad,
  .ad + .eco-wrap {
    margin-top: 28px;
  }
</style>'''


def clean_url(path):
    if path == "index.html":
        return f"{SITE}/"
    return f"{SITE}/{re.sub(r'\.html$', '', path)}"


def org_schema(with_contact=False):
    data = {
        "@type": "Organization",
        "name": "LUUMIYA",
        "legalName": SELLER_NAME,
        "url": f"{SITE}/",
        "logo": {"@type": "ImageObject", "url": f"{SITE}/favicon-96x96.png", "width": 96, "height": 96},
        "email": SUPPORT_EMAIL,
        "address": {
            "@type": "PostalAddress",
            "addressLocality": SELLER_CITY,
            "addressRegion": SELLER_STATE,
            "addressCountry": "IN",
        },
    }
    if with_contact:
        data["areaServed"] = "IN"
        data["contactPoint"] = {
            "@type": "ContactPoint",
            "contactType": "customer support",
            "email": SUPPORT_EMAIL,
            "areaServed": "IN",
            "availableLanguage": ["English", "Hindi"],
        }
    return data


def breadcrumb_schema(items):
    return (
        '<script type="application/ld+json">'
        + json.dumps({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": idx + 1, "name": name, "item": item_url}
                for idx, (name, item_url) in enumerate(items)
            ],
        })
        + "</script>"
    )


def webpage_schema(name, url, description, page_type="WebPage"):
    return (
        '<script type="application/ld+json">'
        + json.dumps({
            "@context": "https://schema.org",
            "@type": page_type,
            "name": name,
            "url": url,
            "dateModified": ISO,
            "description": description,
            "publisher": org_schema(),
        })
        + "</script>"
    )


def catalog_itemlist_schema():
    if not ACTIVE_PRODUCTS:
        return ""
    items = []
    for idx, p in enumerate(ACTIVE_PRODUCTS, start=1):
        pid = p.get("id")
        if not pid:
            continue
        items.append({
            "@type": "ListItem",
            "position": idx,
            "url": f"{SITE}/product?id={pid}",
            "name": p.get("name", pid),
        })
    if not items:
        return ""
    return (
        "\n"
        + '<script type="application/ld+json">'
        + json.dumps({
            "@context": "https://schema.org",
            "@type": "ItemList",
            "name": "LUUMIYA Product Catalogue",
            "numberOfItems": len(items),
            "itemListElement": items,
        })
        + "</script>"
    )


def header(nav):
    def link(label, href, key):
        current = ' aria-current="page"' if nav and nav == key else ""
        return f'<a href="{href}" data-nav="{key}"{current}>{label}</a>'

    return f'''<a class="skip" href="#main">Skip to content</a>
<div class="announce"><p>Free shipping on orders above ₹999. 7-day easy returns on garments and footwear.</p></div>
<header class="site-header"><div class="wrap bar">
  <button class="menu-btn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="primaryNav"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 5h16M2 10h16M2 15h16"/></svg></button>
  <a class="brand" href="/" aria-label="LUUMIYA home">{LOGO}<b>LUUMIYA</b></a>
  <nav class="primary" id="primaryNav" aria-label="Main">
    {link("Shop", "/shop", "shop")}{link("Skincare", "/shop?cat=Cosmetics", "cosmetics")}{link("Garments", "/shop?cat=Garments", "garments")}{link("Footwear", "/shop?cat=Footwear", "footwear")}{link("Guides", "/guides", "guides")}{link("About", "/about", "about")}
    <form class="search m-search" action="/shop" role="search"><input name="q" type="search" placeholder="Search products" aria-label="Search products"></form>
  </nav>
  <form class="search" action="/shop" role="search"><input name="q" type="search" placeholder="Search products" aria-label="Search products"></form>
  <a class="hd-link" href="/account">Account</a>
  <a class="hd-link" href="/track">Track</a>
  <a class="bag" href="/cart" aria-label="Shopping bag">Bag <span id="cartCount">0</span></a>
</div></header>'''


def footer():
    eco_links = "".join(
        f'<li><a href="{escape(c["url"])}" target="_blank" rel="noopener">{escape(c["title"])}</a></li>'
        for c in ECOSYSTEM_CARDS
    )
    return f'''<footer class="site-footer"><div class="wrap">
  <div class="fgrid">
    <div><a class="brand" href="/">{LOGO}<b>LUUMIYA</b></a>
      <p class="small" style="margin-top:14px">Skincare, garments and footwear for everyday life. LUUMIYA is a brand of {SELLER_NAME}.</p>
      <ul class="small">
        <li data-cfg-row>Address: <span data-cfg="SELLER_ADDRESS">{SELLER_ADDRESS}</span></li>
        <li data-cfg-row>GSTIN: <span data-cfg="SELLER_GSTIN"></span></li>
        <li data-cfg-row>Phone: <a data-cfg-tel="SELLER_PHONE" href="#"><span data-cfg="SELLER_PHONE"></span></a></li>
        <li data-cfg-row>Email: <a data-cfg-mail="SUPPORT_EMAIL" href="mailto:{SUPPORT_EMAIL}"><span data-cfg="SUPPORT_EMAIL">{SUPPORT_EMAIL}</span></a></li>
      </ul></div>
    <div><h4>Shop</h4><ul>
      <li><a href="/shop">All products</a></li><li><a href="/shop?cat=Cosmetics">Skincare</a></li><li><a href="/shop?cat=Garments">Garments</a></li><li><a href="/shop?cat=Footwear">Footwear</a></li><li><a href="/cart">Shopping bag</a></li></ul></div>
    <div><h4>Help</h4><ul>
      <li><a href="/account">My account and orders</a></li><li><a href="/track">Track your order</a></li><li><a href="/pages/shipping-policy">Shipping policy</a></li><li><a href="/pages/refund-policy">Refunds and returns</a></li><li><a href="/size-guide">Size guide</a></li><li><a href="/faq">FAQ</a></li><li><a href="/pages/contact">Contact us</a></li></ul></div>
    <div><h4>Company</h4><ul>
      <li><a href="/about">About LUUMIYA</a></li><li><a href="/guides">Guides</a></li>{eco_links}<li><a href="/pages/terms">Terms and conditions</a></li><li><a href="/pages/privacy-policy">Privacy policy</a></li><li><a href="/pages/cookie-policy">Cookie policy</a></li><li><a href="/pages/disclaimer">Disclaimer</a></li><li><a href="#" data-consent-reset>Cookie settings</a></li></ul></div>
  </div>
  <div class="legal-line"><span>© 2026 {SELLER_NAME}. All rights reserved. LUUMIYA is a brand of {SELLER_NAME}.</span><span>Prices in INR, inclusive of GST. Pay by UPI, card, netbanking or cash on delivery.</span></div>
</div></footer>'''


AD = '<div class="ad" data-ad hidden><small>Advertisement</small></div>'


def write(
    path,
    title,
    desc,
    body,
    nav="",
    store=False,
    robots=None,
    extra_head="",
    extra_body_attr="",
    canonical=True,
    og_type="website",
    og_image=f"{SITE}/favicon-96x96.png",
    priority="0.8",
    changefreq="monthly",
    with_eco=False,
):
    r = "/"
    scripts = '<script src="/js/consent.js" defer></script>\n'
    scripts += '<script src="/js/config.js" defer></script>'
    if store:
        scripts += '<script src="/js/seed-products.js" defer></script><script src="/js/store.js" defer></script>'
    scripts += '<script src="/js/ui.js" defer></script>'
    if store:
        scripts += '<script src="/js/shop.js" defer></script>'

    url = clean_url(path)
    robots_tag = robots or "index, follow, max-image-preview:large"
    tw_card = "summary_large_image" if ("/images/products/" in og_image or "/eco-" in og_image) else "summary"
    canonical_line = f'<link rel="canonical" href="{url}">' if canonical and not robots else ""
    alt_text = f"LUUMIYA skincare, cotton garments and footwear by {SELLER_NAME}"
    eco_head = f"\n{ECO_CSS}" if with_eco else ""

    html = f'''<!DOCTYPE html>
<html lang="en-IN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="robots" content="{robots_tag}">
<meta name="author" content="{SELLER_NAME}">
{canonical_line}
<meta property="og:locale" content="en_IN">
<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="LUUMIYA">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{og_image}">
<meta property="og:image:alt" content="{alt_text}">
<meta name="twitter:card" content="{tw_card}">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{og_image}">
<meta name="twitter:image:alt" content="{alt_text}">
<meta name="theme-color" content="#2A1634">
{FAVICONS}
{FONTS}
<link rel="preload" as="style" href="/styles/theme.css">
<link rel="stylesheet" href="/styles/theme.css">{eco_head}
{extra_head}
{ADSENSE_META}
</head>
<body data-root="{r}" data-nav="{nav}" {extra_body_attr}>
{header(nav)}
<main id="main">
{body}
</main>
{footer()}
{scripts}
</body>
</html>
'''
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as out:
        out.write(html)
    if not robots and path != "product.html":
        pages_written.append((url, priority, changefreq))


def head(h1, p, crumbs=""):
    return f'<section class="page-head"><div class="wrap">{crumbs}<h1>{h1}</h1><p>{p}</p></div></section>'


import re as _re


def enrich(body):
    """Add heading ids, an 'On this page' list, scrollable table wrappers and a reading time."""
    seen = {}
    items = []

    def _sub(m):
        text = _re.sub(r"<[^>]+>", "", m.group(2))
        slug = _re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
        slug = _re.sub(r"^[0-9]+-", "", slug) or "section"
        n = seen.get(slug, 0)
        seen[slug] = n + 1
        if n:
            slug = slug + "-" + str(n + 1)
        items.append((slug, _re.sub(r"^[0-9]+[.]\s*", "", text)))
        return '<h2 id="' + slug + '"' + m.group(1) + ">" + m.group(2) + "</h2>"

    body = _re.sub(r"<h2([^>]*)>(.*?)</h2>", _sub, body, flags=_re.S)
    body = _re.sub(r"(<table[\s\S]*?</table>)", lambda m: '<div class="tbl-wrap">' + m.group(1) + "</div>", body)
    words = len(_re.sub(r"<[^>]+>", " ", body).split())
    if len(items) >= 4:
        lis = "".join('<li><a href="#' + s + '">' + t + "</a></li>" for s, t in items)
        toc = '<nav class="toc" aria-label="On this page"><strong>On this page</strong><ol>' + lis + "</ol></nav>"
        i = body.index("<h2")
        body = body[:i] + toc + body[i:]
    return body, max(1, round(words / 200))


def legal(path, title, desc, h1, body, intro="", schema_desc=""):
    url = clean_url(path)
    body, mins = enrich(body)
    extra = (
        webpage_schema(f"{title} | LUUMIYA", url, schema_desc or desc)
        + "\n"
        + breadcrumb_schema([("Home", f"{SITE}/"), (title, url)])
    )
    write(
        path,
        f"{title} | LUUMIYA ({SELLER_NAME}, {SELLER_CITY}, {SELLER_STATE})",
        desc,
        head(h1, intro or f"Last updated {TODAY} · {SELLER_NAME} ({SELLER_ADDRESS}) · {mins} min read")
        + f'<section class="section white"><div class="wrap" style="max-width:920px"><article class="prose card">{body}</article></div></section>',
        extra_head=extra,
        priority="0.5",
        changefreq="monthly",
    )


# ---------------------------------------------------------------- storefront shells
cos_n = cat_count("Cosmetics")
gar_n = cat_count("Garments")
foot_n = cat_count("Footwear")

HOME_INLINE_CSS = '''<link rel="preload" as="image" href="/images/products/LM-KURTA-1.jpg" fetchpriority="high">
<style>
  .arches {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    align-items: end;
    height: 360px;
    min-height: 360px;
    contain: strict;
  }
  .arches .arch {
    position: relative;
    overflow: hidden;
    color: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    padding: 18px 14px 20px;
    border-radius: 999px 999px 0 0;
    height: 260px;
    contain: layout style paint;
  }
  .arches .arch:nth-child(1) { height: 300px; }
  .arches .arch:nth-child(2) { height: 360px; }
  .arches .arch:nth-child(3) { height: 260px; }
  .arches .arch img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: 0;
  }
  .arches .arch::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, rgba(20, 8, 28, 0.9) 18%, rgba(20, 8, 28, 0.35) 65%, rgba(20, 8, 28, 0.12) 100%);
    z-index: 1;
  }
  .arches .arch strong,
  .arches .arch span {
    position: relative;
    z-index: 2;
    color: #ffffff !important;
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.65);
    display: block;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  }
  .arches .arch strong {
    font-weight: 700;
    line-height: 1.25;
    height: 1.25em;
    overflow: hidden;
  }
  .arches .arch span {
    font-size: 0.84rem;
    line-height: 1.35;
    height: 1.35em;
    min-width: 84px;
    white-space: nowrap;
    overflow: hidden;
  }
  .story .frame {
    position: relative;
    overflow: hidden;
  }
  .story .frame img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  @media (max-width: 1020px) {
    .arches { height: 320px; min-height: 320px; }
    .arches .arch:nth-child(1) { height: 268px; }
    .arches .arch:nth-child(2) { height: 320px; }
    .arches .arch:nth-child(3) { height: 232px; }
  }
  @media (max-width: 620px) {
    .arches { height: 260px; min-height: 260px; gap: 8px; }
    .arches .arch { padding: 14px 8px 14px; }
    .arches .arch:nth-child(1) { height: 220px; }
    .arches .arch:nth-child(2) { height: 260px; }
    .arches .arch:nth-child(3) { height: 190px; }
    .arches .arch strong { font-size: 0.92rem; }
    .arches .arch span { font-size: 0.74rem; min-width: 72px; }
  }
</style>'''

write(
    "index.html",
    "LUUMIYA | Skincare, Cotton Garments & Footwear in India",
    f"Shop LUUMIYA skincare, breathable cotton garments and everyday footwear by {SELLER_NAME} ({SELLER_ADDRESS}). GST-inclusive prices, COD and order tracking across India.",
    f'''<section class="hero"><div class="wrap hero-in">
  <div><h1>Soft light for everyday life.</h1>
    <p class="lead">LUUMIYA brings together skincare, cotton clothing and comfortable footwear, with honest prices that already include GST.</p>
    <div class="cta"><a class="btn gold" href="/shop">Shop the collection</a><a class="btn light" href="/guides">Read our guides</a></div></div>
  <div class="arches" role="region" aria-label="Shop by category">
    <a class="arch" href="/shop?cat=Cosmetics">
      <img src="/images/products/LM-GLOW-1.jpg" alt="LUUMIYA daily skincare collection" width="800" height="1000" loading="eager" decoding="async">
      <strong>Skincare</strong><span data-count="Cosmetics">{cos_n} products</span>
    </a>
    <a class="arch" href="/shop?cat=Garments">
      <img src="/images/products/LM-KURTA-1.jpg" alt="LUUMIYA breathable cotton garments" width="800" height="1000" loading="eager" fetchpriority="high" decoding="async">
      <strong>Garments</strong><span data-count="Garments">{gar_n} products</span>
    </a>
    <a class="arch" href="/shop?cat=Footwear">
      <img src="/images/products/LM-SLIDE-1.jpg" alt="LUUMIYA everyday comfortable footwear" width="800" height="1000" loading="eager" decoding="async">
      <strong>Footwear</strong><span data-count="Footwear">{foot_n} products</span>
    </a>
  </div></div></section>
<section class="section"><div class="wrap">
  <div class="sec-head"><div><h2>Featured this season</h2><p>A short edit of what customers reach for first.</p></div><a class="btn ghost sm" href="/shop">View all products</a></div>
  <div class="grid" id="featured">{render_featured_fallback()}</div></div></section>
<section class="section tight"><div class="wrap"><div class="values">
  <div><h3 class="val-h">Prices include GST</h3><p>The price you see is the price you pay for the product. Shipping is shown before you confirm.</p></div>
  <div><h3 class="val-h">Easy returns</h3><p>Return garments and footwear within 7 days of delivery if unused, with tags and unboxing video proof.</p></div>
  <div><h3 class="val-h">Track every order</h3><p>Use your order ID and mobile number to follow your parcel from our shelf to your door.</p></div>
  <div><h3 class="val-h">Cash on delivery</h3><p>Prefer to pay at the door? Cash on delivery is available on eligible orders.</p></div></div></div></section>
<section class="section white"><div class="wrap story">
  <div class="frame"><img src="/images/products/LM-VC30-1.jpg" alt="LUUMIYA Vitamin C skincare bottle by {SELLER_NAME}" width="800" height="1000" loading="lazy" decoding="async"></div>
  <div><h2>Why we named it LUUMIYA</h2>
    <p>The name is built around light. We wanted a small brand that feels calm and clear: clean labels on skincare, breathable cotton on the hanger and shoes that are easy to live in.</p>
    <p>LUUMIYA is run by {SELLER_NAME} from {SELLER_CITY}, {SELLER_STATE}. We list the material, the size and the country of origin on every product page, because you should know what you are buying before you pay.</p>
    <a class="btn ghost" href="/about">Read our story</a></div></div></section>
<section class="section"><div class="wrap">
  <div class="sec-head"><div><h2>From the LUUMIYA guides</h2><p>Practical advice on skin, fit and care, written for Indian weather and wardrobes.</p></div><a class="btn ghost sm" href="/guides">All guides</a></div>
  <div class="guide-grid">
    <a class="gcard" href="/guides/skincare-routine-indian-climate"><h3>A simple skincare routine for Indian weather</h3><p>Four steps that work in humid summers and dry winters.</p></a>
    <a class="gcard" href="/guides/choosing-kurta-fit-and-fabric"><h3>How to choose a kurta: fit, fabric and care</h3><p>Read the label, measure yourself and keep cotton soft for years.</p></a>
    <a class="gcard" href="/guides/sneaker-fit-and-care"><h3>Getting the right sneaker fit</h3><p>When to measure, what to check and how to clean EVA soles.</p></a></div></div></section>
{ecosystem_section()}
{AD}''',
    nav="home",
    store=True,
    with_eco=True,
    extra_body_attr='data-page="home"',
    og_image=f"{SITE}/images/products/LM-VC30-1.jpg",
    priority="1.0",
    changefreq="daily",
    extra_head=HOME_INLINE_CSS
    + "\n"
    + '<script type="application/ld+json">'
    + json.dumps({"@context": "https://schema.org", **org_schema(with_contact=True)})
    + "</script>\n"
    + '<script type="application/ld+json">'
    + json.dumps({
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": "LUUMIYA",
        "url": f"{SITE}/",
        "potentialAction": {
            "@type": "SearchAction",
            "target": f"{SITE}/shop?q={{search_term_string}}",
            "query-input": "required name=search_term_string",
        },
    })
    + "</script>",
)

write(
    "shop.html",
    "Shop Skincare, Cotton Garments & Footwear | LUUMIYA",
    f"Browse LUUMIYA skincare, breathable cotton garments and everyday footwear by {SELLER_NAME} ({SELLER_CITY}, {SELLER_STATE}). Filter by category, sort by price and order with GST-inclusive pricing and COD across India.",
    f'''<section class="page-head"><div class="wrap"><p class="crumbs"><a href="/">Home</a> / Shop</p><h1 id="shopTitle">All products</h1><p id="shopIntro">Skincare, garments and footwear from LUUMIYA, priced in rupees with GST included.</p></div></section>
<section class="section tight"><div class="wrap">
  <div class="toolbar"><div class="chips" id="chips" role="group" aria-label="Category"></div>
    <div class="chips" style="align-items:center"><label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="inStock" style="width:auto"> In stock only</label>
      <label class="sr" for="q" style="position:absolute;left:-999px">Search</label><input id="q" type="search" placeholder="Search" style="width:170px;padding:9px 12px">
      <label for="sort" style="position:absolute;left:-999px">Sort by</label><select id="sort"><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="discount">Biggest discount</option></select></div></div>
  <p class="small muted" id="resultCount" aria-live="polite"></p>
  <div class="grid" id="grid"><div class="loading" style="grid-column:1/-1">Loading products…</div></div></div></section>
{ecosystem_section()}
{AD}''',
    nav="shop",
    store=True,
    with_eco=True,
    extra_body_attr='data-page="shop"',
    og_image=f"{SITE}/images/products/LM-VC30-1.jpg",
    priority="0.9",
    changefreq="daily",
    extra_head=webpage_schema(
        "Shop Skincare, Cotton Garments and Footwear",
        f"{SITE}/shop",
        "Browse LUUMIYA skincare, cotton garments and everyday footwear priced in INR inclusive of GST.",
        "CollectionPage",
    )
    + catalog_itemlist_schema()
    + "\n"
    + breadcrumb_schema([("Home", f"{SITE}/"), ("Shop", f"{SITE}/shop")]),
)

write(
    "product.html",
    "Product Details | LUUMIYA",
    f"Explore LUUMIYA skincare, cotton garments and everyday footwear details, sizes, GST-inclusive prices, 7-day returns and pan-India delivery by {SELLER_NAME} ({SELLER_CITY}, {SELLER_STATE}).",
    '<div class="wrap"><div class="pdp" id="pdp"><div class="loading" style="grid-column:1/-1">Loading product…</div></div>'
    '<section id="related" hidden style="padding-bottom:64px"><h2>You may also like</h2><div class="grid" id="relGrid"></div></section></div>',
    nav="shop",
    store=True,
    extra_body_attr='data-page="product"',
    og_type="product",
    og_image=f"{SITE}/images/products/LM-VC30-1.jpg",
    extra_head=breadcrumb_schema([("Home", f"{SITE}/"), ("Shop", f"{SITE}/shop"), ("Product", f"{SITE}/product")]),
)

write(
    "cart.html",
    "Your Bag | LUUMIYA",
    "Review the items in your LUUMIYA shopping bag.",
    '<section class="page-head"><div class="wrap"><h1>Your bag</h1></div></section><div class="wrap" id="cartBody"><div class="loading">Loading…</div></div>',
    nav="",
    store=True,
    robots="noindex,follow",
    extra_body_attr='data-page="cart" data-noconsent',
)

write(
    "checkout.html",
    "Checkout | LUUMIYA",
    "Secure checkout for your LUUMIYA order.",
    '<section class="page-head"><div class="wrap"><h1>Checkout</h1></div></section><div class="wrap" id="checkoutBody"><div class="loading">Loading…</div></div>',
    nav="",
    store=True,
    robots="noindex,nofollow",
    extra_body_attr='data-page="checkout" data-noconsent',
)

write(
    "track.html",
    "Track Your Order | LUUMIYA",
    f"Track your LUUMIYA parcel status, courier name and shipment updates across India using your order ID and 10-digit mobile number ({SELLER_NAME}, {SELLER_CITY}, {SELLER_STATE}).",
    '''<section class="page-head"><div class="wrap"><h1>Track your order</h1><p>Enter the order ID from your confirmation and the mobile number you used at checkout.</p></div></section>
<div class="wrap" style="padding:32px 20px 72px;max-width:760px"><form class="panel" id="trackForm"><div class="form-grid">
<label class="f">Order ID<input id="tid" name="id" placeholder="e.g. LM261202-4821" required></label>
<label class="f">Mobile number<input name="mobile" inputmode="numeric" maxlength="10" placeholder="10-digit number" required></label></div>
<p style="margin:16px 0 0"><button class="btn" type="submit">Track order</button></p></form><div id="trackResult" style="margin-top:20px" aria-live="polite"></div></div>''',
    nav="",
    store=True,
    extra_body_attr='data-page="track" data-noconsent',
    priority="0.7",
    extra_head=webpage_schema("Track Your Order", f"{SITE}/track", "Track LUUMIYA orders using your order ID and mobile number.")
    + "\n"
    + breadcrumb_schema([("Home", f"{SITE}/"), ("Track Order", f"{SITE}/track")]),
)

write(
    "account.html",
    "My Account | LUUMIYA",
    "Sign in to see your LUUMIYA orders and tracking.",
    '<section class="page-head"><div class="wrap"><h1>My account</h1><p>Your orders and delivery tracking in one place.</p></div></section><div class="wrap" style="padding:24px 20px 72px;max-width:820px" id="accountBody"><div class="loading">Loading…</div></div>',
    nav="",
    store=True,
    robots="noindex,nofollow",
    extra_body_attr='data-page="account" data-noconsent',
)

write(
    "pages/contact.html",
    f"Contact Us | LUUMIYA ({SELLER_NAME}, {SELLER_CITY}, {SELLER_STATE})",
    f"Contact LUUMIYA ({SELLER_NAME}, {SELLER_CITY}, {SELLER_STATE}) for order support, returns, product questions or business enquiries. Email {SUPPORT_EMAIL} — replies within 1 to 2 business days.",
    head("Contact us", "Questions about an order, a product or a return? Send us a message and we will reply within one to two business days.")
    + f'''<div class="wrap two" style="padding-bottom:72px"><form class="panel" id="contactForm" novalidate>
<div class="form-grid"><label class="f">Your name<input name="name" required autocomplete="name"></label><label class="f">Email<input name="email" type="email" required autocomplete="email"></label>
<label class="f">Phone (optional)<input name="phone" inputmode="tel" autocomplete="tel"></label><label class="f">Order ID (optional)<input name="orderId"></label>
<label class="f full">How can we help?<textarea name="message" required></textarea></label>
<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true"></div>
<p id="contactMsg" class="err" role="status" style="margin-top:12px"></p><p style="margin:12px 0 0"><button class="btn gold" type="submit">Send message</button></p></form>
<aside><div class="panel"><h3>Customer support</h3><p class="small muted">Monday to Saturday, 10:00 AM to 6:00 PM IST. Closed on Sundays and national holidays.</p>
<p>Email: <a data-cfg-mail="SUPPORT_EMAIL" href="mailto:{SUPPORT_EMAIL}"><span data-cfg="SUPPORT_EMAIL">{SUPPORT_EMAIL}</span></a></p>
<p data-cfg-row>Phone: <a data-cfg-tel="SELLER_PHONE" href="#"><span data-cfg="SELLER_PHONE"></span></a></p>
<p>Registered business: {SELLER_NAME}<br><span data-cfg="SELLER_ADDRESS">{SELLER_ADDRESS}</span></p></div>
<div class="panel"><h3>Grievance officer</h3><p class="small muted">As required under the Consumer Protection (E-Commerce) Rules, 2020 and the Information Technology Act, 2000.</p>
<p>Name: <span data-cfg="GRIEVANCE_OFFICER">{GRIEVANCE_OFFICER}</span><br>Email: <a data-cfg-mail="GRIEVANCE_EMAIL" href="mailto:{SUPPORT_EMAIL}"><span data-cfg="GRIEVANCE_EMAIL">{SUPPORT_EMAIL}</span></a></p>
<p class="small muted">We acknowledge complaints within 48 hours and resolve them within one month of receipt.</p></div></aside></div>''',
    nav="",
    store=True,
    extra_body_attr='data-page="contact"',
    priority="0.7",
    extra_head='<script type="application/ld+json">'
    + json.dumps({
        "@context": "https://schema.org",
        "@type": "ContactPage",
        "name": "Contact LUUMIYA",
        "url": f"{SITE}/pages/contact",
        "mainEntity": org_schema(with_contact=True),
    })
    + "</script>\n"
    + breadcrumb_schema([("Home", f"{SITE}/"), ("Contact Us", f"{SITE}/pages/contact")]),
)

# ---------------------------------------------------------------- content pages
write(
    "about.html",
    f"About LUUMIYA | {SELLER_NAME}, {SELLER_CITY}, {SELLER_STATE}",
    f"LUUMIYA is a skincare, garments and footwear brand from {SELLER_NAME} in {SELLER_ADDRESS}. Learn how we choose products, price them and look after customers.",
    head("About LUUMIYA", f"A small brand from {SELLER_CITY}, {SELLER_STATE}, built around clear labels, honest pricing and good service.")
    + f'''<section class="section white"><div class="wrap" style="max-width:920px"><article class="prose card">
<h2>Who we are</h2>
<p>LUUMIYA is a brand of <strong>{SELLER_NAME}</strong>, a business based in {SELLER_ADDRESS}. We sell three kinds of everyday products: skincare, cotton garments and footwear. Our online store at luumiya.com ships across India.</p>
<h2>What we care about</h2>
<h3>Clear information</h3><p>Every product page lists its material or key ingredients, size options, net quantity, country of origin and who markets it. If something is not suitable for returns, we say so before you pay.</p>
<h3>Honest pricing</h3><p>Prices are shown in rupees and include GST. We show the MRP next to our selling price so you can see the saving. Shipping is calculated at checkout and is free on orders above ₹999.</p>
<h3>Service you can reach</h3><p>You can track every order with your order ID and mobile number, and you can reach a real person at our support email on working days. Read how we handle <a href="/pages/refund-policy">returns and refunds</a> and <a href="/pages/shipping-policy">shipping</a>.</p>
<h2>How we choose products</h2>
<p>We start with daily use. Skincare should be simple to follow and gentle to begin with. Clothing should be breathable and hold its shape after many washes. Footwear should be light enough to wear all day. Before a product goes live, we write its description from the product itself, not from marketing copy.</p>
<h2>Learn more</h2>
<p>Our <a href="/guides">guides</a> explain skincare routines, kurta fit and sneaker care. If you need help choosing a size, start with the <a href="/size-guide">size guide</a>. For anything else, <a href="/pages/contact">contact us</a>.</p>
<div class="callout"><strong>Business details.</strong> {SELLER_NAME}, {SELLER_ADDRESS}. Email <a data-cfg-mail="SUPPORT_EMAIL" href="mailto:{SUPPORT_EMAIL}"><span data-cfg="SUPPORT_EMAIL">{SUPPORT_EMAIL}</span></a>.</div>
</article></div></section>{AD}''',
    nav="about",
    store=False,
    priority="0.8",
    extra_head=webpage_schema(
        "About LUUMIYA",
        f"{SITE}/about",
        f"About LUUMIYA, a skincare, garments and footwear brand by {SELLER_NAME} in {SELLER_ADDRESS}.",
        "AboutPage",
    )
    + "\n"
    + breadcrumb_schema([("Home", f"{SITE}/"), ("About", f"{SITE}/about")]),
)

faqs = [
    (
        "How do I place an order?",
        "Open a product, choose your size and colour if shown, and select Add to bag. Then go to your bag, review the items and continue to checkout. Enter your delivery address, choose a payment method and place the order.",
    ),
    (
        "Which payment methods do you accept?",
        "We accept cash on delivery on eligible orders. Online payment by UPI, cards, netbanking and wallets is available through Razorpay when enabled at checkout. We never see or store your card details.",
    ),
    (
        "Is GST included in the price?",
        "Yes. All prices on LUUMIYA include GST. Your invoice shows the taxable value and tax split. If you have a business GSTIN, enter it at checkout so that we can mention it on your tax invoice.",
    ),
    (
        "How much does shipping cost and how long does it take?",
        "Shipping is free on orders above ₹999 and ₹49 below that. We dispatch within 1 to 3 business days and delivery usually takes 3 to 7 business days, depending on your pincode. See the <a href='/pages/shipping-policy'>Shipping Policy</a>.",
    ),
    (
        "How can I track my order?",
        "Go to <a href='/track'>Track order</a> and enter your order ID and the mobile number you used at checkout. Once the parcel ships, the courier name and tracking number appear there.",
    ),
    (
        "Can I cancel my order?",
        "You can cancel before the order is dispatched by emailing us with your order ID as soon as possible. Once dispatched, if delivery is refused or returned, refunds are processed only after the parcel returns to us and after deducting both-way shipping charges.",
    ),
    (
        "What is your return policy?",
        f"Returns and refunds are accepted <strong>only after</strong> you send proper, uncut unboxing video proof by email to <a href='mailto:{SUPPORT_EMAIL}'>{SUPPORT_EMAIL}</a>, followed by team review and approval. Garments and footwear can be requested within 7 days of delivery if unused, unwashed and with original tags. Opened skincare products cannot be returned for hygiene reasons unless received damaged, defective or incorrect with valid unboxing video proof. Full details are in our <a href='/pages/refund-policy'>Refund and Returns Policy</a>.",
    ),
    (
        "When will I get my refund?",
        "Approved refunds are processed <strong>only after</strong> unboxing video review, physical product inspection and formal approval, and <strong>after deducting applicable shipping charges</strong>. Prepaid refunds go back to the original payment method within 5 to 7 business days after final approval; cash on delivery orders are refunded by UPI or bank transfer.",
    ),
    (
        "I received a damaged or wrong item. What should I do?",
        f"Record a continuous, uncut unboxing video before opening the outer parcel and email it with your order ID within 48 hours of delivery to <a href='mailto:{SUPPORT_EMAIL}'>{SUPPORT_EMAIL}</a>. Once reviewed and approved by our team, we will process a replacement or refund.",
    ),
    (
        "How do I choose my size?",
        "Use our <a href='/size-guide'>size guide</a> and compare it with a garment that fits you well. If you are between sizes, choose the larger one for a relaxed fit. Exchanges for size are accepted within the 7-day return window subject to unboxing video proof and inspection.",
    ),
    (
        "Is my skincare suitable for sensitive skin?",
        "Everyone's skin is different. Please read the ingredient list and do a patch test on your inner forearm for 24 hours before first use. Stop using a product if you notice irritation, and speak to a doctor if it continues.",
    ),
    (
        "Do you deliver across India?",
        "We deliver to most pincodes in India through our courier partners. If your pincode is not serviceable, we will contact you to arrange a refund or an alternative.",
    ),
    (
        "How do I contact you?",
        f"Use the form on our <a href='/pages/contact'>Contact page</a> or email <a href='mailto:{SUPPORT_EMAIL}'>{SUPPORT_EMAIL}</a>. We reply within one to two business days, Monday to Saturday.",
    ),
]

faq_jsonld = (
    '<script type="application/ld+json">'
    + json.dumps({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub(r"<[^>]+>", "", a)}}
            for q, a in faqs
        ],
    })
    + "</script>"
)

write(
    "faq.html",
    "Frequently Asked Questions | LUUMIYA",
    "Answers about ordering, GST, payments, shipping time, mandatory unboxing video returns, refunds, sizing and tracking at LUUMIYA.",
    head("Frequently asked questions", "Quick answers about orders, delivery, returns and products.")
    + '<section class="section white"><div class="wrap" style="max-width:920px"><article class="prose card faq">'
    + "".join(f"<details><summary>{q}</summary><p>{a}</p></details>" for q, a in faqs)
    + '<p style="margin-top:24px">Still stuck? <a href="/pages/contact">Contact us</a> and we will help.</p></article></div></section>'
    + AD,
    nav="",
    store=False,
    priority="0.7",
    extra_head=faq_jsonld + "\n" + breadcrumb_schema([("Home", f"{SITE}/"), ("FAQ", f"{SITE}/faq")]),
)

write(
    "size-guide.html",
    "Size Guide for Cotton Garments & Footwear | LUUMIYA",
    "Find your exact fit with LUUMIYA's size guide for tees, cotton kurtas and UK/India footwear sizes. Includes step-by-step measurement tips and 7-day size exchange details.",
    head("Size guide", "Use these charts as a starting point. For the most accurate fit, compare with a garment or shoe that you already own and like.")
    + f'''<section class="section white"><div class="wrap" style="max-width:920px"><article class="prose card">
<h2>How to measure</h2>
<ul><li><strong>Chest:</strong> Measure around the fullest part of your chest, under the arms, keeping the tape level.</li><li><strong>Length:</strong> Measure from the highest point of the shoulder down to where you want the hem to fall.</li><li><strong>Foot:</strong> Stand on a sheet of paper, mark the heel and the longest toe, and measure the distance in centimetres. Measure in the evening, when feet are slightly larger.</li></ul>
<h2>Tees and kurtas (body chest, inches)</h2>
<table><thead><tr><th>Size</th><th>Chest to fit</th><th>Typical garment chest, relaxed fit</th></tr></thead><tbody>
<tr><td>S</td><td>35-37</td><td>40-41</td></tr><tr><td>M</td><td>38-40</td><td>42-43</td></tr><tr><td>L</td><td>41-43</td><td>44-45</td></tr><tr><td>XL</td><td>44-46</td><td>46-47</td></tr></tbody></table>
<p class="small muted">Oversized and relaxed styles are cut wider than your body measurement. If you want a closer fit, go one size down.</p>
<h2>Footwear (UK/India)</h2>
<table><thead><tr><th>UK/India size</th><th>Foot length (cm, approx.)</th></tr></thead><tbody>
<tr><td>6</td><td>24.1</td></tr><tr><td>7</td><td>25.0</td></tr><tr><td>8</td><td>25.9</td></tr><tr><td>9</td><td>26.7</td></tr><tr><td>10</td><td>27.6</td></tr></tbody></table>
<p class="small muted">Leave about 1 cm between your longest toe and the end of the shoe. Between two sizes? Choose the larger one.</p>
<div class="callout">Sizes can vary slightly between styles. Any product-specific measurements appear on its product page. If a size does not work, you can exchange it within 7 days. See the <a href="/pages/refund-policy">returns policy</a>.</div>
</article></div></section>{AD}''',
    nav="",
    store=False,
    og_image=f"{SITE}/images/products/LM-KURTA-1.jpg",
    priority="0.7",
    extra_head=webpage_schema(
        "Size Guide for Cotton Garments and Footwear",
        f"{SITE}/size-guide",
        "Measurement instructions and size charts for LUUMIYA cotton garments and UK/India footwear.",
    )
    + "\n"
    + breadcrumb_schema([("Home", f"{SITE}/"), ("Size Guide", f"{SITE}/size-guide")]),
)

# ---------------------------------------------------------------- guides
guides = [
    (
        "skincare-routine-indian-climate",
        "A Simple Skincare Routine for Indian Weather",
        "A four-step skincare routine that adapts to humid Indian summers, monsoon and dry winters—covering gentle cleansing, Vitamin C/niacinamide serums, gel moisturisers, SPF and patch testing.",
        "Four steps that work in humid summers and dry winters.",
        "LM-VC30-1.jpg",
        f'''
<p>India does not have one skin-care climate. A student in Chennai, an office worker in Delhi and a farmer's family in Himachal all deal with different air, water and sun. Coastal humidity makes skin oily and prone to clogged pores, while north Indian winters pull moisture out of the skin barrier. A good routine does not need ten products. Four steps, repeated every day and adjusted a little for the season, cover most needs for most people.</p>
<div class="keybox"><h3>In short</h3><ul>
<li><strong>Morning:</strong> gentle cleanse, treatment serum, light moisturiser, sunscreen.</li>
<li><strong>Evening:</strong> cleanse again (twice if you wore sunscreen or make-up), then moisturise.</li>
<li><strong>Season changes the texture, not the steps:</strong> gel in humid months, cream in dry months.</li>
<li><strong>One new product at a time,</strong> with a patch test and at least a week between additions.</li></ul></div>

<h2>How your local climate changes your skin</h2>
<p>Before choosing products, notice what your skin does in your own city and season. The table below is a starting point, not a diagnosis. Your skin type, age, diet, sleep and water quality all matter too.</p>
<table><caption>Seasonal skin behaviour and routine adjustments across India</caption>
<thead><tr><th>Climate</th><th>What skin tends to do</th><th>What to adjust</th></tr></thead><tbody>
<tr><td>Humid coastal (Mumbai, Chennai, Kolkata)</td><td>Extra oil and sweat, clogged pores, shine by afternoon</td><td>Gel moisturiser, light serum, cleanse after sweating</td></tr>
<tr><td>Monsoon</td><td>Oily T-zone with dull or tight cheeks, fungal-prone areas under damp clothes</td><td>Keep the routine short, dry skin well, avoid heavy creams</td></tr>
<tr><td>North Indian winter (Delhi, Punjab, Haryana)</td><td>Dryness, flaking, tightness after washing</td><td>Richer cream, lukewarm water, moisturise on damp skin</td></tr>
<tr><td>Hot, dry summer (Rajasthan, central India)</td><td>Dehydrated but oily skin, strong sun exposure</td><td>Light hydration, generous sunscreen, reapply outdoors</td></tr>
<tr><td>Air-conditioned offices</td><td>Surface dehydration despite no visible dryness</td><td>Moisturise twice a day, keep water within reach</td></tr></tbody></table>

<h2>Step 1: Cleanse gently</h2>
<p>Wash your face morning and night with a mild cleanser and lukewarm water. Hot water and hard scrubbing remove the natural oils that protect skin and leave it tight and sensitive. Use your fingertips for about thirty seconds, rinse well and pat dry with a clean towel instead of rubbing. If you wear sunscreen, make-up or have been sweating heavily, cleanse a second time in the evening so that nothing stays on the skin overnight.</p>

<h2>Step 2: Add one treatment serum</h2>
<p>A serum is where you target a specific concern. Most people start with one active ingredient in the morning. Apply two or three drops to clean, slightly damp skin, press it in and wait a minute before the next step. Introduce only one new active at a time and wait at least a week before adding another, so you can tell what suits you and what does not.</p>
<table><caption>Common ingredients and how they are usually used</caption>
<thead><tr><th>Ingredient</th><th>Commonly used for</th><th>Best time</th><th>Keep in mind</th></tr></thead><tbody>
<tr><td>Vitamin C</td><td>An even-looking tone, fresher complexion</td><td>Morning, before sunscreen</td><td>Store away from heat and light. Start every second day if skin stings.</td></tr>
<tr><td>Niacinamide</td><td>Balancing oil, supporting the skin barrier</td><td>Morning or evening</td><td>Higher strengths are not always better. Build up slowly.</td></tr>
<tr><td>Glycerin</td><td>Drawing water into the surface of the skin</td><td>Morning and evening</td><td>Works best on slightly damp skin.</td></tr>
<tr><td>Aloe vera</td><td>Soothing, cooling hydration after sun or shaving</td><td>Anytime</td><td>Check the ingredient list if you have known plant allergies.</td></tr></tbody></table>

<h2>Step 3: Moisturise, even if you are oily</h2>
<p>Oily skin still needs water. When a moisturiser is skipped, skin can feel tight and some people notice more oil as a result. In humid months, choose a light gel texture that absorbs quickly. In winter, move to a richer cream and apply it within a minute or two of washing, while the skin is still damp. A lightweight aloe-based gel can also be used after time in the sun.</p>

<h2>Step 4: Wear sunscreen every day</h2>
<p>Sunscreen is the single most useful step for long-term skin health, and it matters on cloudy days and indoors near windows too. Use a broad-spectrum product of SPF 30 or higher, apply it as the last step of your morning routine, and reapply every two to three hours when you are outdoors. Remember the ears, neck and the back of your hands.</p>

<h2>A simple morning and evening plan</h2>
<table><caption>Daily routine at a glance</caption>
<thead><tr><th>Step</th><th>Morning</th><th>Evening</th></tr></thead><tbody>
<tr><td>1. Cleanse</td><td>Mild cleanser, lukewarm water</td><td>Cleanse once, twice if you wore sunscreen or make-up</td></tr>
<tr><td>2. Treat</td><td>Vitamin C or niacinamide serum</td><td>Optional. Skip it if skin feels sensitive.</td></tr>
<tr><td>3. Moisturise</td><td>Gel in summer, cream in winter</td><td>Slightly richer layer if skin feels dry</td></tr>
<tr><td>4. Protect</td><td>Broad-spectrum SPF 30 or higher</td><td>Not needed indoors at night</td></tr></tbody></table>
<p>Apply products from the thinnest texture to the thickest: cleanser, serum, moisturiser, then sunscreen. Give each layer a short moment to settle.</p>

<h2>How to patch test a new product</h2>
<ol class="steps">
<li><strong>Choose a small area.</strong> The inner forearm or the skin behind the ear works well.</li>
<li><strong>Apply a small amount</strong> of the product and leave it on without covering it.</li>
<li><strong>Wait 24 hours.</strong> Do not wash the area during that time if you can avoid it.</li>
<li><strong>Check the result.</strong> Redness, itching, swelling or burning means you should rinse off and not use the product on your face.</li></ol>

<h2>Common mistakes to avoid</h2>
<table><caption>Easy habits to fix</caption>
<thead><tr><th>Mistake</th><th>Why it causes trouble</th><th>Try this instead</th></tr></thead><tbody>
<tr><td>Starting three new products together</td><td>If skin reacts, you cannot tell which one caused it</td><td>Add one product, wait a week</td></tr>
<tr><td>Washing with hot water</td><td>Strips oil and weakens the skin barrier</td><td>Lukewarm water</td></tr>
<tr><td>Skipping sunscreen indoors</td><td>Daylight through windows still reaches skin</td><td>Apply it every morning</td></tr>
<tr><td>Over-scrubbing</td><td>Causes irritation and redness</td><td>Gentle fingertips, soft towel</td></tr>
<tr><td>Copying a friend's routine</td><td>Skin types and climates differ</td><td>Build your own around your skin</td></tr></tbody></table>

<h2>When to see a dermatologist</h2>
<p>Consult a qualified doctor if you have persistent or painful acne, rashes that do not settle, sudden pigmentation, skin that bleeds or itches constantly, or if a product leads to swelling or breathing trouble. Stop using the product immediately in that case. A simple routine supports healthy-looking skin, but it is not a substitute for medical care.</p>
<div class="callout"><strong>Note.</strong> This guide is general information, not medical advice. Cosmetic products are not intended to diagnose, treat or cure any condition, and results vary from person to person.</div>
<p>Ready to build your routine? Browse our <a href="/shop?cat=Cosmetics">skincare range</a>, read the ingredient list and net quantity on each product page, and see our <a href="/pages/disclaimer">Disclaimer</a> for safe-use guidance.</p>''',
    ),
    (
        "choosing-kurta-fit-and-fabric",
        "How to Choose a Kurta: Fit, Fabric and Care",
        "Learn how to pick a kurta that fits, what cotton weight (GSM) and weave mean, how to measure chest and length at home, and how to wash cotton clothing so it stays soft.",
        "Read the label, measure yourself and keep cotton soft for years.",
        "LM-KURTA-1.jpg",
        f'''
<p>A good kurta should feel comfortable from the first wear and stay that way after months of washing. Two things decide that: the fabric it is made from and how it is cut. Most disappointments with online clothing come from guessing at one of the two. This guide shows you how to read a product page like a tailor, measure yourself in five minutes, and look after cotton so that it keeps its shape and softness.</p>
<div class="keybox"><h3>In short</h3><ul>
<li><strong>Fabric:</strong> 100% cotton breathes best in Indian summers but can shrink slightly, so read the care label.</li>
<li><strong>Fit:</strong> relaxed cuts forgive small measurement errors, tailored cuts do not.</li>
<li><strong>Measure first:</strong> chest and length, compared with the garment chart, beat guessing your usual size.</li>
<li><strong>Care:</strong> cold wash, dry in shade and iron slightly damp.</li></ul></div>

<h2>Start with the fabric</h2>
<p>Cotton absorbs sweat and lets air pass through, which is why it remains the practical choice for the Indian climate. Look at the fibre content on the label. A garment marked 100% cotton behaves differently from a cotton blend: it breathes better and feels softer, but may shrink and crease more. Blends with polyester resist wrinkles, though they hold heat.</p>
<table><caption>Common kurta fabrics compared</caption>
<thead><tr><th>Fabric</th><th>How it feels</th><th>Best season</th><th>Care notes</th></tr></thead><tbody>
<tr><td>Cotton poplin</td><td>Smooth, crisp, lightweight</td><td>Summer, humid weather</td><td>Iron while slightly damp. Mild shrinkage possible.</td></tr>
<tr><td>Cambric or voile</td><td>Very fine and airy</td><td>Peak summer</td><td>Gentle wash. Handle with care when wet.</td></tr>
<tr><td>Khadi or handloom</td><td>Textured, breathable, softens with use</td><td>All seasons</td><td>Wash dark shades separately for the first few washes.</td></tr>
<tr><td>Linen-cotton blend</td><td>Relaxed, naturally crinkled</td><td>Summer</td><td>Do not over-iron. Slight creasing is part of the look.</td></tr>
<tr><td>Polycotton</td><td>Smooth, holds creases less</td><td>Travel, long days</td><td>Dries quickly. Can feel warm in heat.</td></tr></tbody></table>

<h2>Understand GSM</h2>
<p>For tees and casual kurtas, fabric weight is written as GSM, grams per square metre. A higher number means a thicker fabric, which suits layering and holds shape, while a lower number feels airier.</p>
<table><caption>Fabric weight guide</caption>
<thead><tr><th>GSM range</th><th>Feel</th><th>Suits</th></tr></thead><tbody>
<tr><td>120 to 160</td><td>Very light, almost see-through in pale shades</td><td>Peak summer, innerwear layers</td></tr>
<tr><td>160 to 200</td><td>Light and breathable</td><td>Everyday kurtas and tees</td></tr>
<tr><td>200 to 260</td><td>Structured, heavier, holds its shape</td><td>Cooler weather, oversized styles</td></tr></tbody></table>

<h2>Choose the fit you actually want</h2>
<p>Fit describes how much room a garment leaves around your body. Relaxed fits are cut wider through the chest and sleeves, so they sit away from the skin and suit warm weather. Regular fits follow the body with comfortable ease. Tailored fits sit close and show every measurement difference.</p>
<table><caption>Fit styles and how to size them</caption>
<thead><tr><th>Fit</th><th>How it looks</th><th>If you are between sizes</th></tr></thead><tbody>
<tr><td>Relaxed</td><td>Loose, flowing, extra ease in chest and sleeve</td><td>Usually go one size down</td></tr>
<tr><td>Regular</td><td>Straight with moderate ease</td><td>Pick the size that matches your chest</td></tr>
<tr><td>Tailored</td><td>Close to the body, defined shoulder</td><td>Go one size up</td></tr></tbody></table>

<h2>Measure before you buy</h2>
<ol class="steps">
<li><strong>Chest.</strong> Wrap a soft tape around the fullest part of your chest, under the arms, keeping it level and snug but not tight.</li>
<li><strong>Length.</strong> Measure from the highest point of the shoulder down to where you want the hem to fall. Mid-thigh suits most body types.</li>
<li><strong>Sleeve.</strong> Measure from the shoulder point to the wrist bone if you prefer full sleeves.</li>
<li><strong>Compare.</strong> Match these numbers with the garment chart in our <a href="/size-guide">size guide</a> and with any measurements on the product page.</li></ol>
<p>Even better, lay a kurta that already fits you well on a flat surface, measure it across the chest and from shoulder to hem, and compare those numbers with the chart.</p>

<h2>Colour, print and pairing</h2>
<p>Pale shades such as ivory look elegant but show sweat and stains more easily, so keep them for dry days. Deeper colours hide wear and suit daily use. Plain kurtas pair with almost anything, while prints work best when the bottom wear stays simple. A kurta set that includes matching pyjamas saves styling time.</p>

<h2>Care so it lasts</h2>
<table><caption>Washing and care routine for cotton</caption>
<thead><tr><th>Step</th><th>Do this</th><th>Avoid</th></tr></thead><tbody>
<tr><td>Washing</td><td>Cold or lukewarm water, mild detergent, dark colours separately</td><td>Hot water and bleach</td></tr>
<tr><td>Turning</td><td>Wash inside out to protect the surface</td><td>Overloading the machine</td></tr>
<tr><td>Drying</td><td>Shade drying, away from direct sun</td><td>Strong sun, which fades colour and weakens fibre</td></tr>
<tr><td>Ironing</td><td>Cotton setting, slightly damp fabric</td><td>Ironing dry cotton at very high heat</td></tr>
<tr><td>Storage</td><td>Fold or hang when fully dry</td><td>Storing damp clothes</td></tr></tbody></table>
<p>Cotton can relax or shrink a little after the first wash. If a kurta feels slightly snug when new, check the care label and the fit notes before you decide to exchange it.</p>

<h2>A quick buying checklist</h2>
<ul><li>Fibre content and GSM are written on the product page.</li><li>Measurements match your chest and length.</li><li>You have read the exchange window in our <a href="/pages/refund-policy">Refund and Returns Policy</a>.</li><li>Colour suits your routine and care time.</li></ul>
<p>Browse our <a href="/shop?cat=Garments">garments collection</a> and check the fabric and care details listed on every product page before you order.</p>''',
    ),
    (
        "sneaker-fit-and-care",
        "Getting the Right Sneaker Fit and Keeping Them Clean",
        "How to measure your foot in centimetres, test sneaker fit at home, clean EVA soles and knit uppers safely without glue damage, and extend shoe cushioning life.",
        "When to measure, what to check and how to clean EVA soles.",
        "LM-CLOUD-1.jpg",
        f'''
<p>Sneakers that fit well make long days easier on your feet, knees and back. Shoes that are even half a size off can cause blisters, numb toes and heel slip, and a wrong choice is the most common reason for returns. The good news is that a handful of simple checks, done at home with a sheet of paper and a ruler, usually settle the size. This guide also covers how to clean modern materials such as knit uppers and EVA soles without damaging them.</p>
<div class="keybox"><h3>In short</h3><ul>
<li><strong>Measure your foot in the evening,</strong> when feet are slightly larger.</li>
<li><strong>Leave about a thumb's width</strong> (roughly 1 cm) in front of the longest toe.</li>
<li><strong>Heel should stay put,</strong> toes should move freely.</li>
<li><strong>Clean gently:</strong> soft brush, mild detergent, shade drying, no bleach.</li></ul></div>

<h2>Measure your foot properly</h2>
<ol class="steps">
<li><strong>Prepare.</strong> Place a sheet of paper against a wall on a hard floor. Wear the socks you plan to use with the shoes.</li>
<li><strong>Stand.</strong> Put your heel against the wall and stand with your weight evenly on both feet.</li>
<li><strong>Mark.</strong> Draw a line at the tip of your longest toe, which may be the second toe.</li>
<li><strong>Measure.</strong> Record the distance from the wall to the line in centimetres. Repeat with the other foot and use the larger number.</li></ol>
<p>Feet swell slightly through the day, so measure in the evening. Many people also have one foot that is a little bigger than the other. Always size for the bigger foot.</p>

<h2>Match your measurement to a size</h2>
<table><caption>UK/India sneaker size and foot length</caption>
<thead><tr><th>UK/India size</th><th>Foot length (cm, approx.)</th><th>Shoe inside length to aim for (cm)</th></tr></thead><tbody>
<tr><td>6</td><td>24.1</td><td>25.1</td></tr>
<tr><td>7</td><td>25.0</td><td>26.0</td></tr>
<tr><td>8</td><td>25.9</td><td>26.9</td></tr>
<tr><td>9</td><td>26.7</td><td>27.7</td></tr>
<tr><td>10</td><td>27.6</td><td>28.6</td></tr></tbody></table>
<p>Sizes can vary slightly between styles, so check the notes on the product page. If you fall between two sizes, choose the larger one. A little extra room can be handled with an insole, while a short shoe cannot be fixed.</p>

<h2>What a good fit feels like</h2>
<table><caption>Fit checklist: area by area</caption>
<thead><tr><th>Area</th><th>It should feel like</th><th>Warning sign</th></tr></thead><tbody>
<tr><td>Toe box</td><td>Toes can spread and wiggle, about a thumb's width of space at the front</td><td>Toes touch the tip or curl</td></tr>
<tr><td>Heel</td><td>Held firmly, little to no slipping when you walk</td><td>Heel lifts out with each step</td></tr>
<tr><td>Midfoot</td><td>Snug over the laces without pressure points</td><td>Pain or numbness across the top of the foot</td></tr>
<tr><td>Width</td><td>Sides of the foot are supported, not squeezed</td><td>Bulging over the sole edge</td></tr>
<tr><td>Overall</td><td>Comfortable straight away</td><td>Needing weeks of breaking in</td></tr></tbody></table>

<h2>Choose the right socks</h2>
<p>Try shoes on with the socks you actually wear. Thick sports socks can need roughly half a size more room than thin cotton socks. Moisture-wicking blends keep feet drier on hot days than pure cotton, which holds sweat.</p>
<table><caption>Sock thickness and sizing effect</caption>
<thead><tr><th>Sock type</th><th>Best for</th><th>Sizing effect</th></tr></thead><tbody>
<tr><td>Thin or no-show</td><td>Office, hot weather</td><td>Standard size</td></tr>
<tr><td>Cushioned sports sock</td><td>Walking, gym, travel</td><td>May need slightly more room</td></tr>
<tr><td>Woollen or thick</td><td>Winter</td><td>Consider a half size up</td></tr></tbody></table>

<h2>Cleaning sneakers by material</h2>
<table><caption>How to clean each part safely</caption>
<thead><tr><th>Part</th><th>Method</th><th>Avoid</th></tr></thead><tbody>
<tr><td>Knit or mesh upper</td><td>Soft brush, then a cloth dipped in mild detergent and lukewarm water</td><td>Soaking, hard scrubbing</td></tr>
<tr><td>EVA sole</td><td>Wipe with a damp sponge, remove stubborn marks gently</td><td>Hot water, bleach, solvents that can weaken glue</td></tr>
<tr><td>Laces</td><td>Remove and hand wash separately</td><td>Washing along with the shoe in a machine</td></tr>
<tr><td>Insoles</td><td>Take out, wipe and air dry fully</td><td>Direct sun or heaters</td></tr></tbody></table>
<p>After cleaning, stuff the shoes loosely with clean paper and let them air dry away from direct sun. Heat can warp foam and loosen glue, so avoid dryers and radiators.</p>

<h2>Make them last longer</h2>
<ul><li><strong>Rotate pairs.</strong> If you can, alternate between two pairs so the cushioning recovers between wears.</li><li><strong>Keep them dry.</strong> Wet shoes should dry slowly and fully before the next use.</li><li><strong>Store well.</strong> Keep them in a cool, ventilated place, not in a closed hot cupboard.</li><li><strong>Replace on time.</strong> Replace shoes when the outsole is visibly worn, the cushioning feels flat or your feet and knees begin to ache.</li></ul>

<h2>Common fit problems and quick fixes</h2>
<table><caption>Troubleshooting a pair that does not feel right</caption>
<thead><tr><th>Problem</th><th>Likely cause</th><th>What to try</th></tr></thead><tbody>
<tr><td>Heel slips when walking</td><td>Shoe is slightly large or laced too loosely</td><td>Use the top lace eyelet for a firmer lock, or try a thicker sock</td></tr>
<tr><td>Toes feel squeezed</td><td>Shoe is too short or narrow</td><td>Check the length against your measurement and go up a size</td></tr>
<tr><td>Pressure on top of the foot</td><td>Laces too tight over the midfoot</td><td>Re-lace more loosely, skipping an eyelet if needed</td></tr>
<tr><td>Blisters on the back of the heel</td><td>Heel movement causes friction</td><td>Wear cushioned socks and confirm the size is not too big</td></tr></tbody></table>
<p>Give a new pair a few short wears at home on a clean floor before using them outside. This keeps them in sellable condition if the size turns out wrong, because our footwear exchange window applies only to unused pairs with tags and box intact.</p>

<h2>Before you order</h2>
<p>Measure both feet, compare with the chart above and read the sole and upper details listed on the product page. If the size is not right, our <a href="/pages/refund-policy">Refund and Returns Policy</a> explains exchanges for footwear within 7 days of delivery, including the unboxing video requirement.</p>
<p>See our <a href="/shop?cat=Footwear">footwear range</a> and check the care instructions on each product page.</p>''',
    ),
]

guide_cards = ""
for slug, title, desc, blurb, img, body in guides:
    g_url = f"{SITE}/guides/{slug}"
    body, g_mins = enrich(body)
    g_img = f"{SITE}/images/products/{img}"
    art_ld = (
        '<script type="application/ld+json">'
        + json.dumps({
            "@context": "https://schema.org",
            "@type": "Article",
            "headline": title,
            "description": desc,
            "image": g_img,
            "datePublished": ISO,
            "dateModified": ISO,
            "author": {"@type": "Organization", "name": "LUUMIYA", "url": f"{SITE}/"},
            "publisher": org_schema(),
            "mainEntityOfPage": {"@type": "WebPage", "@id": g_url},
        })
        + "</script>\n"
        + breadcrumb_schema([("Home", f"{SITE}/"), ("Guides", f"{SITE}/guides"), (title, g_url)])
    )
    write(
        f"guides/{slug}.html",
        f"{title} | LUUMIYA Guides",
        desc,
        head(title, f"Published {TODAY} by the LUUMIYA team · {g_mins} min read", '<p class="crumbs"><a href="/">Home</a> / <a href="/guides">Guides</a></p>')
        + f'<section class="section white"><div class="wrap" style="max-width:920px"><article class="prose card">{body}</article></div></section>{ecosystem_section()}{AD}',
        nav="guides",
        with_eco=True,
        og_type="article",
        og_image=g_img,
        priority="0.8",
        extra_head=f'<meta property="article:published_time" content="{ISO}">\n<meta property="article:modified_time" content="{ISO}">\n' + art_ld,
    )
    guide_cards += f'<a class="gcard" href="/guides/{slug}"><h3>{title}</h3><p>{blurb}</p></a>\n'

write(
    "guides.html",
    "Skincare, Garment & Footwear Guides | LUUMIYA",
    "Practical buying, fit and care guides from LUUMIYA for Indian skincare routines, breathable cotton kurtas and everyday footwear.",
    head("LUUMIYA guides", "Practical advice on skincare routines, garment fit and footwear care for Indian weather.")
    + f'<section class="section"><div class="wrap"><div class="guide-grid">{guide_cards}</div></div></section>{ecosystem_section()}{AD}',
    nav="guides",
    with_eco=True,
    priority="0.8",
    changefreq="weekly",
    extra_head=webpage_schema(
        "LUUMIYA Guides",
        f"{SITE}/guides",
        "Practical skincare, kurta fit and sneaker care guides from LUUMIYA.",
        "CollectionPage",
    )
    + "\n"
    + breadcrumb_schema([("Home", f"{SITE}/"), ("Guides", f"{SITE}/guides")]),
)

# ---------------------------------------------------------------- legal policies
legal(
    "pages/shipping-policy.html",
    "Shipping Policy",
    f"LUUMIYA shipping policy by {SELLER_NAME} ({SELLER_ADDRESS}): 1-3 day dispatch, pan-India delivery estimates, free shipping above ₹999, COD rules, order tracking and undelivered parcels.",
    "Shipping policy",
    f'''
<p>This policy explains how <strong>LUUMIYA ({SELLER_NAME}, {SELLER_ADDRESS})</strong> packs, ships and delivers your order, what it costs, how you can track it and what happens if a delivery does not go as planned. It applies to every order placed on luumiya.com, whether you pay online or choose cash on delivery.</p>
<div class="keybox"><h3>Shipping at a glance</h3><ul>
<li><strong>Dispatch:</strong> within 1 to 3 business days of order confirmation.</li>
<li><strong>Delivery:</strong> usually 3 to 8 business days after dispatch, depending on your location.</li>
<li><strong>Charges:</strong> free above ₹999, otherwise a flat ₹49.</li>
<li><strong>Tracking:</strong> use the <a href="/track">Track order</a> page with your order ID and mobile number.</li></ul></div>

<h2>Where we deliver</h2>
<p>We ship to most pincodes across India through trusted courier partners. Serviceability depends on the courier network, so a small number of remote pincodes may not be covered. We do not ship outside India at present. If your pincode cannot be served after you place an order, we will contact you and refund any payment received in full.</p>
<p>Please enter your full address, including house or flat number, street, landmark, city, state and a correct six-digit pincode. A complete address and a reachable mobile number are the biggest factors in a smooth delivery.</p>

<h2>Dispatch and delivery time</h2>
<table><caption>Estimated timelines for a standard order</caption>
<thead><tr><th>Stage</th><th>What happens</th><th>Typical time</th></tr></thead><tbody>
<tr><td>Order processing</td><td>We confirm the order, check stock, quality check and pack it</td><td>1 to 3 business days</td></tr>
<tr><td>Metro cities and major towns</td><td>Courier transit and delivery</td><td>3 to 5 business days after dispatch</td></tr>
<tr><td>Other towns and villages</td><td>Courier transit and last-mile delivery</td><td>5 to 8 business days after dispatch</td></tr>
<tr><td>Remote, hilly or restricted areas</td><td>Longer transit through partner networks</td><td>8 to 12 business days after dispatch</td></tr></tbody></table>
<p>Business days exclude Sundays and public holidays. These are estimates, not guarantees. Festivals, heavy rain, strikes, road closures and other events outside our control can cause delays. Orders placed late in the evening or on a holiday are counted from the next business day.</p>

<h2>Shipping charges</h2>
<table><caption>Delivery charges and worked examples</caption>
<thead><tr><th>Order value</th><th>Shipping charge</th><th>Example</th></tr></thead><tbody>
<tr><td>Above ₹999</td><td>Free</td><td>An order of ₹1,299 pays ₹1,299 in total</td></tr>
<tr><td>₹999 or less</td><td>Flat ₹49</td><td>An order of ₹799 pays ₹799 + ₹49 = ₹848</td></tr>
<tr><td>Cash on delivery</td><td>Handling fee, if any, shown at checkout</td><td>Always displayed before you confirm payment</td></tr></tbody></table>
<p>All product prices include GST. The shipping charge is added at checkout, so there are no hidden amounts after you pay. The ₹999 threshold is calculated on the value of the items in your bag after any discount.</p>

<h2>Order status and tracking</h2>
<p>Once your order is shipped, you can follow it on the <a href="/track">Track order</a> page. The courier name and tracking number appear after dispatch, and our system refreshes the courier status regularly. Your order moves through the following stages.</p>
<table><caption>Order statuses and what they mean</caption>
<thead><tr><th>Status</th><th>Meaning</th></tr></thead><tbody>
<tr><td>Order Placed</td><td>We have received your order and it is waiting to be packed</td></tr>
<tr><td>Packed</td><td>Your items have passed our check and are packed for pickup</td></tr>
<tr><td>Shipped</td><td>The courier has collected the parcel and it is in transit</td></tr>
<tr><td>Delivered</td><td>The parcel has been handed over at your address</td></tr>
<tr><td>Return Requested</td><td>You have raised a return and it is under review</td></tr>
<tr><td>Returned</td><td>The parcel has come back to us</td></tr>
<tr><td>Cancelled</td><td>The order was cancelled before dispatch or could not be fulfilled</td></tr></tbody></table>

<h2>Delivery attempts and cash on delivery</h2>
<p>The courier usually attempts delivery up to three times. Please keep your phone reachable and, for cash on delivery orders, keep the exact amount ready because couriers may not carry change. We may call or message you to confirm a cash on delivery order before dispatching it, and orders that cannot be confirmed may be cancelled.</p>
<table><caption>What happens when a delivery does not succeed</caption>
<thead><tr><th>Situation</th><th>What we do</th></tr></thead><tbody>
<tr><td>Customer not available</td><td>The courier re-attempts delivery, usually up to three times</td></tr>
<tr><td>Wrong or incomplete address</td><td>We try to reach you to correct it. If we cannot, the parcel is returned to us.</td></tr>
<tr><td>Delivery refused</td><td>The parcel returns to us. Prepaid refunds are made after it arrives, less forward and return shipping costs.</td></tr>
<tr><td>Parcel lost in transit</td><td>We raise a claim with the courier and send a replacement or refund in full</td></tr></tbody></table>
<p>If a parcel returns to us because of wrong address details or repeated refusal, we refund prepaid orders only after the parcel reaches us and after deducting forward and return shipping costs.</p>

<h2>Check your parcel on delivery</h2>
<ul>
<li>Check that the outer packaging is sealed and the courier label shows your name and order details.</li>
<li>If the package is torn, opened or tampered with, do not accept it and tell us straight away.</li>
<li>Record an uncut video from before you open the parcel, showing the label, every side of the package and the items inside.</li>
<li>If you find damage, a wrong item or a missing item, email us within 48 hours of delivery. The full steps are in our <a href="/pages/refund-policy">Refund and Returns Policy</a>.</li></ul>

<h2>Delays and force majeure</h2>
<p>We are not liable for delays caused by events beyond our reasonable control, such as natural disasters, severe weather, strikes, curfews, government restrictions or courier network disruptions. We will help you follow up with the courier and keep you updated where we can.</p>

<h2>Need help?</h2>
<p>Write to us through the <a href="/pages/contact">Contact page</a> or email <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a> with your order ID. Our support team is available Monday to Saturday, 10:00 AM to 6:00 PM IST.</p>''',
)

legal(
    "pages/refund-policy.html",
    "Refund and Return Policy",
    f"LUUMIYA return, exchange, refund and cancellation policy by {SELLER_NAME} ({SELLER_CITY}, {SELLER_STATE}): mandatory unboxing video proof via email, review and approval process, shipping charge deduction and 7-day garment/footwear rules.",
    "Refund, return and cancellation policy",
    f'''
<p>We want you to be happy with every purchase from <strong>LUUMIYA ({SELLER_NAME}, {SELLER_ADDRESS})</strong>. This policy explains the mandatory requirements, verification process, shipping deductions and timelines for returns, exchanges, cancellations and refunds, so you know exactly what to expect before and after you order.</p>
<div class="callout"><strong>Mandatory Unboxing Video Proof:</strong> Any return, replacement or refund request will be accepted and processed <strong>only after</strong> we receive proper, uncut unboxing video proof by email at <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>, followed by review and formal approval from our quality team. Approved refunds are processed after deducting applicable shipping charges.</div>
<div class="keybox"><h3>Policy at a glance</h3><ul>
<li><strong>Report within:</strong> 48 hours of delivery for damaged, defective, missing or wrong items.</li>
<li><strong>Garment and footwear returns:</strong> within 7 days of delivery, unused and with tags.</li>
<li><strong>Refund time:</strong> 5 to 7 business days after final inspection approval.</li>
<li><strong>Deduction:</strong> applicable forward and/or reverse shipping charges.</li></ul></div>

<h2>1. Mandatory unboxing video and review requirement</h2>
<ul>
  <li><strong>Complete uncut video:</strong> You must record a continuous, unedited video starting before the outer courier tamper-evident parcel is opened, clearly showing the shipping label/AWB number, all sides of the sealed package, the opening process, and the condition of the item inside.</li>
  <li><strong>Submit via email:</strong> Send the unboxing video along with your Order ID and issue description to <a data-cfg-mail="SUPPORT_EMAIL" href="mailto:{SUPPORT_EMAIL}"><span data-cfg="SUPPORT_EMAIL">{SUPPORT_EMAIL}</span></a> within <strong>48 hours of delivery</strong> for damaged, defective, missing or wrong items (and within the 7-day window for eligible garment/footwear returns).</li>
  <li><strong>Review and approval:</strong> No return pickup or refund will be initiated without valid video proof. Our verification team reviews the submitted video and physical returned product; refunds are processed <strong>only after formal approval</strong>.</li>
</ul>
<p>If the video file is large, you can share a drive link with view access. Photos alone, or a video that starts after the package is already open, cannot be accepted because they do not show the condition in which the parcel arrived.</p>

<h2>2. Return window and category eligibility</h2>
<table><caption>Eligibility by product category</caption>
<thead><tr><th>Category</th><th>Policy (subject to unboxing video proof &amp; approval)</th></tr></thead><tbody>
<tr><td>Garments and footwear</td><td>Return or exchange request within <strong>7 days of delivery</strong> if unused, unwashed, undamaged, with original tags, barcode and box intact, supported by proper unboxing video proof sent via email.</td></tr>
<tr><td>Skincare and personal care</td><td>Non-returnable once opened or used, for hygiene and safety. Eligible only if received damaged, defective, expired or incorrect, verified through uncut unboxing video proof sent via email.</td></tr>
<tr><td>Items marked non-returnable</td><td>Not eligible, unless received damaged, defective or incorrect with valid unboxing video proof.</td></tr></tbody></table>

<h2>3. Which reason qualifies?</h2>
<table><caption>Common situations and how we treat them</caption>
<thead><tr><th>Situation</th><th>Eligible?</th><th>What we need</th></tr></thead><tbody>
<tr><td>Item damaged in transit</td><td>Yes</td><td>Uncut unboxing video within 48 hours</td></tr>
<tr><td>Wrong item or wrong size sent</td><td>Yes</td><td>Uncut unboxing video within 48 hours</td></tr>
<tr><td>Item missing from the parcel</td><td>Yes</td><td>Uncut unboxing video showing the empty or short parcel</td></tr>
<tr><td>Size does not fit (garment or footwear)</td><td>Yes, within 7 days</td><td>Unused item with tags, plus unboxing video</td></tr>
<tr><td>Opened or used skincare product</td><td>No</td><td>Not accepted for hygiene reasons, unless defective or incorrect</td></tr>
<tr><td>Washed, worn, altered or stained item</td><td>No</td><td>Not accepted</td></tr>
<tr><td>Change of mind after the return window</td><td>No</td><td>Not accepted</td></tr></tbody></table>

<h2>4. Step-by-step return and refund process</h2>
<ol class="steps">
  <li><strong>Email unboxing proof:</strong> Email your Order ID, reason for return and the complete unboxing video to <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a> (or share a drive link with view access if the file is large).</li>
  <li><strong>Video review &amp; approval:</strong> Our team reviews your email and video within 1 to 2 business days. Once approved, we schedule a reverse pickup or share return dispatch instructions.</li>
  <li><strong>Physical inspection &amp; final approval:</strong> Once the parcel reaches our facility in {SELLER_CITY}, {SELLER_STATE}, it undergoes a physical quality check against your unboxing video.</li>
  <li><strong>Refund disbursement:</strong> After final inspection approval, the refund is initiated after deducting applicable shipping charges.</li>
</ol>

<h2>5. Shipping charge deduction and refund timelines</h2>
<ul>
  <li><strong>Shipping charge deduction:</strong> All approved refunds are processed <strong>after deducting forward and/or reverse shipping and handling charges</strong> incurred on the order (even on orders that originally qualified for free shipping above ₹999).</li>
  <li><strong>Prepaid orders:</strong> Approved net refund amount is credited back to the original payment method within <strong>5 to 7 business days</strong> after final inspection approval. Your bank or card issuer may take additional working days to reflect the credit.</li>
  <li><strong>Cash on delivery (COD) orders:</strong> Approved net refund amount is transferred via UPI or NEFT/bank transfer within <strong>5 to 7 business days</strong> after final inspection approval, once you confirm your UPI ID or bank details by email.</li>
</ul>
<table><caption>How your refund amount is worked out</caption>
<thead><tr><th>Component</th><th>Treatment</th></tr></thead><tbody>
<tr><td>Price of the approved item(s)</td><td>Added to the refund</td></tr>
<tr><td>Forward shipping charge paid or incurred</td><td>Deducted</td></tr>
<tr><td>Reverse shipping and handling</td><td>Deducted where applicable</td></tr>
<tr><td>Net refund</td><td>Item price minus the deductions above</td></tr></tbody></table>
<table><caption>Refund method by payment type</caption>
<thead><tr><th>Payment type</th><th>Refund goes to</th><th>Time after final approval</th></tr></thead><tbody>
<tr><td>Prepaid (Razorpay: UPI, card, net banking)</td><td>Original payment method</td><td>5 to 7 business days, plus bank processing</td></tr>
<tr><td>Cash on delivery</td><td>Your UPI ID or bank account</td><td>5 to 7 business days after you confirm details</td></tr></tbody></table>

<h2>6. Cancellations</h2>
<p>You can request cancellation before the order is dispatched by emailing <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a> with your Order ID as soon as possible. Once an order has been dispatched, it cannot be cancelled; if delivery is refused or returned in transit, any refund will be processed only after the parcel returns safely to us and after deducting both-way shipping charges.</p>
<table><caption>Cancellation by order stage</caption>
<thead><tr><th>Order stage</th><th>Can you cancel?</th><th>Outcome</th></tr></thead><tbody>
<tr><td>Order Placed or Packed</td><td>Yes, if not yet dispatched</td><td>Full refund of a prepaid order</td></tr>
<tr><td>Shipped</td><td>No</td><td>Refuse delivery or use the return process. Shipping is deducted.</td></tr>
<tr><td>Delivered</td><td>No</td><td>Follow the return process above if eligible</td></tr></tbody></table>

<h2>7. Items we cannot accept</h2>
<p>Requests without proper unboxing video proof via email, or items that are worn, washed, altered, stained, missing original tags/packaging, or raised after the return window, will be rejected. If a returned parcel fails physical inspection, no refund will be issued and the item may be returned to you at your shipping cost.</p>

<h2>Questions and grievance support</h2>
<p>Reach our support team Monday to Saturday, 10:00 AM to 6:00 PM IST, through the <a href="/pages/contact">Contact page</a> or email <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>. See also our <a href="/pages/shipping-policy">Shipping Policy</a> and <a href="/pages/terms">Terms and Conditions</a>.</p>''',
)

legal(
    "pages/terms.html",
    "Terms and Conditions",
    f"Terms and conditions for shopping at LUUMIYA ({SELLER_ADDRESS}): orders, GST-inclusive pricing, Razorpay & COD payment, delivery, mandatory unboxing video returns and Indian law.",
    "Terms and conditions",
    f'''
<p>These terms govern your use of luumiya.com and your purchases from <strong>{SELLER_NAME}</strong> ({SELLER_ADDRESS}), trading as <strong>LUUMIYA</strong> ("we", "us"). By browsing the website, creating an account or placing an order you agree to them, together with our <a href="/pages/privacy-policy">Privacy Policy</a>, <a href="/pages/shipping-policy">Shipping Policy</a> and <a href="/pages/refund-policy">Refund and Returns Policy</a>.</p>
<div class="keybox"><h3>Summary of key terms</h3><table><thead><tr><th>Topic</th><th>In brief</th></tr></thead><tbody>
<tr><td>Eligibility</td><td>Adults aged 18 or over, signed in with an account</td></tr>
<tr><td>Prices</td><td>In rupees, inclusive of GST</td></tr>
<tr><td>Payment</td><td>Razorpay online payment, or cash on delivery where offered</td></tr>
<tr><td>Returns</td><td>Unboxing video proof, review and approval required</td></tr>
<tr><td>Governing law</td><td>Laws of India, courts at {SELLER_CITY} / Hisar</td></tr></tbody></table></div>

<h2>1. Who can buy</h2>
<p>You must be at least 18 years old and able to enter a binding contract under Indian law to place an order. If you order on behalf of a business, you confirm that you are authorised to do so and may provide a GSTIN for invoicing.</p>

<h2>2. Products and information</h2>
<p>We try to describe products, sizes and prices accurately. Colours may look slightly different on different screens, and garment measurements can vary within a small tolerance. See our <a href="/pages/disclaimer">Disclaimer</a> for details. Each product page shows the MRP, selling price, country of origin and the marketer's details, as required for packaged goods in India.</p>

<h2>3. Prices and taxes</h2>
<p>All prices are in Indian rupees and include GST. Shipping charges, if any, are shown before you confirm your order. Prices and offers can change without notice, but the price shown when you place the order is the price you pay. If a price is listed wrongly because of an obvious error, we may cancel the order and refund any amount paid.</p>

<h2>4. Placing and accepting orders</h2>
<p>You need to sign in with your account to place an order, so that we can link the order, invoice and tracking to you. Your order is an offer to buy. We accept it when we send an order confirmation. We may decline or cancel an order for reasons such as stock unavailability, a pricing error, an unserviceable pincode or suspected fraud, and will refund any payment received.</p>
<table><caption>How an order moves from your bag to your door</caption>
<thead><tr><th>Step</th><th>What it means</th></tr></thead><tbody>
<tr><td>You place the order</td><td>You submit an offer to buy at the price shown</td></tr>
<tr><td>We confirm it</td><td>A contract is formed when we send the order confirmation</td></tr>
<tr><td>We pack and dispatch</td><td>Usually within 1 to 3 business days</td></tr>
<tr><td>Delivery</td><td>Risk of loss passes to you when the parcel is delivered</td></tr>
<tr><td>After-sales</td><td>Returns and refunds follow our Refund and Returns Policy</td></tr></tbody></table>

<h2>5. Payment</h2>
<p>We accept online payments through Razorpay and, where offered, cash on delivery. Online payments are subject to Razorpay's terms and your bank's rules. We do not see or store your card, UPI or bank details. For cash on delivery, please keep the exact amount ready. If a payment fails but money is debited, it is normally reversed by your bank within a few working days; contact us with your payment reference if it is not.</p>

<h2>6. Shipping and delivery</h2>
<p>Delivery timelines are estimates and may be affected by courier delays, weather and local restrictions. Risk of loss passes to you when the parcel is delivered. Please read the <a href="/pages/shipping-policy">Shipping Policy</a> for dispatch times, charges and what to do on delivery.</p>

<h2>7. Returns, exchanges and refunds</h2>
<p>Our <a href="/pages/refund-policy">Refund and Returns Policy</a> (including mandatory uncut unboxing video proof via email, team review and approval, and deduction of applicable shipping charges) forms part of these terms. Skincare products that have been opened or used cannot be returned unless they are damaged, defective or incorrect.</p>

<h2>8. Your account and conduct</h2>
<p>You are responsible for keeping your sign-in secure and for activity under your account. You agree to provide correct information and to use the site lawfully.</p>
<table><caption>Acceptable use of the website</caption>
<thead><tr><th>You may</th><th>You may not</th></tr></thead><tbody>
<tr><td>Browse, compare and buy products for personal or business use</td><td>Resell our content or images as your own</td></tr>
<tr><td>Contact support and submit genuine return requests</td><td>Submit false claims or edited unboxing videos</td></tr>
<tr><td>Share product links with others</td><td>Scrape, overload or interfere with the site or its security</td></tr>
<tr><td>Use your own account to view orders</td><td>Attempt to access admin areas or other users' data</td></tr></tbody></table>
<p>We may suspend accounts or cancel orders that show misuse, repeated false claims or fraud.</p>

<h2>9. Intellectual property</h2>
<p>The LUUMIYA name, logo, product photographs, text and design belong to {SELLER_NAME} or its licensors. You may not copy or reuse them for commercial purposes without written permission. Product names of third-party brands, if any, belong to their owners.</p>

<h2>10. Reviews and communications</h2>
<p>If you send us feedback or a review, you allow us to use it to improve our services. We may contact you by phone, email or message about your order, delivery or support request. Marketing messages, if any, can be stopped at any time.</p>

<h2>11. Limitation of liability</h2>
<p>To the extent permitted by law, we are not liable for indirect or consequential loss. Our total liability for any order is limited to the amount you paid for that order. Nothing in these terms limits your rights under the Consumer Protection Act, 2019.</p>

<h2>12. Governing law</h2>
<p>These terms are governed by the laws of India. Courts in {SELLER_CITY} / Hisar, {SELLER_STATE} have jurisdiction, subject to your rights as a consumer under applicable law.</p>

<h2>13. Grievance redressal</h2>
<p>If you have a complaint, write to our Grievance Officer, <span data-cfg="GRIEVANCE_OFFICER">{GRIEVANCE_OFFICER}</span>, at <a data-cfg-mail="GRIEVANCE_EMAIL" href="mailto:{SUPPORT_EMAIL}"><span data-cfg="GRIEVANCE_EMAIL">{SUPPORT_EMAIL}</span></a>. We acknowledge within 48 hours and aim to resolve within one month.</p>

<h2>14. Changes to these terms</h2>
<p>We may update these terms from time to time. The version on this page when you place an order applies to that order. If any part of these terms is found unenforceable, the rest remains in effect.</p>''',
)

legal(
    "pages/privacy-policy.html",
    "Privacy Policy",
    f"How LUUMIYA ({SELLER_ADDRESS}) collects, uses, stores and protects your personal data under the IT Act 2000 and DPDP Act 2023, including cookies, Razorpay and Google AdSense.",
    "Privacy policy",
    f'''
<p>This policy explains how <strong>{SELLER_NAME}</strong> ("we", "us"), based in {SELLER_ADDRESS}, which operates the <strong>LUUMIYA</strong> store at luumiya.com, handles your personal data. We follow the Information Technology Act, 2000, the rules made under it and the Digital Personal Data Protection Act, 2023. We collect only what we need to run the store and we do not sell your personal data.</p>
<div class="keybox"><h3>Privacy at a glance</h3><ul>
<li>We collect order, account and support details to fulfil your purchase.</li>
<li>Payment details are handled by Razorpay and never stored by us.</li>
<li>We keep tax records for as long as the law requires.</li>
<li>You can ask to access, correct or erase your data at any time.</li></ul></div>

<h2>1. Data we collect</h2>
<table><caption>Personal data inventory</caption>
<thead><tr><th>Category</th><th>Examples</th><th>Why we need it</th></tr></thead><tbody>
<tr><td>Order details</td><td>Name, mobile number, email, delivery address, pincode, optional GSTIN</td><td>Packing, shipping, invoicing, support</td></tr>
<tr><td>Account sign-in</td><td>Name, email and profile details from Email or Google sign-in. We never see your password.</td><td>Linking orders and invoices to you</td></tr>
<tr><td>Messages</td><td>Details you send through the contact form or by email, including return proof videos</td><td>Replying and resolving your request</td></tr>
<tr><td>Payment status</td><td>Whether a payment succeeded, plus a reference ID</td><td>Confirming orders and handling refunds</td></tr>
<tr><td>Device data</td><td>Browser type and basic technical information</td><td>Security and, if enabled, advertising</td></tr></tbody></table>
<p>Card, UPI and bank details are entered on Razorpay's secure page and are never stored by us.</p>

<h2>2. Why we use your data</h2>
<ul><li>To confirm, pack, ship, deliver and track your order.</li><li>To issue tax invoices and meet GST and accounting rules.</li><li>To handle returns, refunds and customer support.</li><li>To prevent fraud and keep the website secure.</li><li>To show advertising on content pages, subject to your cookie choice.</li></ul>
<p>We process your data on the basis of your consent, to perform the sale contract and to meet legal obligations. We do not use it for automated decisions that have legal effects on you.</p>

<h2>3. Who we share it with</h2>
<table><caption>Recipients and the reason for sharing</caption>
<thead><tr><th>Recipient</th><th>What they receive</th><th>Purpose</th></tr></thead><tbody>
<tr><td>Courier and logistics partners</td><td>Name, phone, address</td><td>Delivering your parcel</td></tr>
<tr><td>Razorpay</td><td>Order amount and contact details</td><td>Processing online payments</td></tr>
<tr><td>Google (Firebase Authentication and Firestore)</td><td>Sign-in identity and order records</td><td>Signing you in and storing orders securely</td></tr>
<tr><td>Google AdSense</td><td>Cookie identifiers and device data</td><td>Serving and measuring ads on content pages</td></tr>
<tr><td>Cloudflare</td><td>Technical request data</td><td>Secure payment processing and delivery of the site</td></tr>
<tr><td>Authorities</td><td>Records required by law</td><td>Compliance with a valid legal order</td></tr></tbody></table>
<p>These providers act under their own terms and privacy policies. We share only the data needed for each purpose.</p>

<h2>4. Cookies and similar storage</h2>
<p>We use browser storage to remember your shopping bag and your cookie choice. If advertising is enabled, Google and its partners may use cookies to serve ads based on your visits to this and other websites. Read our <a href="/pages/cookie-policy">Cookie Policy</a>. You can manage Google ad personalisation at <a href="https://adssettings.google.com" target="_blank" rel="noopener">adssettings.google.com</a>, and learn how Google uses data at <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">policies.google.com/technologies/partner-sites</a>.</p>

<h2>5. How long we keep data</h2>
<table><caption>Retention periods</caption>
<thead><tr><th>Data</th><th>How long we keep it</th></tr></thead><tbody>
<tr><td>Order and invoice records</td><td>As required by GST and income tax laws, usually up to eight years</td></tr>
<tr><td>Contact messages and return proof</td><td>Up to two years</td></tr>
<tr><td>Account profile</td><td>Until you ask us to delete it, subject to legal record-keeping</td></tr>
<tr><td>Other data</td><td>Deleted or anonymised when no longer needed</td></tr></tbody></table>

<h2>6. Your rights</h2>
<table><caption>Rights you can exercise</caption>
<thead><tr><th>Right</th><th>What it means</th></tr></thead><tbody>
<tr><td>Access</td><td>Get a summary of the personal data we hold about you</td></tr>
<tr><td>Correction</td><td>Fix inaccurate or incomplete details</td></tr>
<tr><td>Erasure</td><td>Ask us to delete data we no longer need to keep by law</td></tr>
<tr><td>Withdraw consent</td><td>Stop optional processing such as personalised advertising</td></tr>
<tr><td>Grievance</td><td>Raise a complaint with our Grievance Officer</td></tr></tbody></table>
<p>Email us at <a data-cfg-mail="SUPPORT_EMAIL" href="mailto:{SUPPORT_EMAIL}"><span data-cfg="SUPPORT_EMAIL">{SUPPORT_EMAIL}</span></a> with your order ID or registered mobile number. We respond within 30 days. Some records must be kept for legal reasons and cannot be erased earlier.</p>

<h2>7. Security</h2>
<p>We use encrypted connections (HTTPS), restricted admin access, database security rules and trusted providers to protect your data. No method of transmission over the internet is perfectly secure, so we cannot guarantee absolute security. If a breach affecting you occurs, we will notify you and the authorities as the law requires.</p>

<h2>8. Data stored outside India</h2>
<p>Some of our providers, such as Google and Cloudflare, process data on servers in other countries. We choose providers with appropriate safeguards and share only what is necessary.</p>

<h2>9. Children</h2>
<p>Our store is intended for adults. We do not knowingly collect personal data from anyone under 18 without a parent's or guardian's consent. If you believe a child has given us data, contact us and we will delete it.</p>

<h2>10. Third-party links</h2>
<p>Our site may link to other websites. Their privacy practices are their own, so please read their policies.</p>

<h2>11. Changes and contact</h2>
<p>We may update this policy and will change the date above when we do. Questions or complaints: contact our Grievance Officer ({SELLER_NAME}, {SELLER_ADDRESS}) through the <a href="/pages/contact">Contact page</a> or at <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>. We acknowledge complaints within 48 hours and aim to resolve them within one month.</p>''',
)

legal(
    "pages/cookie-policy.html",
    "Cookie Policy",
    f"LUUMIYA cookie policy by {SELLER_NAME} ({SELLER_CITY}, {SELLER_STATE}): what essential browser storage and cookies we use for cart, Firebase login, Razorpay checkout and Google AdSense, and how to manage your preferences.",
    "Cookie policy",
    f'''
<p>This page explains the cookies and browser storage used on luumiya.com, operated by <strong>{SELLER_NAME}</strong> ({SELLER_ADDRESS}). Cookies are small text files stored by your browser, while local storage keeps small pieces of data on your device. We use both to keep the store working and, if you allow it, to show advertising. You can change your choice at any time with the <strong>Cookie settings</strong> link in the footer.</p>
<div class="keybox"><h3>Cookies at a glance</h3><ul>
<li>Essential storage keeps your bag, sign-in and checkout working.</li>
<li>Advertising cookies are used only on content pages and follow your choice.</li>
<li>You can change or withdraw your choice at any time.</li></ul></div>

<h2>What we use</h2>
<table><caption>Cookies and storage items on luumiya.com</caption>
<thead><tr><th>Name</th><th>Type</th><th>Purpose</th><th>Duration</th></tr></thead><tbody>
<tr><td>luumiya_cart_v2</td><td>Essential (local storage)</td><td>Remembers items in your bag</td><td>Until you clear it</td></tr>
<tr><td>luumiya_consent</td><td>Essential (local storage)</td><td>Remembers your cookie choice</td><td>Until you clear it</td></tr>
<tr><td>Firebase Authentication</td><td>Essential</td><td>Keeps you signed in after Email or Google sign-in so you can place and view orders</td><td>Until you sign out</td></tr>
<tr><td>Google AdSense cookies</td><td>Advertising</td><td>Serve and measure ads on content pages</td><td>Set by Google, varies</td></tr>
<tr><td>Razorpay</td><td>Essential (when paying online)</td><td>Fraud prevention and payment processing</td><td>Set by Razorpay, varies</td></tr></tbody></table>

<h2>The four kinds of cookies, explained</h2>
<table><caption>Cookie categories</caption>
<thead><tr><th>Category</th><th>What it does</th><th>Can you refuse it?</th></tr></thead><tbody>
<tr><td>Essential</td><td>Bag, sign-in, checkout and security</td><td>No, the store cannot work without it</td></tr>
<tr><td>Functional</td><td>Remembers preferences such as your cookie choice</td><td>Yes, but settings will not be remembered</td></tr>
<tr><td>Advertising</td><td>Serves and measures ads on content pages</td><td>Yes, choose Essential only</td></tr>
<tr><td>Analytics</td><td>Measures use of the site</td><td>We do not run a separate analytics tool at present</td></tr></tbody></table>

<h2>Your cookie choices</h2>
<table><caption>What each choice does</caption>
<thead><tr><th>Choice</th><th>Effect</th></tr></thead><tbody>
<tr><td>Accept all</td><td>Essential storage plus advertising cookies, so ads can be personalised</td></tr>
<tr><td>Essential only</td><td>Only what the store needs. We ask Google to show non-personalised ads.</td></tr></tbody></table>

<h2>Why we use cookies at all</h2>
<p>A shop cannot work without some memory. When you add a kurta to your bag and move to another page, something has to remember that choice. When you sign in with Google or email, something has to remember that you are signed in so that you do not have to log in again on every page. These small pieces of data are what make a bag, a checkout and an order history possible. We keep them to the minimum needed and we do not use them to build a profile of you.</p>
<p>Advertising is different. Ads help us cover the cost of publishing free guides, and they are the only reason third-party cookies appear on our site. We show them only where you are reading, never where you are paying, and only according to the choice you make in the cookie banner.</p>

<h2>Advertising cookies</h2>
<p>When advertising is enabled, third-party vendors including Google use cookies to serve ads based on your prior visits to this and other websites. Google's use of advertising cookies enables it and its partners to serve ads to you based on your visit to our site and other sites on the internet. Ads are shown only on content pages such as guides. They never appear in your bag, checkout or order pages.</p>
<ul><li>Choose <strong>Essential only</strong> and we ask Google to show non-personalised ads.</li><li>You can opt out of personalised advertising at <a href="https://adssettings.google.com" target="_blank" rel="noopener">Google Ads Settings</a>.</li><li>You can learn more at <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">How Google uses information from sites that use its services</a>.</li></ul>

<h2>Managing cookies in your browser</h2>
<table><caption>Where to find cookie settings</caption>
<thead><tr><th>Browser</th><th>Where to look</th></tr></thead><tbody>
<tr><td>Google Chrome</td><td>Settings, Privacy and security, Third-party cookies</td></tr>
<tr><td>Safari</td><td>Settings, Privacy, Manage Website Data</td></tr>
<tr><td>Firefox</td><td>Settings, Privacy and Security, Cookies and Site Data</td></tr>
<tr><td>Microsoft Edge</td><td>Settings, Cookies and site permissions</td></tr></tbody></table>
<p>You can block or delete cookies in your browser settings. If you clear local storage, your bag will be emptied and you may need to sign in again. Blocking essential storage may stop the bag and checkout from working.</p>

<h2>Questions people often ask</h2>
<table><caption>Common questions about cookies on luumiya.com</caption>
<thead><tr><th>Question</th><th>Answer</th></tr></thead><tbody>
<tr><td>Will my bag be lost if I decline advertising cookies?</td><td>No. The bag uses essential storage, which works whatever you choose for advertising.</td></tr>
<tr><td>Do you see my card or UPI details?</td><td>No. Payment details are entered on Razorpay's secure page and are never stored by us.</td></tr>
<tr><td>Why was I asked to sign in again?</td><td>You may have signed out, cleared your browser data or used a different browser or device.</td></tr>
<tr><td>How do I change my choice later?</td><td>Use the Cookie settings link in the footer of any page.</td></tr>
<tr><td>Do you sell cookie data?</td><td>No. We do not sell personal data to anyone.</td></tr></tbody></table>

<h2>Children and shared devices</h2>
<p>Cookies are stored per browser, so anyone using the same device and browser shares the same bag and sign-in. If you use a shared or public computer, sign out after you finish and clear your browser data. Our store is intended for adults, and we do not knowingly use cookies to track children.</p>

<h2>Changes to this policy</h2>
<p>We may update this policy if we change the tools we use. The date at the top shows when it was last changed.</p>

<h2>More information</h2>
<p>See our <a href="/pages/privacy-policy">Privacy Policy</a>, <a href="/pages/contact">contact us</a>, or email <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>.</p>''',
)

legal(
    "pages/disclaimer.html",
    "Disclaimer",
    f"LUUMIYA disclaimer by {SELLER_NAME} ({SELLER_ADDRESS}): product information, colour and size variation, cosmetic skincare usage, advertising disclosure, external links and limitation of liability.",
    "Disclaimer",
    f'''
<p>The content on luumiya.com, operated by <strong>{SELLER_NAME}</strong> ({SELLER_ADDRESS}), including product pages and <a href="/guides">guides</a>, is provided for general information only. We work to keep it accurate and up to date, but we make no warranty that it is complete or error-free. Please read this disclaimer together with our <a href="/pages/terms">Terms and Conditions</a>.</p>
<div class="keybox"><h3>Disclaimer at a glance</h3><table><thead><tr><th>Topic</th><th>In brief</th></tr></thead><tbody>
<tr><td>Product images</td><td>For reference. Colour and texture may vary slightly.</td></tr>
<tr><td>Skincare</td><td>Cosmetic use only. Not a medicine. Do a patch test.</td></tr>
<tr><td>Guides</td><td>Educational, not professional advice</td></tr>
<tr><td>Ads</td><td>Shown on content pages. We do not endorse advertisers.</td></tr></tbody></table></div>

<h2>General information</h2>
<p>Information on this site, including prices, stock, descriptions and guides, may change without notice. We may correct errors or update content at any time. You use the information at your own discretion.</p>

<h2>Product information and appearance</h2>
<p>Product photographs and illustrations are for reference. Actual colours, textures and packaging may differ slightly because of screen settings, lighting and manufacturing batches. Garment measurements may vary by a small tolerance.</p>
<table><caption>Why a product may look different from its photo</caption>
<thead><tr><th>Factor</th><th>Effect</th></tr></thead><tbody>
<tr><td>Screen brightness and colour settings</td><td>Shades can look lighter or darker</td></tr>
<tr><td>Photography lighting</td><td>Texture and tone may look different in daylight</td></tr>
<tr><td>Manufacturing batch</td><td>Minor differences in dye, print or packaging</td></tr>
<tr><td>Fabric and handwork</td><td>Slight variation in measurements or weave</td></tr></tbody></table>

<h2>Skincare and cosmetic products</h2>
<ul><li>Cosmetic products are intended for external use only and are not medicines. They do not diagnose, treat, cure or prevent any disease or medical condition.</li><li>Results vary from person to person and depend on skin type, usage and lifestyle.</li><li>Read the ingredient list and instructions before use. Do a patch test first. Stop using a product and consult a doctor if you experience irritation, allergy or discomfort.</li><li>Keep out of reach of children and away from eyes. Store in a cool, dry place.</li></ul>
<table><caption>Safe-use checklist for cosmetic products</caption>
<thead><tr><th>Before use</th><th>During use</th><th>Stop and seek advice if</th></tr></thead><tbody>
<tr><td>Read the ingredient list</td><td>Use the amount directed</td><td>Redness, itching or swelling appears</td></tr>
<tr><td>Patch test on a small area</td><td>Avoid eyes and broken skin</td><td>You have a known allergy to an ingredient</td></tr>
<tr><td>Check the expiry and batch</td><td>Introduce one new product at a time</td><td>The product changes smell, colour or texture</td></tr></tbody></table>

<h2>Garments and footwear</h2>
<p>Fit is personal. Use the <a href="/size-guide">size guide</a> and the measurements on each product page, but note that sizes can vary slightly by style. Fabric may shrink or fade if it is not cared for according to the label. Footwear comfort differs from person to person.</p>

<h2>Reviews, ratings and testimonials</h2>
<p>Where we show feedback from customers, it reflects personal experience and is not a promise of the same result for you. We do not publish invented reviews. Skincare results in particular depend on skin type, climate, routine and consistency, so a result described by one person may not occur for another.</p>
<h2>Health, allergy and safety notice</h2>
<p>If you have sensitive skin, allergies, are pregnant or nursing, or are under a doctor's care, check the ingredient list and ask a qualified professional before using any new cosmetic product. Footwear and garments are not medical or corrective products. If you experience pain, numbness or a skin reaction from wearing an item, stop using it and seek advice.</p>

<h2>No professional advice</h2>
<p>Guides and articles on this site are educational. They are not medical, dermatological or other professional advice. Speak to a qualified professional about your specific situation.</p>

<h2>Website availability and technical errors</h2>
<p>We aim to keep luumiya.com available at all times, but we cannot promise uninterrupted access. The site may be unavailable during maintenance, upgrades or because of problems with our hosting, payment or courier providers. If an error affects your order, such as a payment that was debited without an order confirmation, contact us with your reference and we will investigate and correct it.</p>
<h2>Accuracy of guides and size charts</h2>
<p>Our guides, ingredient notes, size charts and care tips are prepared in good faith from general knowledge and product specifications. They are updated from time to time, and a chart can never replace a measurement of your own body or foot. When in doubt, measure yourself, compare with the product page and contact us before you order.</p>

<h2>Pricing and availability</h2>
<p>Prices and stock can change without notice. If a product is listed at a clearly wrong price, we may cancel the order and refund your payment. See our <a href="/pages/terms">Terms and Conditions</a>.</p>

<h2>Advertising disclosure</h2>
<p>We may display advertisements, including ads served by Google AdSense, on some content pages. Advertisers are independent, and we do not endorse the products or services in third-party ads. Ads are never shown in your bag, checkout or order pages. See our <a href="/pages/cookie-policy">Cookie Policy</a>.</p>

<h2>External links</h2>
<p>We may link to external websites for your convenience. We do not control them and are not responsible for their content or privacy practices. A link does not mean we endorse the site.</p>

<h2>Limitation of liability</h2>
<p>To the extent permitted by Indian law, {SELLER_NAME} ({SELLER_ADDRESS}) is not responsible for loss or damage arising from use of this website or reliance on its content. This does not affect your statutory rights as a consumer in India.</p>

<h2>Contact</h2>
<p>Questions about this disclaimer? <a href="/pages/contact">Contact us</a> or email <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>.</p>''',
)

write(
    "404.html",
    "Page Not Found | LUUMIYA",
    "The page you requested could not be found on LUUMIYA.",
    '<section class="page-head"><div class="wrap"><h1>Page not found</h1><p>That page does not exist or may have moved.</p><p style="margin-top:18px"><a class="btn gold" href="/">Back to home</a> <a class="btn ghost" href="/shop">Browse shop</a></p></div></section>',
    robots="noindex,follow",
    canonical=False,
)

# ---------------------------------------------------------------- sitemap & robots
sitemap_urls = "\n".join(
    f"  <url>\n    <loc>{u}</loc>\n    <lastmod>{ISO}</lastmod>\n    <changefreq>{cf}</changefreq>\n    <priority>{pr}</priority>\n  </url>"
    for u, pr, cf in pages_written
)
with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as out:
    out.write(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{sitemap_urls}\n</urlset>\n'
    )
with open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf-8") as out:
    out.write(
        f"User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /cart\nDisallow: /checkout\nDisallow: /account\n\nSitemap: {SITE}/sitemap.xml\n"
    )
print(f"Generated {len(pages_written)} indexable pages ({len(ACTIVE_PRODUCTS)} products synced) + sitemap.xml + robots.txt")
