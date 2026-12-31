// scripts/build-seo.mjs — generates the SEO data files from videos.json:
//   seo-index.json  compact index the Worker reads to render /video/* and /category/*
//   sitemap.xml          page urls only (no video tags)
//   sitemap-videos.xml   video urls with Google video sitemap tags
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

// --- sitemap.xml ---
const esc = (s) => String(s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const pageUrls = [];

pageUrls.push(`  <url>
    <loc>${SITE}/</loc>
    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`);

pageUrls.push(`  <url>
    <loc>${SITE}/app</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>`);

for (const name of categories) {
  pageUrls.push(`  <url>
    <loc>${SITE}/category/${esc(name)}</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`);
}

for (const t of tags) {
  if (t.count < 2) continue; // single-video tags are not worth indexing
  pageUrls.push(`  <url>
    <loc>${SITE}/tag/${esc(t.name)}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
}

// Video pages live ONLY in sitemap-videos.xml, so video-tag problems can
// never obscure the status of the plain page URLs in Search Console.
const videoUrls = [];
for (const v of videos) {
  const loc = SITE + videoPath(v);
  videoUrls.push(`  <url>
    <loc>${esc(loc)}</loc>
    ${v.at ? `<lastmod>${v.at}</lastmod>` : ""}
    <changefreq>yearly</changefreq>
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

const pagesSitemap = wrap(pageUrls, false);
const videosSitemap = wrap(videoUrls, true);
writeFileSync("sitemap.xml", pagesSitemap);
writeFileSync("sitemap-videos.xml", videosSitemap);

console.log(`seo-index.json: ${videos.length} videos, ${categories.length} categories, ${tags.length} tags, ${(idxBytes / 1024).toFixed(0)} KB`);
console.log(`sitemap.xml: ${pageUrls.length} page urls (no video tags), ${(Buffer.byteLength(pagesSitemap) / 1024).toFixed(0)} KB`);
console.log(`sitemap-videos.xml: ${videoUrls.length} video urls, ${(Buffer.byteLength(videosSitemap) / 1048576).toFixed(2)} MB`);
