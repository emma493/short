import json
import urllib.request
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8932"
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (" | " + str(detail) if detail else ""), flush=True)


with urllib.request.urlopen(BASE + "/feed.json", timeout=30) as r:
    feed = json.load(r)
creators = {c["id"]: c for c in feed.get("creators", [])}
mine = [v for v in feed["videos"] if (creators.get(v.get("creatorId")) or {}).get("username") == "missfrogg"]
target = mine[0]
tail = str(target.get("direct_url") or target.get("video_url") or "").split("?")[0].split("/")[-1]
print("target:", target["id"], "->", tail, flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()

    page.goto(BASE + "/profile?u=missfrogg", wait_until="load", timeout=60000)
    page.wait_for_timeout(1500)
    page.locator(".pf-tile").first.click()

    landed = False
    for _ in range(100):
        page.wait_for_timeout(100)
        if page.url.split("?")[0].rstrip("/") == BASE:
            landed = True
            break
    check("tile click lands on feed", landed, page.url)

    consumed = False
    playing_ok = False
    detail = ""
    for _ in range(240):  # up to 24s: feed fetch + video boot can be slow
        page.wait_for_timeout(100)
        try:
            pick = page.evaluate("sessionStorage.getItem('shortxx_pick')")
            src = page.evaluate("(document.getElementById('main-video').currentSrc || '')")
        except Exception:
            continue
        if pick is None:
            consumed = True
        if tail and tail in src:
            playing_ok = True
        detail = f"pick={pick} src=...{src[-40:]}"
        if consumed and playing_ok:
            break
    check("feed consumed shortxx_pick", consumed, detail)
    check("feed plays the clicked video", playing_ok, detail)
    browser.close()

fails = [n for n, ok in results if not ok]
print("---", flush=True)
print(f"{len(results) - len(fails)}/{len(results)} checks passed", flush=True)
print("FAILURES: " + ", ".join(fails) if fails else "ALL PASS", flush=True)
