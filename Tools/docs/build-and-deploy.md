# Build, cache and deploy

## Build

```bash
npm run build        # = node scripts/build-feed.mjs && node scripts/build-seo.mjs
```

| Output | Contents | Source |
|---|---|---|
| `feed.json` | what the site fetches (`videos` + `creators`, incl. `avatarUrl`) | `videos.json` |
| `seo-index.json` | compact index the Worker reads for `/video/*`, `/category/*` | `videos.json` |
| `sitemap.xml` | page URLs only — **no video tags** (Google rejects duplicates) | `videos.json` |
| `sitemap-videos.xml` | one entry per video with Google video sitemap tags | `videos.json` |

Both sitemaps are advertised in `robots.txt` and are **Success** in Google Search
Console (226 pages / 3,557 videos at last check). After a growth batch, re-submit
both in GSC.

> Video sitemap rule learned the hard way: `<video:player_loc>` must **not** equal
> `<loc>` (Google rejected it). Use `<video:content_loc>` pointing at the real MP4
> (`direct_url`).

## Service worker cache

`sw.js` → `const CACHE = "shortxx-vNN";` (currently **v32**).

**Bump it (+1) whenever any site file changes** — HTML, CSS, or JS — so returning
visitors don't keep a stale copy. Data notes:

- `feed.json` is **network-bypassed** in the SW (never cached) — avatar/bio data
  reaches the browser without a bump.
- Cross-origin images (avatars, thumbnails) are network-first — no bump needed for
  new creator photos.

## Deploy

```bash
npx wrangler deploy      # runs `npm run build` automatically
```

- **Deploy requires explicit approval every time.** Nothing goes live without it.
- Multi-account Cloudflare: the OAuth login that owns live shortxx is **lisascott**;
  plain `npx wrangler deploy` works. Output line
  `No targets deployed for gerbon-movies` is harmless.
- `wrangler dev` crashes on this Windows machine (workerd access violation) —
  use the local test server instead (`browser-testing.md`).
- Post-deploy: spot-check live URLs (feed, a `/video/*` page, both sitemaps) and,
  if the profile/discover pages shipped, the browser checklist against production.

## Standing rules

1. **Analytics script**: exactly once above `</head>` in `index.html` and
   `app.html`, loading `g.js` from
   `https://vidadmins.peprah2003.workers.dev/g.js`. Nothing else.
2. **Ads, share links, download logic**: untouched unless an `MD/*.md` instruction
   explicitly directs the edit.
3. **Ids/classes/`data-*` names stay stable** — tests and future instructions
   reference them.
4. **Git**: push only to `github.com/emma493/short.git`. Instruction files live in
   `MD/` (tracked). Never delete `.zip` files. Leave timestamp-only
   `seo-index.json` changes unstaged.
5. **Live site has 100k users** — no risky changes; verify locally first
   (`verify.md`, `browser-testing.md`).
