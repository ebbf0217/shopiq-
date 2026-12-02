"""Write the SHOPIQ Weekly issue for the past 7 days.

Runs every Monday in GitHub Actions. Reads the data the 3-hourly job already
collects (news archive, price drops, sale history) and writes:
  data/weekly/<YYYY-MM-DD>.json   one issue
  data/weekly/index.json          list of issues, newest first

The numbers (drops, sale counts) come straight from the data. Claude only
picks and summarizes the week's news, and may only link to articles it was
given. Without ANTHROPIC_API_KEY the issue is still written, with the top
headlines and no summaries.
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(DATA, "weekly")
MODEL = "claude-opus-5-5"
DAYS = 7
MAX_STORIES = 6


def load(name, default):
    try:
        with open(os.path.join(DATA, name), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def week_bounds(now):
    """The issue covers the 7 days before the run, labelled by the run date (KST)."""
    end = now
    start = now - timedelta(days=DAYS)
    kst = timezone(timedelta(hours=9))
    return start, end, end.astimezone(kst).date().isoformat()


def collect(start):
    since = start.isoformat()
    news = [a for a in load("news_archive.json", {}).get("articles", []) if a["date"] >= since]

    drops = [d for d in load("price_drops.json", {}).get("items", []) if d.get("detected_at", "") >= since]
    drops.sort(key=lambda d: d.get("pct", 0), reverse=True)

    # sale counts per brand: latest history row vs the first row inside the week
    hist = load("history.json", [])
    week = [h for h in hist if h["at"] >= since]
    sale_moves = []
    if week:
        first, last = week[0]["brands"], hist[-1]["brands"]
        names = {n.strip() for n in last}
        firsts = {n.strip(): v for n, v in first.items()}
        for n in sorted(names):
            now_n = last.get(n, last.get(n + " ", [0, 0]))[0]
            was_n = firsts.get(n, [0, 0])[0]
            if now_n or was_n:
                sale_moves.append({"brand": n, "was": was_n, "now": now_n, "change": now_n - was_n})
        sale_moves.sort(key=lambda m: abs(m["change"]), reverse=True)

    sales = load("sales.json", {})
    best = []
    for b in sales.get("brands", []):
        for p in b.get("top", [])[:2]:
            best.append({**p, "brand": b["brand"], "currency": b["currency"]})
    best.sort(key=lambda p: p["pct"], reverse=True)

    return news, drops, sale_moves, best


SECTIONS = ["Sale", "Collab", "Launch", "Business", "Retail", "Korea"]
TOPIC_SECTION = {"sale": "Sale", "collab": "Collab", "luxury": "Collab", "business": "Business", "korea": "Korea"}

SCHEMA = {
    "type": "object",
    "properties": {
        "headline": {"type": "string"},
        "intro": {"type": "string"},
        "stories": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "summary": {"type": "string"},
                    "why": {"type": "string"},
                    "section": {"type": "string", "enum": SECTIONS},
                    "cover_line": {"type": "string"},
                    "ids": {"type": "array", "items": {"type": "integer"}},
                },
                "required": ["title", "summary", "why", "section", "cover_line", "ids"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["headline", "intro", "stories"],
    "additionalProperties": False,
}

SYSTEM = """You edit SHOPIQ Weekly, a short newsletter for shoppers in Korea who buy from overseas fashion brands' official stores (Staud, Khaite, Toteme, A.P.C., Aimé Leon Dore, Kith and similar).

You get one week of fashion and retail headlines, each with an id. Pick the stories that matter most to this reader: brand news, collaborations and launches, sales and pricing, tariffs and shipping, retail business moves. Merge headlines about the same event into one story. Skip celebrity interviews and red-carpet items unless they are about a brand the reader follows.

Write plainly, without hype. You only have headlines, so do not invent details beyond what the headlines say; if a headline is unclear, describe it at the level of detail it gives. Every story must cite the ids of the headlines it is based on."""


def summarize(news):
    """Ask Claude for the news section. Returns (dict, model, None) or (None, None, reason)."""
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print("ANTHROPIC_API_KEY not set; writing the issue without summaries", file=sys.stderr)
        return None, None, "no API key"
    import anthropic

    lines = []
    for i, a in enumerate(news):
        tags = ", ".join(a.get("brands", []) + a.get("topics", []))
        lines.append(f"[{i}] {a['date'][:10]} | {a['source']} | {a['title']}" + (f" | tags: {tags}" if tags else ""))
    ship = load("shipping_kr.json", {}).get("stores", [])
    no_kr = [st["brand"] for st in ship if st.get("ships_to_kr") is False]
    facts = ("Stores that do not ship directly to Korea: " + ", ".join(no_kr) +
             ". Do not suggest ordering from these stores from Korea.\n\n") if no_kr else ""
    prompt = facts + (
        f"Headlines from the past {DAYS} days ({len(news)} in total):\n\n" + "\n".join(lines) +
        f"\n\nWrite this week's issue: a headline (under 12 words), a 2-3 sentence intro, and up to "
        f"{MAX_STORIES} stories, most important first. Each story: a short title, a 1-2 sentence summary, "
        "one sentence on why it matters to the reader, a section (Sale, Collab, Launch, Business, Retail or Korea), "
        "a cover line of at most 6 words for the magazine cover, and the ids it is based on."
    )
    client = anthropic.Anthropic()
    try:
        resp = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
            system=SYSTEM,
            messages=[{"role": "user", "content": prompt}],
        )
    except anthropic.APIStatusError as e:
        print(f"Claude API error {e.status_code}: {e.message}", file=sys.stderr)
        return None, None, f"API error {e.status_code}: {e.message}"[:300]
    except anthropic.APIConnectionError as e:
        print(f"Claude API connection error: {e}", file=sys.stderr)
        return None, None, "connection error"
    if resp.stop_reason in ("refusal", "max_tokens"):
        print(f"Claude stopped: {resp.stop_reason}", file=sys.stderr)
        return None, None, f"stopped: {resp.stop_reason}"
    text = next((b.text for b in resp.content if b.type == "text"), "")
    try:
        return json.loads(text), resp.model, None
    except ValueError:
        print("Claude returned invalid JSON", file=sys.stderr)
        return None, None, "invalid JSON"


def build_stories(ai, news):
    """Attach real links to Claude's stories; drop ids that are not in the list."""
    stories = []
    for s in ai.get("stories", [])[:MAX_STORIES]:
        links = []
        for i in s.get("ids", []):
            if isinstance(i, int) and 0 <= i < len(news):
                a = news[i]
                links.append({"title": a["title"], "source": a["source"], "url": a["url"]})
        if links:
            # the picture of the first linked article whose feed shipped one
            img = next((news[i].get("img") for i in s.get("ids", [])
                        if isinstance(i, int) and 0 <= i < len(news) and news[i].get("img")), "")
            stories.append({"title": s["title"], "summary": s["summary"], "why": s["why"], "links": links[:3], "img": img,
                            "section": s.get("section", ""), "cover_line": s.get("cover_line", "")})
    return stories


def fallback_stories(news):
    """No AI: the most relevant headlines (brand or topic tagged first)."""
    ranked = sorted(news, key=lambda a: (len(a.get("brands", [])) * 2 + len(a.get("topics", []))), reverse=True)
    return [{"title": a["title"], "summary": "", "why": "", "img": a.get("img", ""), "cover_line": "",
             "section": next((TOPIC_SECTION[t] for t in a.get("topics", []) if t in TOPIC_SECTION), ""),
             "links": [{"title": a["title"], "source": a["source"], "url": a["url"]}]}
            for a in ranked[:MAX_STORIES]]


def snapshot(news):
    """What the magazine's drops page shows: the week's most-voted Supreme and Palace items
    and the luxury collab headlines, frozen into the issue so back issues stay as they were."""
    rel = []
    for b in load("releases.json", {}).get("brands", []):
        w = (b.get("weeks") or [{}])[0]
        if w.get("items"):
            rel.append({"brand": b["brand"], "date": w.get("date"), "url": w.get("url"),
                        "items": [{k: i.get(k) for k in ("title", "price", "img", "url", "votes")} for i in w["items"][:4]]})
    lux = [{k: a.get(k) for k in ("title", "source", "url", "date", "img", "brands")}
           for a in news if "luxury" in a.get("topics", [])][:6]
    return rel, lux


def main():
    now = datetime.now(timezone.utc).replace(microsecond=0)
    start, end, issue_date = week_bounds(now)
    news, drops, sale_moves, best = collect(start)
    if not news:
        print("no news in the archive for this week", file=sys.stderr)
        sys.exit(1)

    ai, model, ai_error = summarize(news)
    releases, luxury = snapshot(news)
    try:
        with open(os.path.join(OUT, "index.json"), encoding="utf-8") as f:
            known = [i["date"] for i in json.load(f).get("issues", [])]
    except (OSError, ValueError):
        known = []
    number = len([d for d in known if d < issue_date]) + 1
    issue = {
        "date": issue_date,
        "number": number,
        "from": start.isoformat(),
        "to": end.isoformat(),
        "generated_at": now.isoformat(),
        "model": model,
        "ai_error": ai_error,
        "headline": ai["headline"] if ai else f"The week in fashion retail, to {issue_date}",
        "intro": ai["intro"] if ai else "",
        "stories": build_stories(ai, news) if ai else fallback_stories(news),
        "counts": {"headlines": len(news), "drops": len(drops)},
        "drops": drops[:8],
        "sale_moves": [m for m in sale_moves if m["change"]][:6],
        "best": best[:6],
        "releases": releases,
        "luxury": luxury,
    }

    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, f"{issue_date}.json"), "w", encoding="utf-8") as f:
        json.dump(issue, f, ensure_ascii=False, indent=1)

    idx_path = os.path.join(OUT, "index.json")
    try:
        with open(idx_path, encoding="utf-8") as f:
            index = json.load(f)
    except (OSError, ValueError):
        index = {"issues": []}
    index["issues"] = [i for i in index["issues"] if i["date"] != issue_date]
    cover = next((s["img"] for s in issue["stories"] if s.get("img")), "") or next((d["img"] for d in drops if d.get("img")), "")
    index["issues"].insert(0, {"date": issue_date, "number": number, "headline": issue["headline"], "cover": cover})
    index["issues"].sort(key=lambda i: i["date"], reverse=True)
    with open(idx_path, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)

    print(f"issue {issue_date}: {len(issue['stories'])} stories, {len(news)} headlines, "
          f"{len(drops)} drops, AI={'yes' if ai else 'no'}")


if __name__ == "__main__":
    main()
