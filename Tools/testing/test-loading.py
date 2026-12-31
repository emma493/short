# Browser smoke: loading spinner + retry logic on profile and discover.
# Server: python -u Tools/testing/serve-repo.py (background), port 8932
# Run:    python -u Tools/testing/test-loading.py
import sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8932"
results = []

def check(name, ok, detail=""):
    results.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + (" | " + detail if detail else ""), flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch()

    # --- 1. profile happy path: spinner then tiles ---
    page = browser.new_page()
    page.goto(BASE + "/profile?u=missfrogg", wait_until="domcontentloaded")
    # loader visible while feed.json is read (or already done on fast local)
    page.wait_for_selector("#pf-grid .pf-tile", state="visible", timeout=15000)
    page.wait_for_timeout(400)
    loader_hidden = page.evaluate("document.getElementById('pf-loader').hidden")
    tiles = page.evaluate("document.querySelectorAll('#pf-grid .pf-tile').length")
    retry_hidden = page.evaluate("document.getElementById('pf-retry').hidden")
    check("profile happy: tiles rendered", tiles > 0, "%d tiles" % tiles)
    check("profile happy: spinner hidden after load", loader_hidden, "hidden=%s" % loader_hidden)
    check("profile happy: no retry button", retry_hidden, "hidden=%s" % retry_hidden)
    page.close()

    # --- 2. profile failure: message + Try again, then recovery ---
    page = browser.new_page()
    page.route("**/feed.json", lambda route: route.abort())
    page.goto(BASE + "/profile?u=missfrogg", wait_until="domcontentloaded")
    # one automatic retry (1.2s backoff) happens before the error surfaces
    page.wait_for_selector("#pf-retry", state="visible", timeout=15000)
    msg = page.inner_text("#pf-empty")
    loader_hidden = page.evaluate("document.getElementById('pf-loader').hidden")
    check("profile fail: error message shown", "Could not load videos" in msg, msg[:60])
    check("profile fail: Try again button visible", True, "visible")
    check("profile fail: spinner hidden (no infinite spinner)", loader_hidden, "hidden=%s" % loader_hidden)
    # recovery: let the network through, click retry
    page.unroute("**/feed.json")
    page.click("#pf-retry")
    page.wait_for_selector("#pf-grid .pf-tile", state="visible", timeout=15000)
    page.wait_for_timeout(300)
    retry_hidden = page.evaluate("document.getElementById('pf-retry').hidden")
    empty_hidden = page.evaluate("document.getElementById('pf-empty').hidden")
    tiles = page.evaluate("document.querySelectorAll('#pf-grid .pf-tile').length")
    check("profile retry: tiles render after Try again", tiles > 0, "%d tiles" % tiles)
    check("profile retry: error cleared", retry_hidden and empty_hidden, "button+message hidden")
    page.close()

    # --- 3. discover boot: skeleton placeholders (never blank) ---
    page = browser.new_page()
    page.goto(BASE + "/discover", wait_until="domcontentloaded")
    page.wait_for_timeout(800)
    skel = page.evaluate("document.querySelectorAll('#dc-videos .dc-skeleton').length")
    check("discover boot: 9 skeleton tiles", skel == 9, "%d skeletons" % skel)
    err_hidden = page.evaluate("document.getElementById('dc-error').hidden")
    check("discover boot: no error shown", err_hidden, "hidden=%s" % err_hidden)

    # --- 4. discover error API + Try again recovery ---
    page.evaluate("window.DiscoverUI.showError(true)")
    page.wait_for_timeout(200)
    err_visible = not page.evaluate("document.getElementById('dc-error').hidden")
    box_hidden = page.evaluate("document.getElementById('dc-videos-box').hidden")
    check("discover error: message visible", err_visible, "visible")
    check("discover error: stale grid hidden", box_hidden, "videos-box hidden")
    page.click("#dc-retry")
    page.wait_for_timeout(400)
    err_hidden = page.evaluate("document.getElementById('dc-error').hidden")
    skel = page.evaluate("document.querySelectorAll('#dc-videos .dc-skeleton').length")
    check("discover retry: error cleared", err_hidden, "hidden")
    check("discover retry: skeletons back (loading)", skel == 9, "%d skeletons" % skel)

    # --- 5. discover with a custom retry callback ---
    page.evaluate("window.__retried = 0; window.DiscoverUI.showError(true, () => { window.__retried++; })")
    page.click("#dc-retry")
    retried = page.evaluate("window.__retried")
    check("discover retry: custom callback invoked", retried == 1, "retried=%s" % retried)
    page.close()

    browser.close()

failed = [r for r in results if not r[1]]
print("\n---", flush=True)
print("%d/%d checks passed" % (len(results) - len(failed), len(results)), flush=True)
print("FAILURES: " + "; ".join(r[0] for r in failed) if failed else "ALL PASS", flush=True)
sys.exit(1 if failed else 0)
