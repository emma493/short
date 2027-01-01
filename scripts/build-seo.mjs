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
    pv: typeof v.views === "number" ? v.views : 0,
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

const sitemapFiles = [
  ["sitemap-pages.xml", pagesUrls, false],
  ["sitemap-categories.xml", categoryUrls, false],
  ["sitemap-tags.xml", tagUrls, false],
  ["sitemap-users.xml", userUrls, false],
  ["sitemap-searches.xml", searchUrls, false],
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
