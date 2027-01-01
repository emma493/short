# Outreach target list — shortxx.live

Companion to [`backlink-playbook.md`](backlink-playbook.md).

> **Read this first.** This list was compiled **without live web search** (search
> was unavailable when it was written). Every entry carries a confidence flag.
> **Verify each URL resolves and accepts submissions before spending time on it** —
> directories churn constantly. The real, self-renewing list comes from §B.

**Confidence flags:** 🟢 high (stable, well-known) · 🟡 medium (exists, but check
the submission path) · 🔴 verify (may have moved or closed)

---

## A. Tier 1 — start here

### A1. Adult industry trade press 🟢

These are the highest-authority links available to an adult site, and they're
*editorial* — which is exactly the kind Google doesn't discount.

| Target | Why | Angle that works |
|---|---|---|
| **AVN** (`avn.com`) | adult trade publication, news + lists | a data story, not a link request |
| **XBIZ** (`xbiz.com`) | trade news, market coverage | industry trend / data |
| **YNOT** (`ynot.com`) | news + **webmaster forum** (doubles as A2) | genuine forum participation |
| **FreeOnes** (`freeones.com`) | has a directory/links surface | directory submission |

**Pitch angle that actually lands:** we are a *no-app, no-paywall PWA* serving
short video — that's a counter-narrative to the app-store-driven market. Lead
with the observation, attach one quotable number, mention the site once.

### A2. Webmaster & SEO forums 🟢

| Target | Notes |
|---|---|
| **AdultWebmasterWorld** | long-running adult webmaster forum; profile + signature links are the norm. **Participate first**, pitch second. |
| **YNOT forum** | same rule — useful answers, then a signature. |
| **TrafficPlanter / adult-SEO communities** 🔴 | adult-SEO-specific groups move between platforms; search for the current one before joining. |

> Rule: **10 genuinely useful posts before 1 promotional link.** Forums are the
> one place where being obviously promotional gets you banned rather than ranked.

### A3. PWA directories 🟡 — *unusually good fit for us*

We're an installable Progressive Web App with **no store listing**, which is
precisely what these directories index. Most general directories reject adult
*apps*; a web app has no store record to reject.

| Target | Notes |
|---|---|
| **PWABuilder** (`pwabuilder.com`) | Microsoft-backed; gallery + scoring |
| **AppScope** (`appscope.app`) | PWA directory with ratings |
| **AppsCo** (`appsco.pe`) | PWA showcase |
| **pwa.rocks** 🔴 | check it still operates |

Point them at `https://shortxx.live/app`.

### A4. Feed directories & aggregators 🟢

Near-zero effort. Submit `https://shortxx.live/rss.xml` (RSS 2.0) and
`https://shortxx.live/feed.xml` (Atom) — both ship 50 entries and were built in
Phase 4.

| Target | Notes |
|---|---|
| **Feedly** | publisher/subscriber discovery |
| **Inoreader** | accepts manual feed submission |
| **Feedbin / Feed Wrangler** | smaller, but each is a distinct RD |
| Feed aggregators generally 🔴 | this space churns; search "submit rss feed directory" at the time of execution |

### A5. Developer / technical channels 🟢 — *the non-obvious one*

We built genuinely reusable engineering: a Cloudflare Worker that SSRs video,
tag, profile and search pages from a JSON index; a sitemap index with 7 children;
an oEmbed endpoint. That's real content for developer audiences, and developer
domains (GitHub, Stack Exchange) are the highest-trust links on the web.

| Target | Angle |
|---|---|
| **GitHub** | open-source `Tools/verify/validate-split.mjs` + `diag-video-sitemap.mjs` as a standalone "sitemap index validator". README links back to the site's sitemap as the test fixture. |
| **Stack Overflow / Webmasters SE** | answer `sitemap index vs sitemap set`, `Cloudflare Workers run_worker_first`, `video:content_loc vs player_loc` — all questions we've actually solved. |
| **Cloudflare community** | write-up of the SSR-from-JSON-index approach. |

> These are mostly `rel="nofollow"` — the value is **referral traffic + E-E-A-T**,
> not raw link equity. Worth doing anyway; they're the links a competitor can't
> cheaply copy.

---

## B. The real target list — generate it (do this first)

Directories go stale; competitor backlink profiles don't. This is the list that
matters.

```bash
# 1. Pull referring domains for each site (free tier of any backlink checker)
#    ahrefs.com/backlink-checker  |  semrush.com  |  ubersuggest.com
#    → export CSV for: nuditok.com  fikfap.com  xxxfollow.com  shortxx.live

# 2. Diff: who links to them but not to us
comm -13 <(sort shortxx.txt) <(sort nuditok.txt)
comm -13 <(sort shortxx.txt) <(sort fikfap.txt)
comm -13 <(sort shortxx.txt) <(sort xxxfollow.txt)
#    → union the three outputs = your working list
```

Then classify each domain:

| Class | Meaning | Do |
|---|---|---|
| **A** | has a submission form / editable profile / guest posts | outreach this week |
| **B** | editorial mention only | pitch a story angle |
| **C** | paid placement | budget decision, cap it, use `rel="sponsored"` |
| **D** | link farm / PBN / spam directory | **skip entirely** |

**The single most valuable line in that output** is any domain linking to a
competitor's `/video/…` or `/tag/…` page — it proves the site accepts exactly
the kind of link we'd be asking for.

---

## C. Long-shot / verify-before-use 🔴

Listed because they *may* be open to adult; each needs checking.

- **Press-release wires** (EIN Presswire, GlobeNewswire) — some accept adult
  B2B news, many don't. Confirm policy first; never wire consumer adult content.
- **Journalist-query services** (Connectively, Qwoted, Featured.com) — adult
  rarely comes up, but trade-press queries do.
- **Reddit / niche forums** — read each community's self-promotion rule *before*
  posting. One ban poisons the account for good.
- **Adult link marketplaces** — only as capped paid media, never as the strategy.

---

## D. Outreach templates

### D1. Embed (highest ROI — uses the Phase 4 oEmbed endpoint)

```
Subject: embeddable video cards for [their site]

Hi [name],

Saw [their article/post]. We run shortxx.live — short video, no app, no paywall.

You can drop a card for any of our videos into a post with one line: we ship a
spec-compliant oEmbed endpoint, so it renders as a proper preview, not a bare
URL. Demo:

  https://shortxx.live/oembed?url=https%3A%2F%2Fshortxx.live%2Fvideo%2F[user]%2F[postId]

Full endpoint: https://shortxx.live/oembed?url=<any video url>

Happy to send a few clips that fit your audience if that's easier.

— [you]
```

### D2. Directory / PWA listing

```
Subject: PWA listing — shortxx.live (installable, no store listing)

Hi [directory team],

Please consider adding shortxx.live to [directory].

  Site:     https://shortxx.live
  App page: https://shortxx.live/app
  Type:     Progressive Web App (installable, no app-store listing)
  Feed:     https://shortxx.live/rss.xml
  Contact:  [email]

It's a free short-video PWA for phones and tablets; 3,557 videos, 821 creators,
updated on every build. Happy to provide screenshots or an APK-free install
walkthrough.

— [you]
```

### D3. Trade press (lead with the story, never with the link)

```
Subject: [one-line data hook] — shortxx.live

Hi [name],

[One sentence: the counter-intuitive observation, with a number.]

We see it across [N] videos / [N] creators on shortxx.live — [2 sentences of
actual substance]. Happy to share the underlying figures if useful.

[Name, role] — https://shortxx.live
```

> Note: **no "please link to us"** in press outreach. The link is a side effect
> of being useful.

---

## E. Tracking log

Copy into a sheet; one row per attempt.

| Date | Domain | Source (§A/§B) | Class | Contact | Angle sent | Response | Link landed | RD? |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

Review weekly. If a Class A domain has no response after two touches, move on —
volume beats persistence at this stage.

---

## Related docs

- [`backlink-playbook.md`](backlink-playbook.md) — strategy, anchor mix, risk table, cadence
- [`build-and-deploy.md`](build-and-deploy.md) — the assets these links point at
