// scripts/build-seo.mjs — generates the SEO data files from videos.json:
//   seo-index.json  compact index the Worker reads to render /video/* and /category/*
//   sitemap.xml     every video + category URL with Google video sitemap tags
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

const videos = [];
for (const v of data.videos) {
  if (v.is_active === false) continue;
  const info = parsePageUrl(v.page_url);
  if (!info) continue;
  const username = info.username || userById.get(v.creatorId) || "shortxx";
  const title = (v.caption || "").trim();
  if (!title || !v.poster_url) continue;
  videos.push({
    id: v.id,
    u: username,
    p: info.postId,
    s: info.slug,
    t: title,
    img: v.poster_url,
    src: v.direct_url,
    cat: v.category || "girls",
    at: (v.created_at || "").slice(0, 10),
    pv: typeof v.views === "number" ? v.views : 0,
  });
}
if (!videos.length) fail("no videos with title + poster + page url");

const videoPath = (v) => "/video/" + v.u + "/" + v.p + (v.s ? "-" + v.s : "");
const categories = [...new Set(videos.map((v) => v.cat))].sort();

// --- seo-index.json ---
const index = {
  generatedAt: new Date().toISOString(),
  site: SITE,
  categories: categories.map((name) => ({
    name,
    count: videos.filter((v) => v.cat === name).length,
  })),
  videos,
};
writeFileSync("seo-index.json", JSON.stringify(index) + "\n");
const idxBytes = Buffer.byteLength(JSON.stringify(index));

// --- sitemap.xml ---
const esc = (s) => String(s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const urls = [];

urls.push(`  <url>
    <loc>${SITE}/</loc>
    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`);

urls.push(`  <url>
    <loc>${SITE}/app</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>`);

for (const name of categories) {
  urls.push(`  <url>
    <loc>${SITE}/category/${esc(name)}</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`);
}

for (const v of videos) {
  const loc = SITE + videoPath(v);
  urls.push(`  <url>
    <loc>${esc(loc)}</loc>
    ${v.at ? `<lastmod>${v.at}</lastmod>` : ""}
    <changefreq>yearly</changefreq>
    <priority>0.6</priority>
    <video:video>
      <video:thumbnail_loc>${esc(v.img)}</video:thumbnail_loc>
      <video:title>${esc(v.t)}</video:title>
      <video:description>${esc(v.t + " - watch on Shortxx")}</video:description>
      <video:player_loc>${esc(loc)}</video:player_loc>
      ${v.at ? `<video:publication_date>${v.at}</video:publication_date>` : ""}
    </video:video>
  </url>`);
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${urls.join("\n")}
</urlset>
`;
writeFileSync("sitemap.xml", sitemap);

console.log(`seo-index.json: ${videos.length} videos, ${categories.length} categories, ${(idxBytes / 1024).toFixed(0)} KB`);
console.log(`sitemap.xml: ${urls.length} urls, ${(Buffer.byteLength(sitemap) / 1048576).toFixed(2)} MB`);
