# Verification scripts

All scripts in `Tools/verify/` are **read-only** and print `PASS`/`FAIL` per check
plus a summary line ending in `ALL PASS` when everything is green.

```bash
node Tools/verify/<name>.mjs
```

They derive the repo root from their own file location (`Tools/verify/` → `../../`),
so they work from any working directory.

## Static checklists (instruction-file QA)

These assert that an `MD/*.md` instruction was implemented exactly — element ids,
CSS rules, script wiring, placeholder comments filled, forbidden files untouched.

| Script | Covers | Checks |
|---|---|---|
| `verify-profile.mjs` | `MD/profile.md` — profile page structure, CSS, JS, circle wiring, `sw.js` bump | 28 |
| `verify-discover.mjs` | `MD/discover.md` — Discover page, search icon, side menu, profile More hook, `index, follow` + canonical `https://shortxx.live/discover` | 41 |
| `verify-circle.mjs` | `MD/circle.md` — 52px creator circle, download button placement, paint chain | 21 |
| `verify-newc.mjs` | `MD/new-c.md` — water ring, red **+** badge, always-visible Download | 24 |

Each one also confirms `index.html` originals were not altered by the copy steps
(e.g. Home link, ad-link counts).

### Known historical drift (expected "failures")

Each checklist pins the exact state when its instruction file was executed, so
later steps legitimately invalidate a couple of its assertions. Current status:

| Script | Expected failure today | Why it's fine |
|---|---|---|
| `verify-profile` | `sw.js: cache v31` | cache is now **v34** (discover, social-bar and loading work bumped it) |
| `verify-profile` | `ad links preserved in nav copy` | known arithmetic bug in that one check — run `check-ads.mjs` instead, which is authoritative and passes |
| `verify-discover` | `sw.js: cache v32` | cache is now **v34** |
| `verify-circle` | `sw.js cache v29` + `css: glow border` | the glow CSS was intentionally **replaced** by `MD/new-c.md`; superseded by `verify-newc` |
| `verify-newc` | `sw.js cache v30` | cache is now **v32** |
| `verify-newc` | `no nested stray div` | proven to be a bug in the check itself — the markup is a confirmed single-level div |

Everything else in all four is green. When a new `MD/*.md` is executed, its
checklist is the fresh one; the older ones are historical records.

## Data verification

| Script | Asserts |
|---|---|
| `verify-avatars.mjs` | 100% `avatarUrl` coverage, sidecar ↔ `videos.json` ↔ `feed.json` agree, HEAD sample returns `200 image/webp`, frontend paint chain intact |

Run after any creator-data change: `node scripts/fetch-avatars.mjs` → `node Tools/verify/verify-avatars.mjs`.

## Sitemap validation (local files)

| Script | Asserts |
|---|---|
| `validate-split.mjs` | `sitemap.xml` = index of seven child sitemaps, each child a clean urlset, `/video/*` urls only in `sitemap-videos.xml`, counts match `seo-index.json` |
| `validate-content-loc.mjs` | every video entry carries `video:content_loc` pointing at the real MP4 (`direct_url`), and no `player_loc` duplicate of `<loc>` (the error Google rejected) |
| `diag-video-sitemap.mjs` | diagnostic: can a normal UA and a Googlebot UA fetch a video page, and the MP4 it points at? |

## Worker route tests (local, no network)

| Script | Asserts |
|---|---|
| `Tools/testing/test-worker-routes.mjs` | `/video/*` (VideoObject + `/@` link), `/tag/*` (CollectionPage + related chips), `/@user` profiles (ProfilePage/Person, case-insensitive, 404), `/search/*` (exact tag 301s to `/tag/`, heavy query indexable, thin query `noindex,follow`), `/{es,pt,fr,ar}/tag/*` + `/category/*` locale pages (lang/dir/canonical/hreflang), `/oembed` (video card JSON, CORS, foreign origin 403), SSR pages link `feed.xml` + `rss.xml`, unknown tag/video 404. **Structured data:** `VideoObject` carries `contentRating: adult` and a `Person author` whose `@id` matches the profile's `Person`; no `interactionStatistic`/`userInteractionCount` anywhere; tag pages emit `BreadcrumbList` (3 levels, localized) + `FAQPage` whose questions are **visible in the HTML**; `ItemList.numberOfItems` equals the items actually emitted; homepage has `WebApplication` (offers price 0, `isFamilyFriendly:false`) and **no** bogus `VideoObject`; `head()` emits one `<script>` per JSON-LD block (never a top-level array) |

Run: `node Tools/testing/test-worker-routes.mjs` (65 assertions). Loads `worker.js`
through a temp `.mjs` copy and a mocked `ASSETS` binding — no Cloudflare, no network.

## Live checks (fetch only, no writes)

| Script | Asserts |
|---|---|
| `verify-split-live.mjs` | the sitemap index + child sitemaps on `shortxx.live` serve correctly (incl. sampled profile/search pages) |
| `verify-content-loc-live.mjs` | the deployed `content_loc` fix is present and correct |
| `verify-structured-live.mjs` | **run after every deploy.** Live structured data end to end: sitemap index + child count, `VideoObject.contentRating` + `Person author` with `@id`/`image`, **no** `interactionStatistic`, tag `BreadcrumbList` + visible `FAQPage` + honest `numberOfItems`, home `WebApplication` (price 0, `isFamilyFriendly:false`) and no bogus `VideoObject`, profile↔video entity agreement, plus `llms.txt`/`rss.xml`/`feed.xml`/`/oembed`/locale/`robots.txt`. Fixtures are read from the **live sitemaps**, so it keeps working after every ingest batch |

## Ad placement

| Script | Asserts |
|---|---|
| `check-ads.mjs` | every ad link copied into profile/discover navs matches `index.html` exactly |
| `check-socialbar.mjs` | social-bar (`carwheelcn`) static tag exactly once on `index.html`, `profile.html`, `discover.html` and the `worker.js` FOOT template (video/tag/category pages); **zero** occurrences on `app.html`, `404.html`, `files/download-3d.html` and the Worker's inline 404; `social-bar.js` rules intact (identical `SOCIAL_BAR_SRC`, scroll/click re-injection, dedupe); 30s timed refresh (`setInterval` + `REFRESH_MS = 30000`, `document.hidden` skip, `visibilitychange` catch-up, `?t=` cache-bust, `lastInjectAt`); `FOOT` loads the module; `sw.js` bumped **and** `isBypass` covers `carwheelcn.com` |

Ad rules: `app.html`, `404.html`, `files/download-3d.html` are **ad-free by
instruction** (`MD/scrolls-new.md`: "Do not load ad scripts in `app.html`"). Every
other page carries the social bar with the same behaviour (inject on load,
re-inject on scroll/click, **swap for a fresh script every 30s** — skipped while
the tab is hidden — never duplicate).

## Loading states & retry

| Script | Asserts |
|---|---|
| `check-loading.mjs` | **Profile**: `#pf-loader` spinner (TikTok dual-circle, reduced-motion aware) shown while `feed.json` reads, hidden when done; one automatic retry (1.2 s backoff) then `#pf-retry` "Try again" re-runs the load; error message wording kept; no count fields. **Discover**: 9 skeletons on boot, `#dc-error` + `#dc-retry`, `DiscoverUI.showError(isError, onRetry)` hides the stale grid, retry re-shows skeletons and re-emits the search (or calls the custom callback); still UI-only. **Regression**: feed `#sx-loader` + `main.js` tap-to-retry untouched, no-ad pages still clean, `sw.js` ≥ v34 |
| `check-popunder.mjs` | `sufae.com` popunder tag exactly once on `index.html`, `profile.html`, `discover.html` and the Worker `FOOT`; `popunder-guard.js` module wired wherever that tag exists (append-only, no removals, scroll/click/visibilitychange re-checks, `?t=` cache-bust); no ad hosts on `app.html`, `404.html`, `files/download-3d.html`; `popunder.js` stays deleted; `sw.js` `isBypass` covers `sufae.com` |
| `check-mirror-noindex.mjs` | **Mirror policy** (`*.workers.dev` → `noindex` via meta + `X-Robots-Tag`, canonicals still `shortxx.live`, pages still render 200 for inspectors, asset bodies streamed untouched): video/tag/category/profile/search/locale pages, `/` + `/index.html` + `/app` + `/discover` header-stamped. **`shortxx.live` untouched**: `index, follow`, no `X-Robots-Tag`, byte-identical homepage. **Static**: `index/app/discover` public with canonicals; `profile/liked` + `download-3d` stay noindex. **Config**: `name = "shortxx-live"`, `workers_dev = true`, `/`, `/index.html`, `/app*`, `/discover*` worker-first |

## Research / diagnostics

| Script | Purpose |
|---|---|
| `probe-avatars.mjs` | one-off probe: does xxxfollow expose an avatar per username? (edited to add/remove usernames at the top of the file) |
| `cf-whoami.mjs` | lists the Cloudflare accounts the wrangler OAuth token can see. Reads the machine-specific wrangler config (`C:/Users/USER/AppData/Roaming/xdg.config/.wrangler/config/default.toml`) — the only absolute path left in this folder. |

## Typical gate before a deploy discussion

```bash
npm run build                          # must be green
node Tools/verify/validate-split.mjs
node Tools/verify/validate-content-loc.mjs
node Tools/testing/test-worker-routes.mjs   # if worker.js changed
node Tools/verify/verify-profile.mjs   # whichever MD files were executed
node Tools/verify/verify-discover.mjs
node Tools/verify/verify-avatars.mjs   # if creator data changed
```

Then, if UI changed: run the browser tests (`../docs/browser-testing.md`).
