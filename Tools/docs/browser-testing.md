# Browser testing (local, nothing deployed)

Drives a real Chromium against a **local** copy of the site to prove UI behaviour
before anything goes live.

## Requirements

- Python 3.10+ with Playwright: `pip install playwright` + `playwright install chromium`
- The test server: `Tools/testing/serve-repo.py`

## The server — `serve-repo.py`

Threaded static file server for the repo root on **port 8932** with two extra
routes:

| Route | Serves |
|---|---|
| `/profile` | `profile.html` (the profile page is addressed by query, not a file) |
| `/discover` | `discover.html` |
| everything else | normal files from the repo root |

It **must be threaded** (`ThreadingTCPServer`): an earlier single-threaded version
refused connections under Chromium's parallel asset loading, which made module
scripts fail to load at random and produced fake bugs. Logging is silenced.

### Run it

```bash
# one-shot (server + test, helper manages lifecycle):
python <webapp-testing>/scripts/with_server.py \
  --server "python Tools/testing/serve-repo.py" --port 8932 \
  -- python -u Tools/testing/final-test.py

# or manually, in a background shell:
python -u Tools/testing/serve-repo.py
python -u Tools/testing/final-test.py
```

Always use **`python -u`** — Python block-buffers stdout when piped, so results
would otherwise only appear at exit.

## The tests

| Test | What it proves | Checks |
|---|---|---|
| `final-test.py` | Profile page (avatar photo, name, `@username`, lazy thumbnails after scroll, 3-column grid, no counts, fixed bottom nav, unknown-creator state) **and** feed wiring (circle `role=link`, aria-label, painted username, cursor, real photo, circle click → `/profile?u=…`, tile click back to feed, no console errors on profile pages) | 18 |
| `test-tile-video.py` | A profile thumbnail opens the feed **on that exact video**: first tile = first feed video of the creator, `shortxx_pick` is consumed by the feed, and the `<video>` ends up playing that MP4 | 3 |
| `test-discover.py` | Search icon is white and opens `/discover`; search box, 5 filter chips, 9 grey skeleton tiles; clear (×) appears on typing and emits `discover:search`; **More** opens the side menu with Discover in it (on both feed and Discover); `DiscoverUI` API renders creators → `/profile?u=`, videos, tags, empty state; no counts; no console errors | 19 |
| `test-socialbar.py` | Social bar script present on profile/discover, absent on app/404, still exactly one after scrolling (no duplicates) | 5 |
| `test-loading.py` | Profile: spinner → tiles on success; with `feed.json` aborted → error message + Try again (no infinite spinner), then recovery after clicking retry. Discover: 9 skeletons on boot, `showError(true)` shows message and hides the stale grid, Try again restores skeletons, custom retry callback fires | 15 |
| `trace-errors.py` | Classifies every console error / failed request as **local (ours)** or **third-party** — used to prove errors are not ours | report |

Screenshots are written to `C:\Users\USER\AppData\Local\Temp\opencode\`
(`final-*.png`, `profile-*.png`, …).

## Quirks these tests are written around

Read this before writing a new test — each item caused a false failure once:

1. **Feed features boot late.** `js/main.js` waits for the first video frame
   (15 s fallback) before loading secondary features including `creator`. Poll
   `document.getElementById('sx-creator').dataset.wired === '1'` before asserting
   anything about the circle — reading earlier gives the original markup.
2. **Navigation takes 2–4 s** behind the service worker. Don't use
   `wait_for_load_state("load")` (returns immediately if already loaded) — poll
   `page.url` in a loop instead.
3. **Thumbnails are `loading="lazy"`** — off-screen tiles don't fetch until you
   scroll; count images only after scrolling to the bottom.
4. **`shortxx_pick` is consumed and removed** by the feed on boot (by design,
   `vid.js`) — assert it *was* set right after the click, or that the right video
   ends up playing.
5. **`window.store` is not global** — read the painted username from
   `.dynamic-username` instead.
6. **Third-party noise is expected**: `api/hit` CORS fails on `localhost` (the
   live origin is allowed), GA `collect` aborts, `ipwho.is`/`ip-api.com` rate-limit.
   `trace-errors.py` separates these from real local failures.
7. **Kill stale servers** before re-running — a zombie listener on the port accepts
   connections but hangs, and `goto` then times out confusingly.
