# Backlink playbook — shortxx.live

Goal: **outrank nuditok.com, fikfap.com and xxxfollow.com on the queries they win
through domain authority.** They are not beating us on content or on-page SEO
after Phases 1–4; the remaining gap is *referring domains*.

This doc is the strategy. The live target list lives in
[`outreach-targets.md`](outreach-targets.md).

---

## 1. KPIs (what "done" looks like)

| Metric | Where to read it | First target |
|---|---|---|
| Referring domains (RD) | GSC → Links, or a backlink checker | beat fikfap's RD count |
| Discovered links | GSC → Links → Discovered | +250 RD in 90 days |
| Top-10 rankings for tag queries | GSC → Performance → query filter | 100 queries |
| Video-pack / video carousel hits | GSC → Performance → Search type | steady growth |
| `link` / `embed` referrals | Analytics → Acquisition | any (signals real embeds) |

Track RD **count**, not total backlinks — 10,000 links from one forum domain
move rankings far less than 500 links from 500 domains.

---

## 2. Linkable assets we already own (built Phases 1–4)

These exist now. The whole playbook is *pointing the right domains at them*.

| Asset | URL | Why it earns links |
|---|---|---|
| **oEmbed endpoint** | `/oembed?url=<video url>` | anyone can embed a video card; every embed is a link. Spec-compliant, CORS `*`. |
| **Creator profiles** | `/@{username}` | stable, human-meaningful URL — the natural thing to cite when a creator is discussed. |
| **Tag pages** | `/tag/{slug}` | canonical destination for a topic; 223 indexable. |
| **Search landing pages** | `/search/{query}-videos` | targets long-tail queries (72 indexed). |
| **RSS + Atom feeds** | `/rss.xml`, `/feed.xml` | feed directories and aggregators pick these up automatically. |
| **llms.txt / llms-full.txt** | `/llms.txt` | AI crawlers cite it; drives `ai-input` referral traffic. |
| **Sitemap index** | `/sitemap.xml` | 7 children, ~5,000 URLs — makes the whole site crawlable in one hop. |
| **PWA** | `/app` | installable, no store listing — linkable to PWA directories (see below). |

> **Highest-leverage single action:** the oEmbed endpoint. It converts *one*
> outreach email into a **permanent, auto-updating** link on someone else's page.
> A blog post embedding a video keeps linking to us forever with zero maintenance.

---

## 3. Core method: competitor referring-domain gap analysis

This is the part that keeps working. Competitors have already done the hard work
of finding sites that link to adult video sites — we just read their homework.

### Step 1 — pull their referring domains

Free options (no account needed for a first look):

- **Ahrefs free backlink checker** — `ahrefs.com/backlink-checker`, enter domain.
  Shows top 100 backlinks free; sign up for the full list.
- **Semrush** — free tier gives a limited backlink report.
- **Ubersuggest** — 3 free queries/day.
- ** Moz Link Explorer** — free tier, limited rows.

Run for all three competitors:

```
nuditok.com
fikfap.com
xxxfollow.com
shortxx.live        ← ours, for the baseline
```

### Step 2 — diff them

Export each list as CSV, then:

```bash
# domains linking to a competitor but NOT to us
comm -13 <(sort ours.txt) <(sort theirs.txt)
```

Repeat for each competitor, then **union** the three result sets. Those are the
domains that (a) link to adult content and (b) already link to a site competing
with us — the highest-probability outreach targets that exist.

### Step 3 — classify each domain

| Class | Signal | Action |
|---|---|---|
| **A — editable** | forum profile/signature, directory submission form, guest post, resource page | outreach this week |
| **B — editorial** | news article, blog mention, listicle | pitch a story angle |
| **C — paid** | link marketplace, sponsored post | budget decision — see §6 |
| **D — junk** | link farm, PBN, spam directory | **skip** — risk without reward |

### Step 4 — also diff *our* links

Find domains linking to a competitor's `/video/…` or `/tag/…` but not to ours —
these prove the site accepts this *kind* of link, which makes the pitch much
easier ("I saw you linked to X, here's a better/newer resource").

---

## 4. Tactics, ranked by effort ÷ expected value

### Tier 1 — do first (low effort, compounding)

1. **Embed outreach via oEmbed.** Find blogs/forums that embed adult video
   cards. Send one line: *"you can embed any of our videos with a card — here's
   the oEmbed spec + a demo."* One email → permanent link.
2. **PWA directories.** We're an installable PWA with no store listing, so
   directories are open to us and most general ones reject adult *apps* but have
   no rule against a *web* app. See `outreach-targets.md` §A3.
3. **Feed directories.** Submit `/rss.xml`. Low value per link, near-zero effort,
   and some aggregators pass real referral traffic.
4. **Fix link rot.** GSC → Links → check for `404` inbound links and 301 them to
   the nearest live equivalent. Free ranking recovery.
5. **Claim every unlinked mention.** Search `shortxx` and the site name; ask for
   a link where we're named without one.

### Tier 2 — steady effort (the actual growth engine)

6. **Competitor-gap directory submissions** (§3 Step 2 output). Submit to every
   Class A domain on the list.
7. **Trade-press & industry commentary.** AVN, XBIZ and YNOT run news; a genuine
   story angle (we're a no-app PWA, our sitemap structure, a data observation
   about short-video consumption) gets covered where a "please link to us" email
   never will.
8. **Data/PR assets.** Publish something quotable — a monthly "top tags" report
   generated from our own catalog. Journalists link to data, not to homepages.
   We already generate all of this in `build-seo.mjs`.
9. **Forum participation** (not spam): AdultWebmasterWorld and similar have real
   webmaster traffic; a genuinely useful answer in a signature-bearing account
   outperforms 500 paste-and-run posts.

### Tier 3 — only with budget and clear ROI

10. **Sponsored posts / link placements** on adult blogs. Price it against the
    value of the ranking it wins, never against the DA number being quoted.
11. **Link-marketplace purchases.** Treat as paid media with a hard cap and
    `rel="sponsored"` disclosure where required.

---

## 5. Anchor text strategy

Bad anchors are the fastest way to trip a spam signal. Use this mix:

| Share | Anchor | Example |
|---|---|---|
| ~50% | **URL / brand** | `shortxx.live`, `https://shortxx.live` |
| ~30% | **brand + topic** | `Shortxx shower videos` |
| ~15% | **natural phrase** | `this creator's profile`, `watch it here` |
| ≤5% | **exact match** | `shower videos` |

Never use the same exact-match anchor from many domains. Vary it, and prefer
**deep links** (`/tag/shower`, `/@user`, `/video/…`) over the homepage — deep
links rank the specific page *and* look natural.

---

## 6. What NOT to do (risk table)

| Tactic | Why not |
|---|---|
| PBNs / link farms | deindex risk; worthless against three sites that already rank |
| Comment spam, mass forum posts | burns the domain name's reputation before it grows |
| Buying DA/PA scores | metrics, not links — Google sees the same thing you bought |
| Reciprocal link rings | pattern-matched easily at our scale |
| Hidden links, `display:none` anchors | explicit spam signal |
| Scraping and republishing competitor video | copyright + DMCA counter-risk; loses trust |

**Compliance, non-negotiable:** every outreach must be for legal adult content
only; keep the RTA-5042 label and `max-rating` meta (Phase 1) intact; honour
`Content-Signal: ai-train=no` we publish in `robots.txt`; comply with each
platform's ToS; never place links on sites hosting non-consensual or underage
material — a single association there is unrecoverable.

---

## 7. Cadence

| When | Action |
|---|---|
| **Week 1** | Baseline RD export for all 4 domains; fix link rot; submit PWA + feed directories |
| **Weekly** | 25 outreach emails from the Class A list; log every response in the tracker |
| **Monthly** | Re-run competitor gap diff (new links = fresh targets); publish one quotable data asset |
| **Quarterly** | Prune toxic links in GSC Disavow; re-check RD vs. competitors |

---

## 8. Measurement loop

1. **Before** any campaign: record current RD count per competitor.
2. **After** each batch: GSC → Links → Discovered links, filtered to the date range.
3. **Rankings**: GSC → Performance → filter to `tag` and `search` queries, compare
   position 4-week-over-week.
4. If RD rises but rankings don't → the links are low-quality (revisit §3 Step 3
   classification). If rankings rise without RD → on-page is carrying it; keep
   producing content and revisit §4.

---

## Related docs

- [`outreach-targets.md`](outreach-targets.md) — the live target list + templates
- [`build-and-deploy.md`](build-and-deploy.md) — the assets listed in §2
- [`verify.md`](verify.md) — how to validate everything above
