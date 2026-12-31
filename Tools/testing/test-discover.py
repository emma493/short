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

    def on_console(m):
        if m.type != "error":
            return
        # The api/hit beacon fails on localhost (see docs/browser-testing.md
        # quirk #6) and logs a companion "Failed to load resource" line whose
        # text carries no URL - match it by the message location instead.
        if "peprah2003.workers.dev" in str((m.location or {}).get("url", "")):
            return
        errors.append(m.text)

    page.on("console", on_console)
    page.on("pageerror", lambda e: errors.append(str(e)))

    # --- 1. feed: search icon is bright white and opens /discover ---
    page.goto(BASE + "/", wait_until="domcontentloaded", timeout=90000)
    # wait for creator feature boot (main.js gating) so modules are all loaded
    for _ in range(60):
        page.wait_for_timeout(500)
        if page.evaluate("document.getElementById('sx-creator').dataset.wired === '1'"):
            break
    search = page.locator("a.search-btn")
    check("feed: search icon is an <a> to /discover", search.count() == 1 and search.get_attribute("href") == "/discover",
          str(search.count()) + " elem")
    color = page.evaluate("getComputedStyle(document.querySelector('.search-btn svg')).stroke")
    check("feed: search icon bright white", color in ("rgb(255, 255, 255)", "#fff", "white"), color)

    # Third-party loads (ad tag, CDN css) stall occasionally in some networks,
    # so the navigation wait matches the 90s used by the goto calls here.
    page.locator("a.search-btn").click(timeout=90000)
    got = False
    for _ in range(100):
        page.wait_for_timeout(100)
        if page.url.startswith(BASE + "/discover"):
            got = True
            break
    check("feed: search icon opens /discover", got, page.url)
    # Quirk: HTML is parsed before the module scripts run (and parsing waits on
    # the blocking ad tag, exactly like index.html). Poll for module readiness
    # before asserting anything JS-generated.
    for _ in range(200):  # up to 20s: feed.json is 2.7MB, first tiles take a moment
        page.wait_for_timeout(100)
        if page.evaluate("""!!window.DiscoverUI &&
            document.querySelectorAll('#dc-videos .dc-tile:not(.dc-skeleton)').length > 0"""):
            break

    # --- 2. Discover page structure ---
    check("discover: search box", page.locator("#dc-form").count() == 1 and page.locator("#dc-q").count() == 1)
    chips = page.evaluate("document.querySelectorAll('#dc-filters .dc-chip').length")
    check("discover: 5 filter chips", chips == 5, str(chips))
    skel = page.evaluate("document.querySelectorAll('#dc-videos .dc-skeleton').length")
    real = page.evaluate("document.querySelectorAll('#dc-videos .dc-tile:not(.dc-skeleton)').length")
    check("discover: placeholders replaced by videos", skel == 0 and real > 0,
          f"skeletons={skel} tiles={real}")
    check("discover: heading", page.locator("#dc-videos-title").inner_text().strip() == "Recommended for you",
          page.locator("#dc-videos-title").inner_text())
    check("discover: no counts", not re.search(r"\b\d[\d.,kKmM]*\s*(views|likes|followers)\b",
          page.locator("body").inner_text(), re.I), "clean")

    # --- 3. typing shows clear (x) ---
    clear_hidden_before = page.evaluate("document.getElementById('dc-clear').hidden")
    page.locator("#dc-q").fill("shower")
    page.wait_for_timeout(400)
    clear_hidden_after = page.evaluate("document.getElementById('dc-clear').hidden")
    check("discover: clear button appears on typing", clear_hidden_before and not clear_hidden_after,
          f"before={clear_hidden_before} after={clear_hidden_after}")
    fired = page.evaluate("""(() => new Promise((res) => {
      document.addEventListener('discover:search', (e) => res(JSON.stringify(e.detail)), { once: true });
      document.getElementById('dc-clear').click();
      setTimeout(() => res('TIMEOUT'), 3000);
    }))()""")
    check("discover: clear emits discover:search (UI-only contract)", '"query":""' in str(fired), str(fired))

    # --- 4. More on Discover opens side menu with Discover in it ---
    page.locator("#more-btn").click()
    page.wait_for_timeout(600)
    menu_open = page.evaluate("!!document.querySelector('.sx-sidebar') && getComputedStyle(document.querySelector('.sx-sidebar')).transform !== 'none'")
    check("discover: More opens side menu", menu_open)
    has_disc = page.evaluate("""(() => {
      const links = [...document.querySelectorAll('.sx-sidebar .sidebar-link')].map(a => a.textContent.trim());
      return links.includes('Discover');
    })()""")
    check("discover: side menu contains Discover", has_disc)
    page.screenshot(path=SHOT + r"\final-discover-menu.png")
    # close menu
    page.evaluate("""(() => { const b = document.querySelector('.sx-sidebar-backdrop'); if (b) b.click(); })()""")
    page.wait_for_timeout(400)
    page.screenshot(path=SHOT + r"\final-discover.png")

    # --- 5. feed: More opens side menu with Discover in it ---
    page.goto(BASE + "/", wait_until="domcontentloaded", timeout=90000)
    for _ in range(60):
        page.wait_for_timeout(500)
        if page.evaluate("document.getElementById('sx-creator').dataset.wired === '1'"):
            break
    page.locator("#more-btn").click()
    page.wait_for_timeout(600)
    feed_menu = page.evaluate("""(() => {
      const el = document.querySelector('.sx-sidebar');
      return !!el && [...el.querySelectorAll('.sidebar-link')].map(a => a.textContent.trim()).includes('Discover');
    })()""")
    check("feed: More opens menu with Discover", feed_menu)
    page.screenshot(path=SHOT + r"\final-feed-menu.png")

    # --- 6. Discover -> creator profile link works (cross-page wiring) ---
    page.goto(BASE + "/discover", wait_until="load", timeout=60000)
    page.wait_for_timeout(800)
    # exercise the UI contract directly (logic in discover.js listens for events)
    page.evaluate("""window.DiscoverUI.showCreators([{ username: 'missfrogg', name: 'Miss Frogg', avatar: '' }])""")
    page.evaluate("""window.DiscoverUI.showVideos([{ id: 'x1', title: 'Demo', creator: 'missfrogg' }], 'Results for demo')""")
    page.evaluate("""window.DiscoverUI.showTags(['#shower'])""")
    page.wait_for_timeout(300)
    check("discover: showCreators renders /profile link",
          page.evaluate("document.querySelector('.dc-creator') && document.querySelector('.dc-creator').getAttribute('href')") == "/profile?u=missfrogg")
    check("discover: showVideos renders tiles", page.evaluate("document.querySelectorAll('#dc-videos .dc-tile').length") == 1)
    check("discover: showTags renders chips", page.evaluate("document.querySelectorAll('#dc-tags .dc-chip').length") == 1)
    check("discover: heading updated", page.locator("#dc-videos-title").inner_text().strip() == "Results for demo",
          page.locator("#dc-videos-title").inner_text())
    page.evaluate("window.DiscoverUI.showEmpty(true)")
    check("discover: showEmpty works", page.evaluate("!document.getElementById('dc-empty').hidden"))

    # Known third-party noise only (see docs/browser-testing.md quirk #6):
    # api/hit CORS on localhost (live origin only) + geo-IP rate limits (429).
    THIRD_PARTY = ("vidadmins.peprah2003.workers.dev/api/hit",
                   "has been blocked by CORS policy",
                   "status of 429", "status of 403")
    real = [e for e in errors
            if "favicon" not in e.lower() and not any(t in e for t in THIRD_PARTY)]
    check("no console errors", len(real) == 0, "; ".join(real[:3]))
    browser.close()

fails = [n for n, ok in results if not ok]
print("---", flush=True)
print(f"{len(results) - len(fails)}/{len(results)} checks passed", flush=True)
print("FAILURES: " + ", ".join(fails) if fails else "ALL PASS", flush=True)
