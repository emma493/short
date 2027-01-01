# Adding videos — the ingest workflow

Goal: process a batch of new video links (target: past **10,000+ videos**) so they
go live as pages, feed entries, and — for new creators — profile circles.

## The data model

`videos.json` is the single source of truth. Two lists:

```jsonc
{
  "creators": [ { "id", "username", "avatarUrl", "bio", "followers",
                  "following", "likesTotal", "category", "is_active", "created_at" } ],
  "videos":   [ { "id", "direct_url", "page_url", "source_webpage", "creatorId",
                  "category", "caption", "hashtags", "is_active", "views", "likes",
                  "status", "status_error", "hls_url", "poster_url",
                  "created_at", "last_viewed" } ]
}
```

Everything downstream is **generated** from it:

| Output | Produced by | Notes |
|---|---|---|
| `feed.json` | `scripts/build-feed.mjs` | what the website fetches (network-bypassed by the service worker) |
| `seo-index.json` | `scripts/build-seo.mjs` | compact index the Worker reads for `/video/*`, `/category/*`, `/tag/*`, `/@user`, `/search/*` |
| `sitemap.xml` | `scripts/build-seo.mjs` | sitemap **index** pointing at the child sitemaps below |
| `sitemap-pages.xml` | `scripts/build-seo.mjs` | home + app |
| `sitemap-categories.xml` | `scripts/build-seo.mjs` | `/category/*` |
| `sitemap-tags.xml` | `scripts/build-seo.mjs` | `/tag/*` (tags with ≥2 videos) |
| `sitemap-users.xml` | `scripts/build-seo.mjs` | `/@creator` profile landing pages (≥3 videos) |
| `sitemap-searches.xml` | `scripts/build-seo.mjs` | `/search/{query}` landing pages (tags with ≥20 videos) |
| `sitemap-locales.xml` | `scripts/build-seo.mjs` | hreflang variants `/es\|pt\|fr\|ar/{tag,category}/*` |
| `sitemap-videos.xml` | `scripts/build-seo.mjs` | one entry per video, Google video sitemap tags |
| `llms.txt`, `llms-full.txt` | `scripts/build-seo.mjs` | AI-crawler landing pages |
| `feed.xml`, `rss.xml` | `scripts/build-seo.mjs` | Atom + RSS 2.0, latest 50 videos |

Current size: **3,557 videos / 821 creators** (submit `sitemap.xml` — the index —
in Google Search Console; it discovers the children).

## The proven pipeline stages

These are the scripts that built the current feed. They are phase-specific — the
exact order for a new batch depends on the **shape of the links provided** (page
URLs vs direct MP4s vs a sitemap), so confirm the sequence before running.

1. **Collect the links** into `py/memory.txt` in the mapping format the pipeline
   already understands:
   ```
   SOURCE: https://www.xxxfollow.com/creatorname/123456-video-slug
   DIRECT_URL: https://www.xxxfollow.com/media/fans/post_public/1234/12345678/999123.mp4
   ```
   One `SOURCE:`/`DIRECT_URL:` pair per video. (`py/links.txt`,
   `py/extracted_urls.txt` are scratch lists used during collection.)

2. **`node scripts/fetch-sitemaps.mjs`** — one-time read-only pull of xxxfollow's
   post sitemaps. For every MP4 that belongs to us it records page URL, title,
   tags and thumbnail into `py/sitemap-data.json`. Only matching records are kept,
   so the file stays small even though raw sitemaps are hundreds of MB.

3. **`node scripts/audit-videos.mjs`** — HEAD-requests every video URL and records
   results in `py/link-audit.json`. Definitive answers are cached, so re-runs only
   retry timeouts/network errors. This is what keeps dead links out of the feed.

4. **`node scripts/enrich.mjs`** — local rewrite of `videos.json` from
   `py/memory.txt`: fills `title`/`caption` (decoded from the page URL slug),
   `poster_url`, `page_url`, `creatorId`; builds the creators list from usernames
   embedded in page URLs. *Phase-1 semantics: it also drops videos that have no
   title source — read its header before running it on a merged file.*

5. **`node scripts/merge.mjs`** — Phase-C merge of `videos.json` +
   `py/sitemap-data.json` + `py/link-audit.json` + `py/dropped-videos.json`:
   removes definitively dead videos (404/410), replaces fake hashtags with real
   tags, upgrades captions to full sitemap titles, recovers still-alive dropped
   videos, and **rebuilds the creators list from usernames actually in use** —
   this is how new creators appear automatically.

6. **`npm run build`** — regenerates `feed.json`, `seo-index.json`, the eight
   sitemap files (`sitemap.xml` index + seven children), `llms.txt`,
   `llms-full.txt`, `feed.xml` and `rss.xml`. Always run; always must be green.

7. **Verify** (see `verify.md`):
   - counts: videos/creators match between `videos.json` and `feed.json`
   - `node Tools/verify/validate-split.mjs` and `validate-content-loc.mjs`
   - for new creators: `node scripts/fetch-avatars.mjs` then
     `node Tools/verify/verify-avatars.mjs` (see `creator-data.md`)

8. **Browser smoke test** if UI-affecting files changed (see `browser-testing.md`).

## After a big batch grows the sitemaps

- Re-submit `sitemap.xml` (the index) in Google Search Console — it discovers the
   seven child sitemaps. It and `sitemap-videos.xml` are advertised in `robots.txt`.
- If any CSS/JS/HTML changed, bump `CACHE` in `sw.js` (see `build-and-deploy.md`).
- Nothing goes live without explicit deploy approval.

## New creators checklist

When a batch introduces creators that didn't exist before:

1. `merge.mjs` (or `enrich.mjs`) adds them to `videos.json` `creators[]`
   automatically from the usernames in the page URLs.
2. Run `scripts/fetch-avatars.mjs` — it skips creators that already have an
   avatar, so only the new ones are fetched.
3. Run `Tools/verify/verify-avatars.mjs` — expects 100% coverage.
4. (Done) bio-link enrichment — `scripts/fetch-biolinks.mjs`, then
   `Tools/verify/verify-biolinks.mjs` (see `creator-data.md`).
