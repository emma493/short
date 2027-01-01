# Browser smoke: social bar present on profile/discover, absent on app/404,
# never duplicates, and the 30s timed refresh actually swaps the script.
# Run: python -u Tools/testing/serve-repo.py (background) then python -u Tools/testing/test-socialbar.py
import sys, time
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8932"
results = []

def check(name, ok, detail=""):
    results.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + (" | " + detail if detail else ""), flush=True)

def social_count(page):
    return page.evaluate("document.querySelectorAll('script[src*=\"carwheelcn\"]').length")

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()

    # profile page: static tag is in markup, module re-injects on load
    page.goto(BASE + "/profile?u=missfrogg", wait_until="domcontentloaded")
    page.wait_for_timeout(2500)
    n = social_count(page)
    check("profile: social bar script present", n >= 1, "%d script(s)" % n)

    # discover page
    page.goto(BASE + "/discover", wait_until="domcontentloaded")
    page.wait_for_timeout(2500)
    n = social_count(page)
    check("discover: social bar script present", n >= 1, "%d script(s)" % n)

    # no-ad pages
    page.goto(BASE + "/app.html", wait_until="domcontentloaded")
    page.wait_for_timeout(1500)
    n = social_count(page)
    check("app.html: no social bar", n == 0, "%d script(s)" % n)

    page.goto(BASE + "/404.html", wait_until="domcontentloaded")
    page.wait_for_timeout(1500)
    n = social_count(page)
    check("404.html: no social bar", n == 0, "%d script(s)" % n)

    # duplicate guard: scroll the profile page, must never exceed 1 script
    page.goto(BASE + "/profile?u=missfrogg", wait_until="domcontentloaded")
    page.wait_for_timeout(2000)
    for _ in range(5):
        page.mouse.wheel(0, 600)
        page.wait_for_timeout(300)
    n = social_count(page)
    check("profile after scroll: still exactly 1 (no duplicates)", n == 1, "%d script(s)" % n)

    # timed refresh: after REFRESH_MS (30s) the old script must be swapped for
    # a fresh, differently cache-busted one — still exactly one script total.
    page.goto(BASE + "/profile?u=missfrogg", wait_until="domcontentloaded")
    page.wait_for_timeout(2500)
    n = social_count(page)
    src1 = page.evaluate("(document.querySelector('script[src*=\"carwheelcn\"]')||{}).src || ''") if n else ""
    check("profile: initial inject is cache-busted", "?t=" in src1, src1[-40:] or "no script")
    page.wait_for_timeout(33000)  # > REFRESH_MS
    n = social_count(page)
    src2 = page.evaluate("(document.querySelector('script[src*=\"carwheelcn\"]')||{}).src || ''") if n else ""
    check("profile after 33s: still exactly 1 (timer did not stack)", n == 1, "%d script(s)" % n)
    check("profile after 33s: bar swapped for a fresh one (?t= changed)", n == 1 and src2 != src1 and "?t=" in src2,
          (src1[-18:] or "?") + " -> " + (src2[-18:] or "?"))

    browser.close()

failed = [r for r in results if not r[1]]
print("\n---", flush=True)
print("%d/%d checks passed" % (len(results) - len(failed), len(results)), flush=True)
print("FAILURES: " + "; ".join(r[0] for r in failed) if failed else "ALL PASS", flush=True)
sys.exit(1 if failed else 0)
