"""Collect recent fashion and retail news from public RSS feeds.

Runs with fetch_sales.py in GitHub Actions. Each article keeps only its
headline, source, date, link and the URL of the picture the feed ships with (no article text, no copied images), plus tags:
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

# Luxury collabs and limited editions: Google News searches in English and Korean
# (last 14 days). An article counts only when its headline names a luxury house
# below AND a collab / limited-edition word, so plain runway or earnings news stays out.
GN_EN = "https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q="
LUX_FEEDS = [
    ("LUX: collab", GN_EN + "(%22Louis+Vuitton%22+OR+Balenciaga+OR+Gucci+OR+Dior+OR+Prada+OR+Loewe+OR+%22Miu+Miu%22+OR+Hermes+OR+Chanel+OR+Fendi)+(collaboration+OR+collab+OR+capsule)+when:14d"),
    ("LUX: limited", GN_EN + "(%22Louis+Vuitton%22+OR+Balenciaga+OR+Gucci+OR+Dior+OR+%22Bottega+Veneta%22+OR+Moncler+OR+%22Saint+Laurent%22+OR+Celine+OR+Valentino+OR+Givenchy)+(%22limited+edition%22+OR+capsule+OR+drop)+when:14d"),
    ("LUX: Balenciaga", GN_EN + "Balenciaga+when:14d"),
    ("LUX: Louis Vuitton", GN_EN + "%22Louis+Vuitton%22+when:14d"),
    ("LUX: 명품 콜라보", GN + "%EB%AA%85%ED%92%88+%EC%BD%9C%EB%9D%BC%EB%B3%B4+when:14d"),
    ("LUX: 명품 한정판", GN + "%EB%AA%85%ED%92%88+%ED%95%9C%EC%A0%95%ED%8C%90+%EC%B6%9C%EC%8B%9C+when:14d"),
]
LUX_KEEP = 60
LUXURY = {  # English name: Korean spellings used in Korean headlines
    "Louis Vuitton": ["루이비통", "루이 비통"], "Balenciaga": ["발렌시아가"], "Gucci": ["구찌"],
    "Dior": ["디올"], "Chanel": ["샤넬"], "Hermès": ["에르메스"], "Prada": ["프라다"],
    "Miu Miu": ["미우미우"], "Loewe": ["로에베"], "Bottega Veneta": ["보테가 베네타", "보테가베네타"],
    "Celine": ["셀린느", "셀린"], "Saint Laurent": ["생로랑", "생 로랑"], "Fendi": ["펜디"],
    "Valentino": ["발렌티노"], "Givenchy": ["지방시"], "Burberry": ["버버리"], "Moncler": ["몽클레르"],
    "Versace": ["베르사체"], "Alexander McQueen": ["알렉산더 맥퀸", "알렉산더맥퀸"],
    "Maison Margiela": ["메종 마르지엘라", "메종마르지엘라"], "Jil Sander": ["질 샌더", "질샌더"],
    "Rick Owens": ["릭 오웬스", "릭오웬스"], "Loro Piana": ["로로피아나", "로로 피아나"],
    "Tiffany": ["티파니"], "Cartier": ["까르띠에"], "Comme des Garçons": ["꼼데가르송"],
    "Junya Watanabe": ["준야 와타나베"], "The Row": [], "Moynat": [], "Goyard": ["고야드"],
}
LUX_WORDS = (r"\b(collab\w*|capsule|limited[- ]edition|limited|exclusive|drop\w*|teams? up|partner\w*|"
             r"co-?branded|special edition|launch\w*|anniversary|\d+(st|nd|rd|th) anniversary|celebrat\w*|"
             r"damien hirst|murakami|kusama|keith haring|artist)\b|\sx\s|×|협업|콜라보|컬래버|한정판|한정|"
             r"캡슐|에디션|출시|발매|기념")
# money and corporate news that happens to use one of the words above ("shares drop", "partners with a hotel")
LUX_NOT = (r"\b(shares?|stocks?|sales slide|revenue|earnings|profit|chief|ceo|lawsuit|sued|cocktail|hotel|"
           r"restaurant|duty free|assistant|director|intern|manager|associate|hiring|biography|runway|"
           r"chocolates?|fragrances?|perfumes?|scents?|cologne|beauty|makeup|lipstick|skincare|candles?)\b|"
           r"주가|실적|매출|채용|향수|초콜릿|뷰티|화장품")


def similar(a, b):
    """True when two headlines share most of their words (one story under two outlets' headlines)."""
    wa, wb = set(re.findall(r"[a-z0-9가-힣]{3,}", a)), set(re.findall(r"[a-z0-9가-힣]{3,}", b))
    return bool(wa and wb) and len(wa & wb) / min(len(wa), len(wb)) >= 0.6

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
LUX_RE = [(b, re.compile(r"(?<![a-z0-9])" + re.escape(norm(b)) + r"(?![a-z0-9])"), ko) for b, ko in LUXURY.items()]


def luxury_of(title):
    """Luxury houses a headline names, in English or Korean."""
    t = norm(title)
    return [b for b, rx, ko in LUX_RE if rx.search(t) or any(k in title for k in ko)]


IMG_EXT = re.compile(r"\.(jpe?g|png|webp)(\?|$)", re.I)


def thumbnail(it):
    """URL of the picture a feed item ships with (media:thumbnail, media:content, enclosure,
    or the first <img> in its HTML), or "". Only the URL is stored: the page shows the
    publisher's own image and links to the article."""
    return small(_thumbnail(it))


def small(u):
    """Ask the publisher's image CDN for a thumbnail-sized copy where it supports one."""
    if "assets.vogue.com/photos/" in u:
        return u.replace("/master/pass/", "/master/w_480,c_limit/")
    if u.startswith("https://image-cdn.hypb.st/") and "?" not in u:
        return u + "?w=480&q=80"
    return u


def _thumbnail(it):
    els = list(it.iter())
    tag = lambda el: el.tag.split("}")[-1]
    for el in els:
        if tag(el) == "thumbnail" and el.get("url"):
            return el.get("url")
    for el in els:
        u = el.get("url") or ""
        if tag(el) == "content" and u and (el.get("medium") == "image" or el.get("type", "").startswith("image") or IMG_EXT.search(u)):
            return u
        if tag(el) == "enclosure" and u and el.get("type", "").startswith("image"):
            return u
    for el in els:
        if tag(el) in ("encoded", "description") and el.text:
            m = re.search(r'<img[^>]+src="(https?://[^"]+)"', el.text)
            if m:
                return html.unescape(m.group(1))
    return ""


def parse_date(s):
    try:
        return email.utils.parsedate_to_datetime(s).astimezone(timezone.utc)
    except Exception:
        return None


def main():
    seen, out, failed = set(), [], []
    for source, url in FEEDS + KR_FEEDS + LUX_FEEDS:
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
            if source.startswith(("KR:", "LUX:")):
                src = (it.findtext("source") or "").strip() or "Google News"
                title = re.sub(r"\s+-\s+" + re.escape(src) + r"$", "", title)
            link = (it.findtext("link") or "").strip()
            dt = parse_date(it.findtext("pubDate") or "")
            # Google News lists one story under many links: also drop repeated headlines
            key = norm(title)
            if not title or not link or not dt or link in seen or key in seen:
                continue
            seen.update((link, key))
            t = norm(title)
            brands = [b for b, rx in BRAND_RE if rx.search(t)]
            topics = [k for k, rx in TOPICS.items() if re.search(rx, title.lower())]
            if re.search(r"[가-힣]", title) and "korea" not in topics:
                topics.append("korea")
            lux = luxury_of(title)
            if lux and re.search(LUX_WORDS, title.lower()) and not re.search(LUX_NOT, title.lower()):
                if any("luxury" in a["topics"] and similar(t, norm(a["title"])) for a in out):
                    continue  # the same collab story again, from another outlet
                topics.append("luxury")
                brands += [b for b in lux if b not in brands]
            elif source.startswith("LUX:"):
                continue  # search hit that is not a luxury collab: keep it out of the general feed
            out.append({
                "title": title,
                "source": src,
                "url": link,
                "date": dt.replace(microsecond=0).isoformat(),
                "brands": brands,
                "topics": topics,
                "img": thumbnail(it) if it is not None else "",
            })
            if not out[-1]["img"].startswith("https://"):
                out[-1].pop("img")
    out.sort(key=lambda a: a["date"], reverse=True)
    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    with open(os.path.join(ROOT, "data", "news.json"), "w", encoding="utf-8") as f:
        keep = out[:KEEP]
        urls = {a["url"] for a in keep}
        keep += [a for a in out if "korea" in a["topics"] and a["url"] not in urls][:KR_KEEP]
        urls = {a["url"] for a in keep}
        keep += [a for a in out if "luxury" in a["topics"] and a["url"] not in urls][:LUX_KEEP]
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
