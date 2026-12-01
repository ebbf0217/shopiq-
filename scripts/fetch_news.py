"""Collect recent fashion and retail news from public RSS feeds.

Runs with fetch_sales.py in GitHub Actions. Each article keeps only its
headline, source, date and link (no article text or images), plus tags:
brands SHOPIQ follows that the headline mentions, and a topic
(sale/retail, collab/launch). Output: data/news.json.
"""
import email.utils
import html
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

FEEDS = [
    ("WWD", "https://wwd.com/feed/"),
    ("Business of Fashion", "https://www.businessoffashion.com/arc/outboundfeeds/rss/"),
    ("Vogue", "https://www.vogue.com/feed/rss"),
    ("Fashionista", "https://fashionista.com/.rss/full/"),
    ("Hypebeast", "https://hypebeast.com/feed"),
    ("Highsnobiety", "https://www.highsnobiety.com/feed/"),
    ("Glossy", "https://www.glossy.co/feed/"),
    ("Modern Retail", "https://www.modernretail.co/feed/"),
    ("Retail Dive", "https://www.retaildive.com/feeds/news/"),
    ("Footwear News", "https://footwearnews.com/feed/"),
]
# Korean fashion news through Google News search feeds (last 7 days). Each item
# names its real publisher in <source>, which is what we show.
GN = "https://news.google.com/rss/search?hl=ko&gl=KR&ceid=KR:ko&q="
KR_FEEDS = [
    ("KR: 패션 협업", GN + "%ED%8C%A8%EC%85%98+%ED%98%91%EC%97%85+when:7d"),
    ("KR: 콜라보 출시", GN + "%EC%BD%9C%EB%9D%BC%EB%B3%B4+%EC%BB%AC%EB%A0%89%EC%85%98+%EC%B6%9C%EC%8B%9C+when:7d"),
    ("KR: 패션 브랜드 발매", GN + "%ED%8C%A8%EC%85%98+%EB%B8%8C%EB%9E%9C%EB%93%9C+%ED%95%9C%EC%A0%95%ED%8C%90+%EB%B0%9C%EB%A7%A4+when:7d"),
]
KR_KEEP = 60

BRANDS = [
    "A.P.C.", "Acne Studios", "Agolde", "Aimé Leon Dore", "Alo Yoga", "Arket", "Bottega Veneta",
    "By Far", "Calvin Klein", "Carhartt", "COS", "Citizens of Humanity", "Converse", "Dior",
    "Ganni", "Isabel Marant", "Jacquemus", "Khaite", "Kith", "Lemaire", "Loewe", "Lululemon",
    "Madewell", "Madhappy", "Maison Kitsuné", "Maison Margiela", "Miu Miu", "Nanushka", "New Balance",
    "Nike", "On Running", "Prada", "R13", "Reformation", "Rouje", "Rowing Blazers", "Sacai",
    "Saint Laurent", "Sandro", "Sézane", "SKIMS", "Sporty & Rich", "SSENSE", "Staud", "Stine Goya",
    "Supreme", "The Row", "Toteme", "Uniqlo", "Zara", "Mytheresa", "Net-a-Porter", "Farfetch",
    "Shopbop", "Gentle Monster", "Musinsa", "Louis Vuitton", "Gucci", "Chanel", "Hermès",
    "Balenciaga", "Comme des Garçons", "Coach", "Ralph Lauren", "Abercrombie", "Adidas", "H&M",
    "Mango", "Aritzia", "Marimekko", "Burberry", "Celine", "Valentino", "Ami Paris", "Patagonia",
]
TOPICS = {
    "sale": r"\b(sale|discount|markdown|promotion|black friday|cyber monday|price|tariff|resale|outlet)\b|할인|세일|관세",
    "collab": r"\b(collab\w*|capsule|drop|launch\w*|partner\w*|x\s)\b|협업|콜라보|컬래버|캡슐|출시|발매",
    "business": r"\b(revenue|sales growth|earnings|acquisition|acquire\w*|ipo|funding|profit|quarter|ceo|layoff\w*|stake)\b",
    "korea": r"\b(k-pop|korea\w*|seoul)\b",
}
UA = "Mozilla/5.0 (compatible; SHOPIQ-news/1.0; +https://github.com/ebbf0217/shopiq-)"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = 120
ARCHIVE_DAYS = 8      # rolling archive read by weekly_report.py


def norm(s):
    return re.sub(r"[^a-z0-9& ]", "", s.lower().replace("é", "e").replace("è", "e"))


BRAND_RE = [(b, re.compile(r"(?<![a-z0-9])" + re.escape(norm(b)) + r"(?![a-z0-9])")) for b in BRANDS]


def parse_date(s):
    try:
        return email.utils.parsedate_to_datetime(s).astimezone(timezone.utc)
    except Exception:
        return None


def main():
    seen, out, failed = set(), [], []
    for source, url in FEEDS + KR_FEEDS:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=20) as r:
                root = ET.fromstring(r.read())
        except Exception as e:
            failed.append(source)
            print(f"skip {source}: {e}", file=sys.stderr)
            continue
        for it in root.findall(".//item"):
            title = html.unescape(re.sub(r"\s+", " ", (it.findtext("title") or ""))).strip()
            src = source
            if source.startswith("KR:"):
                src = (it.findtext("source") or "").strip() or "Google News"
                title = re.sub(r"\s+-\s+" + re.escape(src) + r"$", "", title)
            link = (it.findtext("link") or "").strip()
            dt = parse_date(it.findtext("pubDate") or "")
            if not title or not link or not dt or link in seen:
                continue
            seen.add(link)
            t = norm(title)
            brands = [b for b, rx in BRAND_RE if rx.search(t)]
            topics = [k for k, rx in TOPICS.items() if re.search(rx, title.lower())]
            if re.search(r"[가-힣]", title) and "korea" not in topics:
                topics.append("korea")
            out.append({
                "title": title,
                "source": src,
                "url": link,
                "date": dt.replace(microsecond=0).isoformat(),
                "brands": brands,
                "topics": topics,
            })
    out.sort(key=lambda a: a["date"], reverse=True)
    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    with open(os.path.join(ROOT, "data", "news.json"), "w", encoding="utf-8") as f:
        keep = out[:KEEP]
        urls = {a["url"] for a in keep}
        keep += [a for a in out if "korea" in a["topics"] and a["url"] not in urls][:KR_KEEP]
        keep.sort(key=lambda a: a["date"], reverse=True)
        json.dump({"fetched_at": now, "articles": keep, "failed": failed}, f, ensure_ascii=False, indent=1)
    update_archive(out)
    print(f"{len(out)} articles from {len(FEEDS) - len(failed)} feeds; failed: {failed}")
    if not out:
        sys.exit(1)


def update_archive(fresh):
    """Merge this run's articles into data/news_archive.json, keeping the last ARCHIVE_DAYS days.

    Feeds only hold their latest items, so the weekly report needs this to see a full week.
    """
    path = os.path.join(ROOT, "data", "news_archive.json")
    try:
        with open(path, encoding="utf-8") as f:
            old = json.load(f).get("articles", [])
    except (OSError, ValueError):
        old = []
    cutoff = (datetime.now(timezone.utc) - timedelta(days=ARCHIVE_DAYS)).isoformat()
    by_url = {a["url"]: a for a in old}
    by_url.update({a["url"]: a for a in fresh})
    keep = sorted((a for a in by_url.values() if a["date"] >= cutoff), key=lambda a: a["date"], reverse=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"days": ARCHIVE_DAYS, "articles": keep}, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
