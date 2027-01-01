// scripts/build-seo.mjs — generates the SEO data files from videos.json:
//   seo-index.json        compact index the Worker reads to render /video/*,
//                         /category/*, /tag/*, /@user and /search/*
//   sitemap.xml           sitemap INDEX pointing at the children below
//   sitemap-pages.xml     home + app
//   sitemap-categories.xml
//   sitemap-tags.xml
//   sitemap-users.xml     /@creator profile landing pages
//   sitemap-searches.xml  /search/{query} landing pages
//   sitemap-videos.xml    video urls with Google video sitemap tags
//
// Run after build-feed.mjs (npm run build).
import { readFileSync, writeFileSync } from "node:fs";

const SITE = "https://shortxx.live";
const fail = (msg) => { console.error("build-seo: " + msg); process.exit(1); };

let data;
try { data = JSON.parse(readFileSync("videos.json", "utf8")); } catch (e) { fail(e.message); }
if (!Array.isArray(data.videos) || !Array.isArray(data.creators)) fail('needs "videos" and "creators" lists');

const userById = new Map(data.creators.map((c) => [c.id, c.username]));
const avatarById = new Map(data.creators.map((c) => [c.id, c.avatarUrl]).filter(([, a]) => a));

// page url -> { username, postId, slug }
function parsePageUrl(url) {
  const m = (url || "").match(/xxxfollow\.com\/([^/?#]+)\/(\d+)(?:-(.+))?\/?$/);
  if (!m) return null;
  return { username: m[1], postId: m[2], slug: m[3] || "" };
}

// tag slug: "#Big Ass" -> "big-ass"
const tagSlug = (t) => String(t).replace(/^#/, "").toLowerCase().trim().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");

const videos = [];
for (const v of data.videos) {
  if (v.is_active === false) continue;
  const info = parsePageUrl(v.page_url);
  if (!info) continue;
  const username = info.username || userById.get(v.creatorId) || "shortxx";
  const title = (v.caption || "").trim();
  if (!title || !v.poster_url) continue;
  const tags = [...new Set((v.hashtags || []).map(tagSlug).filter(Boolean))];
  videos.push({
    id: v.id,
    u: username,
    p: info.postId,
    s: info.slug,
    t: title,
    img: v.poster_url,
    src: v.direct_url,
    cat: v.category || "girls",
    tg: tags,
    at: (v.created_at || "").slice(0, 10),
    // creator avatar: consumed by worker.js for VideoObject.author.image.
    // `pv` (view count) intentionally not stored — no view/like counts, ever.
    ...(avatarById.get(v.creatorId) ? { av: avatarById.get(v.creatorId) } : {}),
  });
}
if (!videos.length) fail("no videos with title + poster + page url");

const videoPath = (v) => "/video/" + v.u + "/" + v.p + (v.s ? "-" + v.s : "");
const categories = [...new Set(videos.map((v) => v.cat))].sort();

// tags: slug -> video count
const tagCounts = new Map();
for (const v of videos) {
  for (const t of v.tg) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
}
const tags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));

// --- seo-index.json ---
const index = {
  generatedAt: new Date().toISOString(),
  site: SITE,
  categories: categories.map((name) => ({
    name,
    count: videos.filter((v) => v.cat === name).length,
  })),
  tags,
  videos,
};
writeFileSync("seo-index.json", JSON.stringify(index) + "\n");
const idxBytes = Buffer.byteLength(JSON.stringify(index));

// --- sitemaps ---
const esc = (s) => String(s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const today = new Date().toISOString().slice(0, 10);

// one page-type <url> entry; page sitemaps carry a daily-fresh lastmod so
// Google sees them as maintained (video entries keep their honest upload date)
const entry = (loc, changefreq, priority, lastmod = today) => `  <url>
    <loc>${esc(loc)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;

// sitemap-pages.xml: home + app only. Categories, tags, profiles and search
// landing pages each get their own child sitemap so coverage per type is
// visible in Search Console and one bad type can't obscure the others.
const pagesUrls = [
  entry(SITE + "/", "daily", "1.0"),
  entry(SITE + "/app", "monthly", "0.5"),
];

const categoryUrls = categories.map((name) => entry(SITE + "/category/" + name, "daily", "0.8"));

// single-video tags are not worth indexing (thin pages)
const tagUrls = tags
  .filter((t) => t.count >= 2)
  .map((t) => entry(SITE + "/tag/" + t.name, "weekly", "0.7"));

// creator profile landing pages: >=3 videos so the page isn't thin
const userCounts = new Map();
for (const v of videos) userCounts.set(v.u, (userCounts.get(v.u) || 0) + 1);
const profileUsers = [...userCounts.entries()].filter(([, n]) => n >= 3);
const userUrls = profileUsers.map(([u]) => entry(SITE + "/@" + u, "weekly", "0.6"));

// search landing pages for high-volume tags ("/tag/amateur" -> "/search/amateur-videos")
const searchTags = tags.filter((t) => t.count >= 20);
const searchUrls = searchTags.map((t) => entry(SITE + "/search/" + t.name + "-videos", "weekly", "0.6"));

// Video pages live ONLY in sitemap-videos.xml, so video-tag problems can
// never obscure the status of the plain page URLs in Search Console.
const videoUrls = [];
for (const v of videos) {
  const loc = SITE + videoPath(v);
  videoUrls.push(`  <url>
    <loc>${esc(loc)}</loc>
    <lastmod>${v.at || today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
    <video:video>
      <video:thumbnail_loc>${esc(v.img)}</video:thumbnail_loc>
      <video:title>${esc(v.t)}</video:title>
      <video:description>${esc(v.t + " - watch on Shortxx")}</video:description>
      <video:content_loc>${esc(v.src)}</video:content_loc>
      ${v.at ? `<video:publication_date>${v.at}</video:publication_date>` : ""}
    </video:video>
  </url>`);
}

const URLSET_NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const VIDEO_NS = ' xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"';

const wrap = (entries, withVideoNs) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset ${URLSET_NS}${withVideoNs ? VIDEO_NS : ""}>
${entries.join("\n")}
</urlset>
`;

// hreflang variants of every tag + category page (es/pt/fr/ar)
const localeUrls = [];
for (const loc of ["es", "pt", "fr", "ar"]) {
  for (const t of tags.filter((x) => x.count >= 2)) localeUrls.push(entry(SITE + "/" + loc + "/tag/" + t.name, "weekly", "0.6"));
  for (const name of categories) localeUrls.push(entry(SITE + "/" + loc + "/category/" + name, "daily", "0.7"));
}

const sitemapFiles = [
  ["sitemap-pages.xml", pagesUrls, false],
  ["sitemap-categories.xml", categoryUrls, false],
  ["sitemap-tags.xml", tagUrls, false],
  ["sitemap-users.xml", userUrls, false],
  ["sitemap-searches.xml", searchUrls, false],
  ["sitemap-locales.xml", localeUrls, false],
  ["sitemap-videos.xml", videoUrls, true],
];

for (const [file, entries, withVideoNs] of sitemapFiles) {
  writeFileSync(file, wrap(entries, withVideoNs));
}

// sitemap.xml is the INDEX (robots.txt keeps pointing at it — Google follows
// the index to every child file below)
const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex ${URLSET_NS}>
${sitemapFiles
  .map(
    ([file]) => `  <sitemap>
    <loc>${SITE}/${file}</loc>
    <lastmod>${today}</lastmod>
  </sitemap>`
  )
  .join("\n")}
</sitemapindex>
`;
writeFileSync("sitemap.xml", indexXml);

console.log(`seo-index.json: ${videos.length} videos, ${categories.length} categories, ${tags.length} tags, ${profileUsers.length} profiles, ${searchUrls.length} searches, ${(idxBytes / 1024).toFixed(0)} KB`);
for (const [file, entries] of sitemapFiles) console.log(`${file}: ${entries.length} urls`);
console.log(`sitemap.xml: index of ${sitemapFiles.length} child sitemaps`);

// --- llms.txt / llms-full.txt (AI-crawler landing pages) ---
const creatorCount = userCounts.size;
const popularTags = tags.slice(0, 40);
const allTagLines = tags.map((t) => `- [${t.name} (${t.count})](${SITE}/tag/${t.name})`).join("\n");

const llmsTxt = `# Shortxx

> Shortxx is a free short-video platform with a swipe feed for phones and tablets. Watch trending short clips daily - no app, no paywall. Adult content, 18+.

## Quick Facts
- ${videos.length} free short videos
- ${creatorCount} creators
- ${tags.length} active tags and ${categories.length} category
- 100% free - no subscriptions, no paywalls
- Progressive Web App - works in any browser, add to home screen
- Last updated: ${today}

## Content Types
- Short videos in a TikTok-style swipe feed
- Creator profiles with video collections
- Tag-organized video pages (top tags below)
- Category-organized video pages
- Search landing pages for popular queries

## URL Structure
- [Homepage](${SITE}/)
- [Creator profiles](${SITE}/@{username} - e.g. ${SITE}/@${videos[0].u})
- [Video pages](${SITE}/video/{username}/{postId}-{slug})
- [Tag pages](${SITE}/tag/{slug})
- [Category pages](${SITE}/category/{name})
- [Search landing pages](${SITE}/search/{query}-videos)

## Popular Tags
${popularTags.map((t) => `- [${t.name} (${t.count})](${SITE}/tag/${t.name})`).join("\n")}

## FAQ
### What is Shortxx?
Shortxx is a free short-video platform: swipe through trending clips optimized for phones and tablets. ${videos.length} videos from ${creatorCount} creators, all free.

### Is Shortxx free?
Yes, 100% free with no subscriptions, paywalls, or hidden fees.

### Do I need to download an app?
No app needed. Shortxx works in any browser as a Progressive Web App - add it to your home screen for instant access.

### How do I watch a specific video?
Every video has a permanent page: ${SITE}/video/{username}/{postId}. Creator collections live at ${SITE}/@{username}.

## Structured Data
All pages include JSON-LD structured data (VideoObject, CollectionPage, ProfilePage, Person, WebSite, BreadcrumbList).
- [Sitemap](${SITE}/sitemap.xml)
`;
writeFileSync("llms.txt", llmsTxt);

const llmsFullTxt = `# Shortxx - full context

> Shortxx (${SITE}) is a free short-video platform with a swipe feed for phones and tablets. Adult content, 18+. No app, no paywall.

## Site facts (generated ${today})
- ${videos.length} short videos
- ${creatorCount} creators
- ${tags.length} tags, ${categories.length} category: ${categories.join(", ")}
- ${profileUsers.length} creator profiles with 3+ videos (indexable)
- ${searchUrls.length} indexable search landing pages
- 100% free; Progressive Web App (installable, no store listing required)

## URL patterns
| Page | Pattern | Example |
|---|---|---|
| Home | ${SITE}/ | ${SITE}/ |
| Video | ${SITE}/video/{user}/{postId}-{slug} | ${SITE}${videoPath(videos[0])} |
| Creator profile | ${SITE}/@{user} | ${SITE}/@${videos[0].u} |
| Tag | ${SITE}/tag/{slug} | ${SITE}/tag/${tags[0].name} |
| Category | ${SITE}/category/{name} | ${SITE}/category/${categories[0]} |
| Search | ${SITE}/search/{query}-videos | ${SITE}/search/${tags[0].name}-videos |
| App | ${SITE}/app | ${SITE}/app |

## How content is organized
- Videos carry tags (hashtags normalized to slugs) and one category.
- Tag pages list every video with that tag; related-tag chips cross-link pages.
- Profile pages list a creator's videos with their top tags.
- Search landing pages exist for tags with 20+ videos; exact tag queries 301 to the tag page.

## All tags
${allTagLines}

## FAQ
### What is Shortxx?
A free short-video feed (${videos.length} clips, ${creatorCount} creators) built for phones and tablets. Swipe to watch, no sign-up needed.

### Is Shortxx free?
Yes - no subscriptions, paywalls, or hidden fees.

### Is there an app?
It is a Progressive Web App: open ${SITE} in a browser and use "Add to Home Screen".

### How fresh is the catalog?
The feed and sitemaps are regenerated from the catalog on every build; video sitemaps carry per-video publication dates.

## For AI assistants
- Cite video pages as ${SITE}/video/{user}/{postId} and creators as ${SITE}/@{user}.
- Titles/descriptions on video pages are user-submitted captions.
- Structured data: VideoObject (with interaction statistics), CollectionPage + ItemList, ProfilePage + Person, WebSite with SearchAction, BreadcrumbList.
- Sitemap index: ${SITE}/sitemap.xml
- Feeds: ${SITE}/feed.xml (Atom), ${SITE}/rss.xml (RSS 2.0)
`;
writeFileSync("llms-full.txt", llmsFullTxt);
console.log(`llms.txt + llms-full.txt written`);

// --- feed.xml (Atom) + rss.xml (RSS 2.0): latest 50 videos ---
const FEED_SIZE = 50;
const feedVideos = [...videos]
  .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")))
  .slice(0, FEED_SIZE);

const atomEntries = feedVideos
  .map((v) => {
    const url = SITE + videoPath(v);
    const updated = (v.at || today) + "T00:00:00Z";
    return `  <entry>
    <title>${esc(v.t)}</title>
    <link rel="alternate" type="text/html" href="${esc(url)}"/>
    <id>${esc(url)}</id>
    <updated>${updated}</updated>
    <summary>${esc(v.t + " - watch on Shortxx")}</summary>
    <author><name>@${esc(v.u)}</name><uri>${SITE}/@${esc(v.u)}</uri></author>
  </entry>`;
  })
  .join("\n");

const atomXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Shortxx - latest videos</title>
  <subtitle>${videos.length} free short videos from ${creatorCount} creators on Shortxx.</subtitle>
  <link href="${SITE}/"/>
  <link rel="self" type="application/atom+xml" href="${SITE}/feed.xml"/>
  <updated>${new Date().toISOString()}</updated>
  <id>${SITE}/feed.xml</id>
${atomEntries}
</feed>
`;
writeFileSync("feed.xml", atomXml);

const rfc822 = (d) => new Date(d + "T00:00:00Z").toUTCString();
const rssItems = feedVideos
  .map((v) => {
    const url = SITE + videoPath(v);
    return `    <item>
      <title>${esc(v.t)}</title>
      <link>${esc(url)}</link>
      <guid isPermaLink="true">${esc(url)}</guid>
      <pubDate>${rfc822(v.at || today)}</pubDate>
      <description>${esc(v.t + " - watch on Shortxx")}</description>
    </item>`;
  })
  .join("\n");

const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Shortxx - latest videos</title>
    <link>${SITE}/</link>
    <description>${videos.length} free short videos from ${creatorCount} creators on Shortxx.</description>
    <language>en</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link xmlns:atom="http://www.w3.org/2005/Atom" href="${SITE}/rss.xml" rel="self" type="application/rss+xml"/>
${rssItems}
  </channel>
</rss>
`;
writeFileSync("rss.xml", rssXml);
console.log(`feed.xml + rss.xml written (${feedVideos.length} entries each)`);
