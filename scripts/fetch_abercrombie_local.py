"""Read Abercrombie & Fitch's listing pages in a real browser on this PC and save data/abercrombie.json.

Abercrombie is not a Shopify store and answers scripts with a browser check, so GitHub Actions
cannot read it. This runs from a Windows scheduled task instead (update_abercrombie_local.ps1);
fetch_sales.py then folds the saved file into the sale and new-in data on its next run.

Needs playwright-cli (npm i -g @playwright/cli) and Chrome.
"""
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "abercrombie.json")
SESSION = "shopiq-anf"
SITE = "https://www.abercrombie.com"
CURRENCY = {"₩": "KRW", "$": "USD", "€": "EUR", "£": "GBP", "¥": "JPY"}


def cli(*args, timeout=900):
    exe = shutil.which("playwright-cli") or "playwright-cli"
    r = subprocess.run([exe, f"-s={SESSION}", *args], capture_output=True, text=True, encoding="utf-8",
                       errors="replace", timeout=timeout, cwd=ROOT, shell=(os.name == "nt"))
    return r.stdout.strip()


def amount(text):
    """(number, currency) from a price such as '₩136,189' or '$59.90'."""
    m = re.search(r"([₩$€£¥])\s*([0-9][0-9.,]*)", text or "")
    if not m:
        return None, None
    return float(m.group(2).replace(",", "")), CURRENCY[m.group(1)]


def main():
    cli("close")
    cli("open", "--browser=chrome", "--headed")
    try:
        raw = cli("--raw", "run-code", "--filename=scripts/abercrombie_pages.js")
    finally:
        cli("close")
    try:
        got = json.loads(raw)
        if isinstance(got, str):
            got = json.loads(got)
    except ValueError:
        print(f"no data from the browser: {raw[:300]}", file=sys.stderr)
        sys.exit(1)
    for e in got.get("errors", []):
        print(f"page skipped: {e}", file=sys.stderr)

    out = {"new": [], "sale": []}
    currency = None
    for key in out:
        seen = set()
        for c in got.get(key, []):
            slug = (c.get("href") or "").split("?")[0].rstrip("/").rsplit("/", 1)[-1]
            now, cur = amount(c.get("now"))
            was, _ = amount(c.get("was"))
            if not slug or not c.get("title") or not now or slug in seen:
                continue
            seen.add(slug)
            img = c.get("img") or ""
            if not img.startswith("http"):   # a card whose picture had not loaded yet holds a blank placeholder
                img = f"https://img.abercrombie.com/is/image/anf/{c['kic']}_prod1?policy=product-medium" if c.get("kic") else ""
            currency = currency or cur
            out[key].append({"handle": slug, "title": c["title"], "price": now,
                             "compare": was if was and was > now else None,
                             "url": f"{SITE}/shop/wd/p/{slug}", "img": img, "g": c.get("g") or "U"})
    if len(out["new"]) + len(out["sale"]) < 20:
        print("too few products read; keeping the previous file", file=sys.stderr)
        sys.exit(1)

    out = {"fetched_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
           "currency": currency or "USD", **out}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f"abercrombie: {len(out['new'])} new, {len(out['sale'])} clearance, {out['currency']}")


if __name__ == "__main__":
    main()
