import re
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8932"
SHOT = r"C:\Users\USER\AppData\Local\Temp\opencode"
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (" | " + str(detail) if detail else ""), flush=True)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()

    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    # --- 1. profile page: avatar (poll instead of fixed wait) ---
    page.goto(BASE + "/profile?u=missfrogg", wait_until="load", timeout=60000)
    avatar_ok = False
    for _ in range(30):  # up to 15s
        page.wait_for_timeout(500)
        if page.evaluate("(() => { const i = document.getElementById('pf-img'); return !!(i && !i.hidden && i.naturalWidth > 0); })()"):
            avatar_ok = True
            break
    check("profile: avatar photo visible", avatar_ok)
    check("profile: name", page.locator("#pf-name").inner_text().strip() not in ("", "Creator not found"),
          page.locator("#pf-name").inner_text())
    check("profile: @username", page.locator("#pf-user").inner_text().strip() == "@missfrogg",
          page.locator("#pf-user").inner_text())

    # tiles: scroll so lazy images fetch
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(3000)
    total = page.evaluate("document.querySelectorAll('.pf-tile img').length")
    loaded = page.evaluate("[...document.querySelectorAll('.pf-tile img')].filter(i=>i.complete&&i.naturalWidth>0).length")
    check("profile: thumbnails load (lazy, after scroll)", total > 0 and loaded == total, f"{loaded}/{total}")
    cols = page.evaluate("getComputedStyle(document.getElementById('pf-grid')).gridTemplateColumns")
    check("profile: 3-column grid", len(cols.split()) == 3, cols)

    body = page.locator("body").inner_text()
    check("profile: no counts", not re.search(r"\b\d[\d.,kKmM]*\s*(views|likes|followers|following)\b", body, re.I), "clean")
    check("profile: bottom nav fixed",
          page.evaluate("getComputedStyle(document.querySelector('nav.sx-nav')).position") == "fixed")
    check("profile: page scrolls", page.evaluate("document.documentElement.scrollHeight") > 844)
    page.screenshot(path=SHOT + r"\final-profile.png", full_page=True)

    # unknown creator
    page.goto(BASE + "/profile?u=definitelynotarealuser999", wait_until="load", timeout=60000)
    page.wait_for_timeout(600)
    check("profile: unknown creator handled",
          page.locator("#pf-name").inner_text().strip() == "Creator not found"
          and page.locator("#pf-empty").inner_text().strip() != "")

    profile_errors = list(errors)
    errors.clear()

    # --- 2. feed: WAIT for creator feature to boot (main.js loads features
    #        after the first video frame, up to 15s fallback) ---
    page.goto(BASE + "/", wait_until="domcontentloaded", timeout=90000)
    wired = False
    for _ in range(60):  # up to 30s
        page.wait_for_timeout(500)
        if page.evaluate("document.getElementById('sx-creator').dataset.wired === '1'"):
            wired = True
            break
    check("feed: creator feature booted (circle wired)", wired)

    role = page.evaluate("document.getElementById('sx-creator').getAttribute('role')")
    check("feed: circle role=link", role == "link", role)
    label = page.evaluate("document.getElementById('sx-creator').getAttribute('aria-label')")
    check("feed: circle aria-label", label == "Open creator profile", label)
    user = page.evaluate("document.querySelector('.dynamic-username').textContent")
    check("feed: username painted (paint ran)", user not in ("", "Shortxx"), user)
    cursor = page.evaluate("document.getElementById('sx-creator').style.cursor")
    check("feed: circle cursor=pointer", cursor == "pointer", cursor)
    avatar_src = page.evaluate("document.getElementById('sx-creator-img').getAttribute('src') || ''")
    check("feed: circle shows creator photo", "/avatar/" in avatar_src, avatar_src[-45:] or "(empty)")
    page.screenshot(path=SHOT + r"\final-feed-circle.png")

    # --- 3. circle click -> profile page (nav takes ~2-4s behind the SW) ---
    expect = "/profile?u=" + user
    page.evaluate("document.getElementById('sx-creator').click()")
    got_profile = False
    for _ in range(80):  # up to 8s
        page.wait_for_timeout(100)
        if page.url.startswith(BASE + expect):
            got_profile = True
            break
    check("feed: circle click opens own profile", got_profile,
          page.url.split("127.0.0.1:8931")[-1] + " (expect " + expect + ")")

    # --- 4. tile click from that profile -> feed with shortxx_pick consumed ---
    page.wait_for_load_state("load")
    page.wait_for_timeout(800)
    if page.locator(".pf-tile").count() > 0:
        picked_id = page.evaluate("(() => { const a = document.querySelector('.pf-tile'); return a ? a.getAttribute('aria-label') : ''; })()")
        page.locator(".pf-tile").first.click()
        back_home = False
        for _ in range(80):  # up to 8s
            page.wait_for_timeout(100)
            if page.url.split("?")[0].rstrip("/") == BASE:
                back_home = True
                break
        check("profile: tile click returns to feed", back_home, page.url)
        page.wait_for_timeout(800)
    else:
        check("profile: tile click returns to feed", False, "no tiles on " + user + " page")

    # console errors: profile pages only (third-party ads/analytics excluded)
    real = [e for e in profile_errors if "favicon" not in e.lower()]
    check("no console errors on profile pages", len(real) == 0, "; ".join(real[:3]))

    browser.close()

fails = [n for n, ok in results if not ok]
print("---", flush=True)
print(f"{len(results) - len(fails)}/{len(results)} checks passed", flush=True)
print("FAILURES: " + ", ".join(fails) if fails else "ALL PASS", flush=True)
