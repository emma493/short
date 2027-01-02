# Build, cache and deploy

## Build

```bash
npm run build        # = node scripts/build-feed.mjs && node scripts/build-seo.mjs
```

| Output | Contents | Source |
|---|---|---|
| `feed.json` | what the site fetches (`videos` + `creators`, incl. `avatarUrl`) | `videos.json` |
| `seo-index.json` | compact index the Worker reads for `/video/*`, `/category/*`, `/tag/*`, `/@user`, `/search/*` | `videos.json` |
| `sitemap.xml` | sitemap **index** pointing at the seven child sitemaps below | `videos.json` |
| `sitemap-pages.xml` | home + app | `videos.json` |
| `sitemap-categories.xml` | `/category/*` | `videos.json` |
| `sitemap-tags.xml` | `/tag/*` (tags with ≥2 videos) | `videos.json` |
| `sitemap-users.xml` | `/@creator` profile landing pages (creators with ≥3 videos) | `videos.json` |
| `sitemap-searches.xml` | `/search/{query}` landing pages (tags with ≥20 videos) | `videos.json` |
| `sitemap-locales.xml` | hreflang variants `/es|pt|fr|ar/{tag,category}/*` | `videos.json` |
| `sitemap-videos.xml` | one entry per video with Google video sitemap tags | `videos.json` |
| `llms.txt` / `llms-full.txt` | AI-crawler landing pages (also served by the Worker at `/llms.txt`) | `videos.json` |
| `feed.xml` / `rss.xml` | Atom + RSS 2.0 feeds of the latest 50 videos (also at `/feed.xml`, `/rss.xml`) | `videos.json` |

`sitemap.xml` (the index) and `sitemap-videos.xml` are advertised in `robots.txt`.
In Google Search Console submit **`sitemap.xml` only** — the index discovers the
children. After a growth batch, re-submit it.

`robots.txt` is **per-bot**: ~38 named crawlers each get their own block with
`Content-Signal: ai-train=no, search=yes, ai-input=yes`, then the two sitemap
lines. Edit it directly (it is not generated).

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
- Worker name is **`shortxx-live`** (renamed three times in the Cloudflare
  dashboard on 2027-01-01: `gerbon-movies` → `short` → `shortxx` →
  `shortxx-live`; `wrangler.toml` tracks the current name). Deploying with a
  stale name would create a second, domain-less worker and leave the live site
  stuck on stale code — always confirm `name = "shortxx-live"` before deploying.
- Multi-account Cloudflare: the OAuth login that owns live shortxx is **lisascott**;
  plain `npx wrangler deploy` works and targets `shortxx-live`
  (`https://shortxx-live.lisascott.workers.dev`).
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
6. **No view counts, no like counts — anywhere.** The product deliberately has
   no engagement metrics: the feed never renders views or likes, and the like
   button is a guest-only toggle with no server-side count. Therefore **never
   emit `interactionStatistic` / `userInteractionCount` in JSON-LD**, and never
   write `pv`/`likes` into `seo-index.json`. Markup must match the product.
