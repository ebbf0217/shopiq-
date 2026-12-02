"""Translate the site's changing text between English and Korean with Claude.

Runs after fetch_news.py in GitHub Actions. Collects every headline and
weekly-issue text the site shows, and asks Claude to translate only the ones
not translated yet: English text into Korean, Korean text into English.

Output: data/translations.json
  {"ko": {english: korean}, "en": {korean: english}, "updated_at": ...}

Fixed interface text (menus, labels) is translated in assets/i18n.js.
Product names and brand names are never translated.
Without ANTHROPIC_API_KEY nothing is translated and the file is left as it is.
"""
import glob
import json
import os
import re
import sys
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
PATH = os.path.join(DATA, "translations.json")
MODEL = "claude-opus-5-5"
BATCH = 60          # strings per request
MAX_NEW = 600       # strings translated per run, so one run can never cost much
HANGUL = re.compile(r"[가-힣]")

SYSTEM = """You translate text for SHOPIQ, a site that tracks overseas fashion brands for shoppers in Korea.

You get numbered strings: news headlines, short magazine story titles, summaries and section labels. Translate each one:
- English into natural Korean, in the style of Korean fashion and business news (headlines short, ending without 다 where a Korean headline would).
- Korean into natural English, in the style of English fashion news headlines.

Keep brand names, designer names, product and collection names, publication names and model names in their original spelling (Louis Vuitton, Aimé Leon Dore, Supreme, 990v3, Le City). Keep numbers, prices and percentages exactly. Do not add or drop information, and do not explain. Return one translation per id."""

SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"id": {"type": "integer"}, "text": {"type": "string"}},
                "required": ["id", "text"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["items"],
    "additionalProperties": False,
}


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def wanted():
    """Every changing string the site shows, newest first."""
    out = []
    for a in load(os.path.join(DATA, "news.json"), {}).get("articles", []):
        out.append(a["title"])
    for p in sorted(glob.glob(os.path.join(DATA, "weekly", "2*.json")), reverse=True):
        w = load(p, {})
        out += [w.get("headline", ""), w.get("intro", "")]
        for s in w.get("stories", []):
            out += [s.get("title", ""), s.get("summary", ""), s.get("why", ""), s.get("cover_line", "")]
        out += [a.get("title", "") for a in w.get("luxury", [])]
    for i in load(os.path.join(DATA, "weekly", "index.json"), {}).get("issues", []):
        out.append(i.get("headline", ""))
    seen, keep = set(), []
    for s in out:
        s = (s or "").strip()
        if s and s not in seen:
            seen.add(s)
            keep.append(s)
    return keep


def translate(client, strings):
    """{source: translation} for one batch; {} on any failure."""
    import anthropic
    prompt = "\n".join(f"[{i}] {s}" for i, s in enumerate(strings))
    try:
        resp = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
            system=SYSTEM,
            messages=[{"role": "user", "content": prompt}],
        )
    except anthropic.APIStatusError as e:
        print(f"Claude API error {e.status_code}: {e.message}", file=sys.stderr)
        return {}
    except anthropic.APIConnectionError as e:
        print(f"Claude API connection error: {e}", file=sys.stderr)
        return {}
    if resp.stop_reason in ("refusal", "max_tokens"):
        print(f"Claude stopped: {resp.stop_reason}", file=sys.stderr)
        return {}
    text = next((b.text for b in resp.content if b.type == "text"), "")
    try:
        items = json.loads(text)["items"]
    except (ValueError, KeyError):
        print("Claude returned invalid JSON", file=sys.stderr)
        return {}
    out = {}
    for it in items:
        i, t = it.get("id"), (it.get("text") or "").strip()
        if isinstance(i, int) and 0 <= i < len(strings) and t:
            out[strings[i]] = t
    return out


def main():
    tr = load(PATH, {"ko": {}, "en": {}})
    tr.setdefault("ko", {})
    tr.setdefault("en", {})
    strings = wanted()
    todo = [s for s in strings if s not in (tr["en"] if HANGUL.search(s) else tr["ko"])][:MAX_NEW]
    print(f"{len(strings)} strings on the site, {len(todo)} to translate")

    if todo:
        if not os.environ.get("ANTHROPIC_API_KEY"):
            print("ANTHROPIC_API_KEY not set; nothing translated", file=sys.stderr)
        else:
            import anthropic
            client = anthropic.Anthropic()
            for k in range(0, len(todo), BATCH):
                for src, dst in translate(client, todo[k:k + BATCH]).items():
                    (tr["en"] if HANGUL.search(src) else tr["ko"])[src] = dst

    # keep only what the site still shows, so the file does not grow forever
    live = set(strings)
    tr["ko"] = {k: v for k, v in tr["ko"].items() if k in live}
    tr["en"] = {k: v for k, v in tr["en"].items() if k in live}
    tr["updated_at"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    with open(PATH, "w", encoding="utf-8") as f:
        json.dump(tr, f, ensure_ascii=False, indent=0)
    print(f"translations: {len(tr['ko'])} into Korean, {len(tr['en'])} into English")


if __name__ == "__main__":
    main()
