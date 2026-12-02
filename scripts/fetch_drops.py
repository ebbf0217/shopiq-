"""Collect the weekly droplists of Supreme and Palace.

Neither brand runs a public product feed: shop.supreme.com and palaceskateboards.com
answer automated requests with a bot check. The weekly droplists are published by
the community sites SupremeCommunity and PalaceCommunity, whose item cards carry the
name, US price, category, image and community votes. robots.txt on both allows
these pages (only /api/, /admin/, /submit/ are closed).

Runs with fetch_sales.py in GitHub Actions (standard library only).

Output: data/releases.json  latest and previous droplist per brand
"""
import html
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone

SOURCES = [
    {"brand": "Supreme", "source": "SupremeCommunity", "base": "https://www.supremecommunity.com",
     "shop": "https://shop.supreme.com", "index": "/droplists/"},
    {"brand": "Palace", "source": "PalaceCommunity", "base": "https://www.palacecmty.com",
     "shop": "https://shop-usa.palaceskateboards.com", "index": "/droplists/"},
]
WEEKS = 2          # droplists kept per brand: the newest and the one before
UA = "Mozilla/5.0 (compatible; SHOPIQ-drop-monitor/1.0; +https://github.com/ebbf0217/shopiq-)"
DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")

ATTR = re.compile(r'data-([a-z-]+)="([^"]*)"')


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read().decode("utf-8", "replace")


def droplist_links(src):
    """[(date, path)] newest first, from the brand's droplist index."""
    page = get(src["base"] + src["index"])
    seen = {}
    for path, date in re.findall(r'href="(/[^"]*/droplist/(\d{4}-\d{2}-\d{2})/)"', page):
        seen.setdefault(date, path)
    return sorted(seen.items(), reverse=True)


def parse_week(src, date, path):
    page = get(src["base"] + path)
    title = re.search(r"<title>(.*?)</title>", page, re.S)
    week = re.search(r"Week (\d+)", title.group(1)) if title else None
    season = re.search(r"/(?:season|collections)/([a-z0-9-]+)/droplist/", path)
    items = []
    # every card opens with data-* attributes, then an <img> with the picture
    grid = page.split('id="items-grid-default"', 1)[-1]
    for chunk in grid.split('<div class="item-card"')[1:]:
        head, _, body = chunk.partition(">")
        a = dict(ATTR.findall(head))
        img = re.search(r'<img src="([^"]+)"', body[:3000])
        try:
            price = float(a.get("price") or 0) or None
        except ValueError:
            price = None
        items.append({
            "title": html.unescape(a.get("name", "")),
            "category": html.unescape(a.get("category", "")),
            "price": price,
            "votes": int(a["votes"]) if a.get("votes", "").lstrip("-").isdigit() else 0,
            "img": img.group(1) if img else "",
            "url": src["base"] + a.get("href", path),
        })
    items = [i for i in items if i["title"]]
    items.sort(key=lambda i: -i["votes"])
    return {"date": date, "week": int(week.group(1)) if week else None,
            "season": re.sub(r"([a-z])([0-9]{4})", lambda m: m.group(1) + " " + m.group(2), season.group(1).replace("-", " ")).title() if season else "",
            "url": src["base"] + path, "items": items}


def main():
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    try:
        with open(os.path.join(DATA, "releases.json"), encoding="utf-8") as f:
            prev = {b["brand"]: b for b in json.load(f).get("brands", [])}
    except (FileNotFoundError, ValueError):
        prev = {}

    brands, failed = [], []
    for src in SOURCES:
        try:
            weeks = []
            for date, path in droplist_links(src)[:WEEKS]:
                w = parse_week(src, date, path)
                if w["items"]:
                    weeks.append(w)
                time.sleep(1)
            if not weeks:
                raise RuntimeError("no droplist with items")
            brands.append({"brand": src["brand"], "source": src["source"], "source_url": src["base"] + src["index"],
                           "shop": src["shop"], "checked": now, "weeks": weeks})
        except Exception as e:  # keep last run's data for a brand that did not answer
            print(f"skip {src['brand']}: {e}", file=sys.stderr)
            failed.append(src["brand"])
            if src["brand"] in prev:
                brands.append(prev[src["brand"]])

    if len(failed) == len(SOURCES):
        # leave the file untouched, so the page keeps showing when the lists were really last read
        print("no droplist answered; keeping previous data", file=sys.stderr)
        sys.exit(1)
    with open(os.path.join(DATA, "releases.json"), "w", encoding="utf-8") as f:
        json.dump({"fetched_at": now, "brands": brands, "failed": failed}, f, ensure_ascii=False, indent=1)
    print("; ".join(f"{b['brand']} {[(w['date'], len(w['items'])) for w in b['weeks']]}" for b in brands))


if __name__ == "__main__":
    main()
