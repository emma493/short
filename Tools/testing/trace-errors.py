from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8932"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()

    bad = []
    page.on("response", lambda r: bad.append(("HTTP " + str(r.status), r.url[:110])) if r.status >= 400 else None)
    page.on("requestfailed", lambda r: bad.append(("FAILED " + str(r.failure), r.url[:110])))
    cons = []
    page.on("console", lambda m: cons.append(m.text[:150]) if m.type == "error" else None)
    page.on("pageerror", lambda e: cons.append("PAGEERROR: " + str(e)[:200]))

    page.goto(BASE + "/discover", wait_until="load", timeout=60000)
    page.wait_for_timeout(3000)
    page.locator("#dc-q").fill("test")
    page.wait_for_timeout(1500)

    page.goto(BASE + "/", wait_until="domcontentloaded", timeout=90000)
    page.wait_for_timeout(8000)

    print("== bad responses / failed requests ==")
    for kind, url in bad:
        print(" ", kind, "|", url)
    print("== console errors ==")
    for c in cons:
        print(" ", c)
    local_bad = [u for k, u in bad if "127.0.0.1" in u]
    print("== local (our code) failures:", local_bad if local_bad else "NONE")
    browser.close()
