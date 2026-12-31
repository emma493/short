# Tools

The working toolkit for the shortxx site: verification scripts, browser tests, and
the documentation that ties the whole content pipeline together.

Everything in `Tools/verify/` and `Tools/testing/` is **read-only** — it inspects
files, files HTTP requests, or drives a local test server. None of it touches the
live site.

## Layout

```
Tools/
├── README.md              ← you are here: index + quick reference
├── docs/
│   ├── add-videos.md      ← how new video links become live pages (the 10k+ workflow)
│   ├── creator-data.md    ← creator enrichment: avatars, bio links
│   ├── verify.md          ← every verification script, what it asserts
│   ├── browser-testing.md ← local server + Playwright end-to-end tests
│   └── build-and-deploy.md← build outputs, cache bumps, deploy rules
├── verify/                ← Node scripts (run with: node Tools/verify/<name>.mjs)
└── testing/               ← Python server + Playwright tests
```

> The canonical pipeline scripts (`build-feed`, `build-seo`, `enrich`, `merge`,
> `fetch-avatars`, `audit-videos`, `fetch-sitemaps`, …) stay in **`scripts/`**
> because `package.json` and the docs reference them there. This folder holds the
> verification/testing utilities plus the documentation for the whole pipeline.

## Quick reference

| Tool | Purpose | Run |
|---|---|---|
| `verify/verify-avatars.mjs` | Prove every creator has a real avatar + sidecar/videos/feed agree | `node Tools/verify/verify-avatars.mjs` |
| `verify/verify-biolinks.mjs` | Prove bioLinks are valid (https, no ad/self hosts), no bio text, feed pass-through | `node Tools/verify/verify-biolinks.mjs` |
| `verify/verify-profile.mjs` | Static checklist for the profile page (`MD/profile.md`) | `node Tools/verify/verify-profile.mjs` |
| `verify/verify-discover.mjs` | Static checklist for the Discover page (`MD/discover.md`) | `node Tools/verify/verify-discover.mjs` |
| `verify/verify-circle.mjs` | Static checklist for the creator circle (`MD/circle.md`) | `node Tools/verify/verify-circle.mjs` |
| `verify/verify-newc.mjs` | Static checklist for the + badge / flow ring (`MD/new-c.md`) | `node Tools/verify/verify-newc.mjs` |
| `verify/check-ads.mjs` | Ad-link parity between `index.html` and copied navs | `node Tools/verify/check-ads.mjs` |
| `verify/check-socialbar.mjs` | Social bar present on feed/profile/discover/SEO pages, absent on app/404/download-3d | `node Tools/verify/check-socialbar.mjs` |
| `verify/check-loading.mjs` | Profile spinner + auto/manual retry; discover skeletons + `showError` API; feed loader untouched | `node Tools/verify/check-loading.mjs` |
| `verify/check-div.mjs` | Structure check for `#sx-creator` (single-level div) | `node Tools/verify/check-div.mjs` |
| `verify/validate-split.mjs` | Local sitemap split validation (pages vs videos) | `node Tools/verify/validate-split.mjs` |
| `verify/validate-content-loc.mjs` | Local `video:content_loc` validation | `node Tools/verify/validate-content-loc.mjs` |
| `verify/verify-split-live.mjs` | Same sitemap checks against the live site | `node Tools/verify/verify-split-live.mjs` |
| `verify/verify-content-loc-live.mjs` | Content-loc check against the live site | `node Tools/verify/verify-content-loc-live.mjs` |
| `verify/diag-video-sitemap.mjs` | Diagnose video-page/MP4 fetch issues (normal vs Googlebot UA) | `node Tools/verify/diag-video-sitemap.mjs` |
| `verify/probe-avatars.mjs` | Research: does xxxfollow expose an avatar per username? | `node Tools/verify/probe-avatars.mjs` |
| `verify/cf-whoami.mjs` | Which Cloudflare accounts the wrangler token sees | `node Tools/verify/cf-whoami.mjs` |
| `testing/serve-repo.py` | Threaded local server for the repo (ports `/profile`, `/discover`) | see `docs/browser-testing.md` |
| `testing/final-test.py` | End-to-end: profile page + feed circle (18 checks) | see `docs/browser-testing.md` |
| `testing/test-tile-video.py` | Thumbnail click opens the feed on that exact video | see `docs/browser-testing.md` |
| `testing/test-discover.py` | Discover page end-to-end (19 checks) | see `docs/browser-testing.md` |
| `testing/trace-errors.py` | Classifies console errors: ours vs third-party | see `docs/browser-testing.md` |

## Rules these tools follow

1. **Read-only by default.** Verification never writes to `videos.json`, never
   deploys, never touches the live site (the `*-live.mjs` scripts only `fetch`).
2. **Deploy requires explicit approval** — nothing here deploys. `wrangler deploy`
   is only ever run when the user says so.
3. **Instruction files live in `MD/`** and are executed one at a time, then
   verified with the matching `verify-*.mjs` before moving on.
4. **New content is proven locally first**: build green → verify scripts pass →
   (optional) browser tests → only then discuss going live.
