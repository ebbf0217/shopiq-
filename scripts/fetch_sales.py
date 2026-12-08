"""Collect sale, new-arrival and price data from brand Shopify stores.

Runs every 3 hours in GitHub Actions (standard library only).

For each store:
  - the full catalog from /products.json (paged, up to MAX_PAGES x 250)
  - the brand's own "new arrivals" collection, in the brand's order

Buck Mason runs a headless Shopify store that does not serve /products.json.
It publishes a Markdown copy of every product page for agents instead
(index at /llms.txt), so scan_buckmason() reads those.

Outputs in data/:
  sales.json        products marked down 20%+ (compare_at_price > price), per store
  arrivals.json     the newest products from each brand's new-arrivals collection
  prices.json       lowest variant price per product, for the next comparison
  price_drops.json  products whose price fell 5%+ since the previous run (kept 7 days)
  history.json      one summary row per store per run
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

# domain, filter category, handle of the brand's own new-arrivals collection
# (a tuple lists handles to try in order, for stores whose handle could not be confirmed)
STORES = [
    ("www.aloyoga.com", "active", "new-arrivals"),
    ("www.khaite.com", "designer", "new-arrivals"),
    ("www.stinegoya.com", "scandi", "all-new-products"),
    ("www.apc.fr", "french", "new-arrivals-women"),
    ("www.rouje.com", "french", "new-in"),
    ("www.agolde.com", "designer", "womens-new-arrivals"),
    ("www.r13denim.com", "designer", "new-arrivals"),
    ("www.citizensofhumanity.com", "designer", "womens-new-arrivals"),
    ("www.toteme.com", "scandi", "new-in"),
    ("www.staud.clothing", "american", "new-in"),
    ("www.byfar.com", "designer", "new-arrivals"),
    ("madhappy.com", "american", "new-arrivals"),
    ("www.sportyandrich.com", "american", "new-arrivals"),
    ("www.aimeleondore.com", "american", "new-arrivals"),
    ("www.rowingblazers.com", "american", "new-arrivals"),
    ("www.kith.com", "multi", "new-arrivals"),
    ("www.everlane.com", "american", "womens-new-arrivals"),
    ("www.outdoorvoices.com", "active", "m-new-arrivals"),
    ("www.allbirds.com", "american", "womens-new-arrivals"),
    ("www.cuyana.com", "american", "new-arrivals"),
    ("www.loefflerrandall.com", "designer", "new-arrivals"),
    ("www.ullajohnson.com", "designer", "new-arrivals"),
    ("www.loveshackfancy.com", "american", "new-arrivals"),
    ("www.faithfullthebrand.com", "american", "new-arrivals"),
    ("www.hommegirls.com", "american", "new"),
    ("www.stussy.com", "street", ("new-arrivals", "new", "new-in", "new-arrivals-men")),
    ("www.buckmason.com", "american", "mens-new-arrivals"),   # read through its Markdown pages
    # US streetwear that ships to Korea (checked 2026-12-02). Stores without a known
    # new-arrivals handle fall back to the most recently published products.
    ("fearofgod.com", "street", ("new-arrivals", "new", "essentials-new-arrivals")),
    ("denimtears.com", "street", ("new-arrival", "new-arrivals")),
    ("hellstar.com", "street", ("new-arrivals", "new")),
    ("kingspider.co", "street", ("new-arrivals", "new")),
    ("gallerydept.com", "street", ("new-in", "new-arrivals")),
    ("ericemanuel.com", "street", ("new", "new-arrivals")),
    ("noahny.com", "street", ("aw26-new-arrivals", "new-arrivals", "new")),
    ("wearebraindead.com", "street", ("new-arrivals", "new", "fw26")),
    ("bbcicecream.com", "street", ("new-arrivals", "new")),
    ("pleasuresnow.com", "street", ("new-arrivals", "new")),
    ("awakenyclothing.com", "street", ("new-arrivals", "new")),
    ("www.abercrombie.com", "american", "mens-new-arrivals"),   # read from data/abercrombie.json (local task)
]

# a men's New Arrivals collection read as well, for stores whose main one is women's or mostly women's
MEN_NEW = {
    "www.citizensofhumanity.com": "mens-new-arrivals",
    "www.allbirds.com": "mens-new-arrivals",
    "www.apc.fr": "new-arrivals-men",
    "www.everlane.com": "mens-new-this-week",
    "www.agolde.com": "agolde-mens-new-arrivals",
    "www.aloyoga.com": "mens-new-arrivals",
}
# who a store sells to when a product says nothing: W women, M men, U everyone
STORE_GENDER = {
    "www.staud.clothing": "W", "www.loveshackfancy.com": "W", "www.faithfullthebrand.com": "W",
    "www.ullajohnson.com": "W", "www.khaite.com": "W", "www.loefflerrandall.com": "W",
    "www.rouje.com": "W", "www.byfar.com": "W", "www.stinegoya.com": "W", "www.toteme.com": "W",
    "www.cuyana.com": "W", "www.hommegirls.com": "W", "www.aimeleondore.com": "M",
    # menswear-led stores that put no gender on their products
    "www.kith.com": "M", "www.stussy.com": "M", "fearofgod.com": "M", "denimtears.com": "M", "hellstar.com": "M",
    "kingspider.co": "M", "gallerydept.com": "M", "ericemanuel.com": "M", "noahny.com": "M",
    "wearebraindead.com": "M", "bbcicecream.com": "M", "pleasuresnow.com": "M", "awakenyclothing.com": "M",
}
# stores that mark gender in the product handle rather than in tags: (pattern, {captured letter: gender})
HANDLE_GENDER = {
    "www.apc.fr": (re.compile(r"-([fhm])\d{5}(?:-\d+)?$"), {"f": "W", "h": "M", "m": "U"}),   # femme, homme, mixte
    "www.outdoorvoices.com": (re.compile(r"^([wm])-"), {"w": "W", "m": "M"}),
}
# a new-arrivals collection is stale when the store's newest product is more than STALE_DAYS
# newer than anything in it; then products published in the last FRESH_DAYS days that are
# newer than the collection go ahead of it, newest first
STALE_DAYS = 5
FRESH_DAYS = 14
MIN_PER_GENDER = 10   # sale items of each of women's and men's kept per band, when the store has them

# display names for stores whose own name is all caps, lower case or abbreviated
BRAND_NAME = {
    "denimtears.com": "Denim Tears", "gallerydept.com": "Gallery Dept", "ericemanuel.com": "Eric Emanuel",
    "hellstar.com": "Hellstar", "kingspider.co": "Sp5der", "noahny.com": "Noah",
}

MIN_PCT = 20           # sale threshold
TOP_PER_BAND = 25      # sale items kept per store in each discount band (50%+, 30-49%, 20-29%), deepest first
MAX_PAGES = 20         # catalog pages per store (250 products each, so up to 5,000)
NEW_PER_BRAND = 24     # new-arrival items kept per store
DROP_MIN = 0.05        # price drop: 5%+ below the previous run
DROP_KEEP_DAYS = 7
DROP_KEEP_MAX = 1500    # drops written to the file (about 450 KB)
HISTORY_ROWS = 400     # about 100 days at 4 runs a day
UA = "Mozilla/5.0 (compatible; SHOPIQ-sale-monitor/1.1; +https://github.com/ebbf0217/shopiq-)"
DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")


# ---------- helpers

def get_json(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=25) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < tries - 1:
                time.sleep(10 * (i + 1))
                continue
            raise
    return None


def get_text(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/markdown, text/plain"})
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < tries - 1:
                time.sleep(10 * (i + 1))
                continue
            raise
    return ""


def load(name, default):
    try:
        with open(os.path.join(DATA, name), encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, ValueError):
        return default


def save(name, obj, compact=False):
    with open(os.path.join(DATA, name), "w", encoding="utf-8") as f:
        if compact:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(obj, f, ensure_ascii=False, indent=1)


def parse_ts(s):
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(timezone.utc)
    except (AttributeError, ValueError):
        return None


def image(p):
    if p.get("img"):   # stores read outside Shopify carry a ready image address
        return p["img"]
    src = (p.get("images") or [{}])[0].get("src", "")
    return src + ("&" if "?" in src else "?") + "width=400" if src else ""


JUNK = re.compile(r"\btest(ing)?\b|gift ?card|e-?gift|do not (buy|purchase)", re.I)


def variant_prices(p):
    """[(price, compare_at_price or 0)] for variants with a price; empty for store test items and gift cards."""
    if JUNK.search(p.get("title", "")) or JUNK.search(p.get("product_type", "")):
        return []
    out = []
    for v in p.get("variants", []):
        try:
            price = float(v.get("price") or 0)
            compare = float(v.get("compare_at_price") or 0)
        except ValueError:
            continue
        if price > 0:
            out.append((price, compare))
    return out


def best_markdown(vps):
    """(pct, price, compare) of the deepest markdown, or None."""
    best = None
    for price, compare in vps:
        if compare > price:
            pct = round((1 - price / compare) * 100)
            if best is None or pct > best[0]:
                best = (pct, price, compare)
    return best


# ---------- gender and category

# letters on either side decide the boundary, so Gender_Men, mens_tops and 0516mens count;
# "mens" and "womens" may also run straight into the next word (mensaccessories, womenswear)
G_W = re.compile(r"(?<![a-z])(?:all)?(?:womens[a-z]*|(?:women(?:'s)?|woman|female|ladies|femme)(?![a-z]))", re.I)
G_M = re.compile(r"(?<![a-z])(?:all)?(?:mens[a-z]*|(?:men(?:'s)?|man|male|homme)(?![a-z]))", re.I)
G_U = re.compile(r"(?<![a-z])(?:unisex|mixte)(?![a-z])", re.I)
CATS = [  # first match wins, so the order matters (swim before tops, jeans before boots, sweatpants before sweaters)
    ("Swim", r"swim|bikini|maillot|one[- ]piece|rash ?guard|bathing suit|boardshort"),
    ("Dresses", r"dress|gown|jumpsuit|romper|robe\b|robes"),
    ("Bottoms", r"pant|trouser|jean|denim|short|skirt|legging|jogger|culotte|jupe|pantalon|bottom"),
    ("Outerwear", r"coat|jacket|blazer|parka|puffer|vest|gilet|outerwear|sherpa|trench|anorak|manteau|veste|shacket"),
    ("Knitwear", r"sweater|knit|cardigan|pullover|hoodie|sweatshirt|crewneck|fleece|quarter zip|maille|pull\b"),
    ("Tops", r"top|tee|t-shirt|shirt|blouse|tank|polo|bodysuit|rugby|cami|bra\b|bralette|haut|chemise|long ?sleeve|shortsleeve|henley|turtleneck"),
    ("Shoes", r"shoe|boot|sneaker|sandal|loafer|mule|heel|footwear|flat|slide|clog|pump|runner|cruiser|chaussure|slipper|mary jane"),
    ("Bags", r"bag|tote|clutch|handbag|backpack|\bsac\b|pouch|crossbody|hobo|duffel"),
    ("Accessories", r"hat|caps?\b|beanie|tie\b|headband|scrunchie|belt|scarf|sock|jewel|earring|necklace|bracelet|ring\b|sunglass|wallet|accessor|glove|leather goods|card holder|keychain|charm|umbrella|watch|montre|echarpe|écharpe|bonnet"),
]
CATS = [(name, re.compile(rx, re.I)) for name, rx in CATS]
# home goods and beauty that some fashion stores also sell: kept out of sale, new-in and price drops
NOT_FASHION = re.compile(r"\b(duvet|sheet set|crib sheet|fitted sheet|pillow\w*|sham|towel|wash ?cloth|bedding|blanket|"
                         r"candle|diffuser|mist|fragrance|perfume|eau de|serum|lotion|cleanser|skincare|gift card|"
                         r"mug|sticker|poster|skateboard deck)\b", re.I)


def is_fashion(p):
    return not NOT_FASHION.search(" ".join([p.get("product_type") or "", p.get("title") or ""]))


def keep_by_band(sale):
    """The deepest TOP_PER_BAND items of each discount band, so every band has products to show,
    plus enough further items that women's and men's each have MIN_PER_GENDER in the band."""
    bands = ([i for i in sale if i["pct"] >= 50], [i for i in sale if 30 <= i["pct"] < 50], [i for i in sale if i["pct"] < 30])
    out = []
    for b in bands:
        kept = b[:TOP_PER_BAND]
        for g in ("W", "M"):
            short = MIN_PER_GENDER - sum(1 for i in kept if i["g"] == g)
            if short > 0:
                kept = kept + [i for i in b[TOP_PER_BAND:] if i["g"] == g][:short]
        out.extend(kept)
    return sorted(out, key=lambda x: -x["pct"])


def store_blocks(brand, domain, cat, currency, prices, sale, arrivals, collection):
    """(summary, new_block): what a scanner returns for the sale file and the new-in file."""
    sale.sort(key=lambda x: -x["pct"])
    pcts = [i["pct"] for i in sale]   # deepest first
    summary = {"brand": brand, "domain": domain, "cat": cat, "currency": currency,
               "checked": len(prices), "on_sale": len(sale),
               "max_pct": pcts[0] if pcts else 0,
               "median_pct": pcts[(len(pcts) - 1) // 2] if pcts else 0,
               "top": keep_by_band(sale)}
    new_block = {"brand": brand, "domain": domain, "cat": cat, "currency": currency,
                 "collection": collection, "items": arrivals}
    return summary, new_block


def classify(p, domain, force_g=None):
    """(gender, category) for a Shopify product. Gender W/M/U, category one of CATS or Other."""
    tags = p.get("tags") or []
    if isinstance(tags, str):
        tags = tags.split(",")
    ptype = p.get("product_type") or ""
    head = " ".join([ptype, p.get("title") or "", p.get("handle") or ""])
    text = head + " " + " ".join(t for t in tags if len(t) < 30)
    g = force_g
    if not g:
        w, m = bool(G_W.search(text)), bool(G_M.search(text))
        g = "U" if G_U.search(text) or (w and m) else "W" if w else "M" if m else None
        if not g and domain in HANDLE_GENDER:
            rx, letters = HANDLE_GENDER[domain]
            hit = rx.search(p.get("handle") or "")
            g = letters[hit.group(1)] if hit else None
        g = g or STORE_GENDER.get(domain, "U")
    c = "Other"
    for field in (ptype, p.get("title") or "", " ".join(tags)):
        hit = next((name for name, rx in CATS if rx.search(field)), None)
        if hit:
            c = hit
            break
    return g, c


# ---------- per store

def fetch_catalog(domain):
    products = []
    for page in range(1, MAX_PAGES + 1):
        data = get_json(f"https://{domain}/products.json?limit=250&page={page}") or {}
        batch = data.get("products", [])
        products.extend(batch)
        if len(batch) < 250:
            break
        time.sleep(1)
    return products


def scan(domain, cat, new_handle):
    meta = get_json(f"https://{domain}/meta.json") or {}
    brand = (meta.get("name") or domain.replace("www.", "")).split("|")[0].split(" - ")[0].strip()
    brand = BRAND_NAME.get(domain, brand)
    currency = meta.get("currency", "")
    products = fetch_catalog(domain)

    sale, prices, info = [], {}, {}
    for p in products:
        handle = p.get("handle", "")
        vps = variant_prices(p)
        if not handle or not vps:
            continue
        prices[handle] = min(v[0] for v in vps)
        info[handle] = p
        md = best_markdown(vps)
        if md and md[0] >= MIN_PCT and is_fashion(p):
            g, c = classify(p, domain)
            sale.append({"title": p.get("title", ""), "pct": md[0], "price": md[1], "compare": md[2],
                         "url": f"https://{domain}/products/{handle}", "img": image(p), "g": g, "c": c})

    # the brand's own new-arrivals collection, kept in the brand's order
    candidates = new_handle if isinstance(new_handle, tuple) else (new_handle,)
    new_handle, first = candidates[0], None
    for h in candidates:  # the first handle that answers with products wins
        try:
            got = get_json(f"https://{domain}/collections/{h}/products.json?limit={NEW_PER_BRAND}") or {}
        except Exception as e:
            print(f"skip {domain}/{h}: {e}", file=sys.stderr)
            continue
        if got.get("products"):
            new_handle, first = h, got
            break
    if first is None:
        # no new-arrivals collection answered: use the most recently published products instead
        newest = sorted(products, key=lambda p: p.get("published_at") or p.get("created_at") or "", reverse=True)
        first, new_handle = {"products": newest[:NEW_PER_BRAND]}, "all"
    else:
        # a collection the brand has stopped updating: recent releases it leaves out go ahead of it
        ts = lambda p: parse_ts(p.get("published_at") or p.get("created_at"))
        floor = datetime.now(timezone.utc) - timedelta(days=FRESH_DAYS)
        listed = {p.get("handle") for p in first["products"]}
        coll_newest = max((ts(p) for p in first["products"] if ts(p)), default=floor)
        fresh = [p for p in products if p.get("handle") not in listed and is_fashion(p)
                 and ts(p) and ts(p) > max(coll_newest, floor)]
        if fresh and max(ts(p) for p in fresh) - coll_newest > timedelta(days=STALE_DAYS):
            fresh.sort(key=ts, reverse=True)
            print(f"{domain}: collection {new_handle} is stale, {len(fresh)} newer products put first",
                  file=sys.stderr)
            first = {"products": (fresh + first["products"])[:NEW_PER_BRAND]}
    gender_of = lambda h: "W" if re.search(r"women|^w-", h) else "M" if re.search(r"(^|-)m(en)?(s)?-|-men$", h) else None
    colls = [(new_handle, gender_of(new_handle), first)]
    if domain in MEN_NEW:
        colls.append((MEN_NEW[domain], "M", None))
    arrivals, seen = [], set()
    for handle_, force_g, coll in colls:
        if coll is None:
            try:
                coll = get_json(f"https://{domain}/collections/{handle_}/products.json?limit={NEW_PER_BRAND}") or {}
            except Exception as e:  # a missing second collection must not drop the store
                print(f"skip {domain}/{handle_}: {e}", file=sys.stderr)
                continue
        for p in coll.get("products", []):
            vps = variant_prices(p)
            if not vps or not is_fashion(p) or p.get("handle") in seen:
                continue
            seen.add(p.get("handle"))
            md = best_markdown(vps)
            g, c = classify(p, domain, force_g)
            arrivals.append({"title": p.get("title", ""), "price": min(v[0] for v in vps),
                             "compare": md[2] if md else None, "type": p.get("product_type", ""),
                             "url": f"https://{domain}/products/{p.get('handle', '')}", "img": image(p),
                             "g": g, "c": c})

    return (*store_blocks(brand, domain, cat, currency, prices, sale, arrivals,
                          f"https://{domain}/collections/{new_handle}"), prices, info)


# ---------- Buck Mason (headless store, Markdown product pages)

BM = "www.buckmason.com"
BM_GENDER = {"men": "M", "women": "W", "unisex": "U"}
MONEY = r"\$([0-9][0-9,]*(?:\.[0-9]+)?)"


def md_front(md):
    """YAML front matter of a Markdown page as a flat dict of strings."""
    out = {}
    m = re.match(r"---\n(.*?)\n---", md, re.S)
    for line in (m.group(1).splitlines() if m else []):
        k, _, v = line.partition(":")
        v = v.strip()
        if v.startswith('"') and v.endswith('"'):
            v = v[1:-1].replace('\\"', '"')
        out[k.strip()] = v
    return out


def md_product(handle):
    md = get_text(f"https://{BM}/products/{handle}.md")
    fm = md_front(md)
    line = re.search(r"^- Price: (.+)$", md, re.M)
    prices = [float(x.replace(",", "")) for x in re.findall(MONEY, line.group(1))] if line else []
    if not prices:
        return None
    # a marked-down colorway would show its old price struck through or as "was $X"
    olds = [float(x.replace(",", "")) for x in re.findall(r"(?:~~|[Ww]as )" + MONEY, md)]
    return {"handle": handle, "title": fm.get("title") or handle, "price": min(prices), "compare": max(olds or [0]),
            "img": fm.get("image", ""), "g": BM_GENDER.get(fm.get("gender", ""), "U"),
            "product_type": fm.get("category", "")}


def md_collection(handle):
    """Product handles listed on a collection page, in the brand's order."""
    md = get_text(f"https://{BM}/collections/{handle}.md")
    sec = md.split("## Product lines", 1)[-1]
    return re.findall(r"\]\(https://www\.buckmason\.com/products/([^)/.]+)\)", sec)


def scan_buckmason(domain, cat, new_handle):
    index = get_text(f"https://{BM}/llms.txt")
    block = index.split("## Product lines", 1)[-1].split("\n## ", 1)[0]
    handles = list(dict.fromkeys(re.findall(r"/products/([^)/]+)\.md\)", block)))
    if not handles:
        raise RuntimeError("no product lines in llms.txt")

    def one(h):
        try:
            return md_product(h)
        except Exception as e:  # one page failing must not drop the store
            print(f"skip {BM}/{h}: {e}", file=sys.stderr)
            return None
    with ThreadPoolExecutor(max_workers=4) as pool:
        items = [x for x in pool.map(one, handles) if x]

    sale, prices, info = [], {}, {}
    for it in items:
        # shaped like a Shopify product so classify(), image() and the drop check work unchanged
        p = {"title": it["title"], "handle": it["handle"], "product_type": it["product_type"], "tags": [],
             "images": [{"src": it["img"]}] if it["img"] else [], "gender": it["g"]}
        info[it["handle"]] = p
        prices[it["handle"]] = it["price"]
        it["c"] = classify(p, BM, it["g"])[1]
        if it["compare"] > it["price"]:
            pct = round((1 - it["price"] / it["compare"]) * 100)
            if pct >= MIN_PCT:
                sale.append({"title": it["title"], "pct": pct, "price": it["price"], "compare": it["compare"],
                             "url": f"https://{BM}/products/{it['handle']}", "img": image(p),
                             "g": it["g"], "c": it["c"]})

    by_handle = {it["handle"]: it for it in items}
    arrivals = []
    for coll in ("mens-new-arrivals", "womens-new-arrivals"):
        try:
            order = md_collection(coll)
        except Exception as e:
            print(f"skip {BM}/{coll}: {e}", file=sys.stderr)
            continue
        for h in [h for h in order if h in by_handle][:NEW_PER_BRAND]:
            it = by_handle[h]
            arrivals.append({"title": it["title"], "price": it["price"], "compare": None, "type": it["product_type"],
                             "url": f"https://{BM}/products/{h}", "img": image(info[h]), "g": it["g"], "c": it["c"]})

    return (*store_blocks("Buck Mason", BM, cat, "USD", prices, sale, arrivals,
                          f"https://{BM}/collections/{new_handle}"), prices, info)


# ---------- Abercrombie & Fitch (not Shopify; a task on the owner's PC saves its listing pages)

ANF = "www.abercrombie.com"
ANF_MAX_AGE_DAYS = 4   # an older file means the local task stopped: drop the store rather than show stale prices


def scan_abercrombie(domain, cat, new_handle):
    saved = load("abercrombie.json", {})
    at = parse_ts(saved.get("fetched_at"))
    if not at or (datetime.now(timezone.utc) - at).days >= ANF_MAX_AGE_DAYS:
        raise RuntimeError("abercrombie.json missing or older than %d days" % ANF_MAX_AGE_DAYS)
    currency = saved.get("currency", "USD")

    sale, new, prices, info = [], [], {}, {}
    for key, rows in (("sale", sale), ("new", new)):
        for it in saved.get(key, []):
            # shaped like a Shopify product so classify() and the drop check work unchanged
            p = {**it, "product_type": "", "tags": [], "gender": it["g"]}
            if not is_fashion(p):
                continue
            info[it["handle"]] = p
            prices[it["handle"]] = it["price"]
            rows.append({"title": it["title"], "price": it["price"], "compare": it.get("compare"),
                         "url": it["url"], "img": image(p), "g": it["g"], "c": classify(p, domain, it["g"])[1]})
    sale = [{**i, "pct": md[0]} for i in sale
            for md in [best_markdown([(i["price"], i["compare"] or 0)])] if md and md[0] >= MIN_PCT]
    # the brand's own order, NEW_PER_BRAND for each of men's and women's
    arrivals = [{**i, "type": ""} for g in ("M", "W") for i in [a for a in new if a["g"] == g][:NEW_PER_BRAND]]
    return (*store_blocks("Abercrombie & Fitch", domain, cat, currency, prices, sale, arrivals,
                          f"https://{domain}/shop/wd/{new_handle}"), prices, info)


SCANNERS = {BM: scan_buckmason, ANF: scan_abercrombie}


# ---------- main

def migrate_prices(old):
    """Older prices.json was {product_url: price}; now it is {domain: {handle: price}}."""
    if not old or all(isinstance(v, dict) for v in old.values()):
        return old
    out = {}
    for url, price in old.items():
        try:
            domain, handle = url.split("://", 1)[1].split("/products/", 1)
        except (IndexError, ValueError):
            continue
        out.setdefault(domain, {})[handle] = price
    return out


def main():
    now_dt = datetime.now(timezone.utc).replace(microsecond=0)
    now = now_dt.isoformat()
    os.makedirs(DATA, exist_ok=True)
    prev_prices = migrate_prices(load("prices.json", {}))
    prev_drop_file = load("price_drops.json", {})

    brands, new_in, failed, prices, drops = [], [], [], {}, []
    infos = {}
    for domain, cat, new_handle in STORES:
        try:
            summary, new_block, store_prices, info = SCANNERS.get(domain, scan)(domain, cat, new_handle)
        except Exception as e:  # one store failing must not stop the run
            failed.append(domain)
            print(f"skip {domain}: {e}", file=sys.stderr)
            continue
        if not summary["checked"]:
            failed.append(domain)
            continue
        brands.append(summary)
        new_in.append(new_block)
        prices[domain] = store_prices
        infos[domain] = info
        old_store = prev_prices.get(domain, {})
        for handle, new in store_prices.items():
            old = old_store.get(handle)
            if old and new <= old * (1 - DROP_MIN) and is_fashion(info[handle]):
                p = info[handle]
                g, c = classify(p, domain, p.get("gender"))
                drops.append({"title": p.get("title", ""), "brand": summary["brand"], "g": g, "c": c,
                              "currency": summary["currency"],
                              "url": p.get("url") or f"https://{domain}/products/{handle}",
                              "img": image(p), "old": old, "new": new,
                              "pct": round((1 - new / old) * 100), "detected_at": now})
        time.sleep(2)

    if not brands:
        print("no store answered; keeping previous data", file=sys.stderr)
        sys.exit(1)

    # keep stores that failed this run in the price baseline, so the next run can still compare them
    for domain in failed:
        if domain in prev_prices:
            prices[domain] = prev_prices[domain]

    # price drops: keep the last DROP_KEEP_DAYS days, newest detection wins per product
    merged = {}
    for d in prev_drop_file.get("items", []):
        t = parse_ts(d.get("detected_at"))
        if t and (now_dt - t).days < DROP_KEEP_DAYS:
            merged[d["url"]] = d
    for d in drops:
        merged[d["url"]] = d
    merged = {u: d for u, d in merged.items() if not NOT_FASHION.search(d.get("title", ""))}
    # drops recorded before items carried gender/category: fill them from the current catalog
    for d in merged.values():
        if "g" not in d:
            try:
                domain, handle = d["url"].split("://", 1)[1].split("/products/", 1)
            except (IndexError, ValueError):
                continue
            p = infos.get(domain, {}).get(handle)
            if p:
                d["g"], d["c"] = classify(p, domain)
    drop_all = sorted(merged.values(), key=lambda d: (d["detected_at"], d["pct"]), reverse=True)
    drop_list = drop_all[:DROP_KEEP_MAX]   # the file keeps the newest; "total" still counts every drop
    runs = prev_drop_file.get("runs_compared", 0) + (1 if prev_prices else 0)
    save("price_drops.json", {
        "fetched_at": now,
        "tracking_since": prev_drop_file.get("tracking_since") or now,
        "runs_compared": runs,
        "products_tracked": sum(len(v) for v in prices.values()),
        "new_this_run": len(drops),
        "total": len(drop_all),
        "items": drop_list,
    })
    save("prices.json", prices, compact=True)

    brands.sort(key=lambda b: (-b["on_sale"], -b["max_pct"]))
    save("sales.json", {"fetched_at": now, "min_pct": MIN_PCT, "brands": brands, "failed": failed})
    save("arrivals.json", {"fetched_at": now, "per_brand": NEW_PER_BRAND, "brands": new_in})

    history = load("history.json", [])
    history.append({"at": now, "brands": {b["brand"]: [b["on_sale"], b["max_pct"]] for b in brands}})
    save("history.json", history[-HISTORY_ROWS:], compact=True)

    print(f"{len(brands)} stores ok, {len(failed)} failed {failed}; "
          f"{sum(len(v) for v in prices.values())} products tracked, {len(drops)} new price drops")


if __name__ == "__main__":
    main()
