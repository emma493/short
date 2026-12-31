# Creator data — avatars and bio links

## Avatar photos (`avatarUrl`)

**Tool:** `scripts/fetch-avatars.mjs` (canonical location — the pipeline scripts
live in `scripts/`).

For every creator in `videos.json` it fetches `https://www.xxxfollow.com/{username}`
and picks the owner avatar: the `/media/fans/avatar/{a}/{b}/` image whose id pair
matches the page cover (`og:image` → `/cover/{a}/{b}/`), falling back to the first
avatar image on the page.

### Usage

```bash
node scripts/fetch-avatars.mjs              # fetch only creators missing an avatar (cheap re-run)
node scripts/fetch-avatars.mjs --refresh    # re-fetch everyone
node Tools/verify/verify-avatars.mjs        # prove coverage + consistency
```

### Behaviour (built for large batches)

- **Merge-safe sidecar** `py/avatars.json` — username → avatar URL. Re-runs never
  clobber what's already found.
- Concurrency 5, 250 ms pacing between requests, 30 s timeout, 3 retries.
- **Skip-already-found** — the first run hit rate-limits (174 failures out of 821);
  the second run swept the remainder with 0 failures. Re-runs are cheap.
- Results are applied into `videos.json` `creators[].avatarUrl`, which is the single
  source of truth; `npm run build` passes it through to `feed.json`.

### Verification

`Tools/verify/verify-avatars.mjs` asserts: 100% of creators have a valid
`avatarUrl`, sidecar/videos/feed agree (0 mismatches), unique-image sanity, a HEAD
sample returns `200 image/webp`, and the frontend chain
(`feed.json → vid.js → store → creator.js → #sx-creator-img`) is intact with
placeholder fallback still working.

The frontend needs no changes when avatars are added — the paint code already
reads `store.current.avatarUrl` and falls back to the gray placeholder on error.

## Bio links (`bioLinks`) — built

**Decision:** only the **bio links** are collected. The bio *text* is deliberately
never stored — some creators have bad/broken bios that may cause issues, and the
existing `bio` field in `videos.json` stays `null` (verified: 0 non-null).

**Tool:** `scripts/fetch-biolinks.mjs` (canonical location, next to `fetch-avatars`).

```bash
node scripts/fetch-biolinks.mjs                 # fetch only creators not yet in the sidecar
node scripts/fetch-biolinks.mjs --refresh       # re-check everyone
node scripts/fetch-biolinks.mjs --only name1,name2   # spot-check: print links, write nothing
node Tools/verify/verify-biolinks.mjs           # prove validity + pass-through
```

### What it collects (all links, no cap)

1. **JSON-LD `mainEntity.sameAs`** — primary source, the creator's full list
2. **Rendered `urlsHolder` anchors** — secondary
3. **Any anchor whose label looks like a URL** — catches clickbait-wrapped links
   where `href` is an ad smartlink: **the label is kept, never the smartlink**
4. Deduped (www/non-www, trailing slash and query variants collapse), `http://`
   upgraded to `https://`, ad hosts (`apiguinee.org`, `adsterra.com`) and
   xxxfollow self/media links filtered out

### Behaviour (same proven pattern as avatars)

- Merge-safe sidecar `py/biolinks.json` — **union** of old + new finds, so re-runs
  never lose a link; creators with zero links are recorded as `[]` (never refetched)
- Concurrency 5, 250 ms pacing, 30 s timeout, 3 retries, skip-already-found
- Applied into `videos.json` `creators[].bioLinks` (idempotent); `npm run build`
  passes it through to `feed.json` (`build-feed` spreads creator objects)

### First run results (2026-12-31)

- **821/821 fetched, 0 failures** — 1,604 links across **778 creators** (43 have none)
- Max 5 links on one creator; **398 creators have 2+ links**
- Top hosts: onlyfans 408, camsoda 187, instagram 169, chaturbate 102, stripchat 163
- Verify: **13/13 ALL PASS** (valid https, no ad/self hosts, no dupes, no bio text,
  feed pass-through exact, avatarUrl untouched, sample HEADs reachable — a few
  403/405s are sites blocking the HEAD method, not dead links)

## Where new creators come from

`scripts/merge.mjs` rebuilds the `creators[]` list from the usernames actually in
use in the feed — so a new batch of videos automatically creates its creators.
After any batch: run the avatar tool (it skips existing), then the verifier.
