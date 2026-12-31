// scripts/fetch-sitemaps.mjs — one-time read-only fetch of xxxfollow's
// post sitemaps. For every MP4 URL that belongs to us (current videos +
// dropped candidates) it extracts: page URL, title, tags, thumbnail.
//
// Only matching records are kept (py/sitemap-data.json), so the output
// stays small even though the raw sitemaps are hundreds of MB.
//
// Run: node scripts/fetch-sitemaps.mjs
import { readFileSync, writeFileSync } from "node:fs";

const INDEX = "https://www.xxxfollow.com/sitemaps/index.xml";
const OUT = "py/sitemap-data.json";
const CONCURRENCY = 5;
const TIMEOUT = 90000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// Our MP4 set: current videos + dropped candidates
const current = JSON.parse(readFileSync("videos.json", "utf8"));
const dropped = JSON.parse(readFileSync("py/dropped-videos.json", "utf8"));
const want = new Set();
for (const v of [...current.videos, ...dropped]) {
  if (v.direct_url && v.direct_url.includes("xxxfollow.com")) want.add(v.direct_url);
}
console.log("watching for " + want.size + " mp4 urls");

const fetchText = async (url) => {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error("HTTP " + res.status + " " + url);
  return res.text();
};

const cd = (block, tag) => {
  const m = block.match(new RegExp("<" + tag + "[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</" + tag + ">"));
  return m ? m[1].trim() : "";
};

// 1. list of post sitemaps
const indexXml = await fetchText(INDEX);
const sitemaps = [...indexXml.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((m) => m[1].trim())
  .filter((u) => /\/posts_\d+\.xml$/.test(u));
console.log("post sitemaps: " + sitemaps.length);

// 2. fetch + scan each one (bounded concurrency)
const found = {};
let done = 0;
let scanned = 0;

async function scan(url) {
  const xml = await fetchText(url);
  const blocks = xml.split("<url>").slice(1);
  scanned += blocks.length;
  for (const b of blocks) {
    const loc = cd(b, "video:content_loc");
    if (!loc || !want.has(loc)) continue;
    if (found[loc]) continue;
    const desc = cd(b, "video:description");
    found[loc] = {
      pageUrl: cd(b, "loc"),
      title: cd(b, "video:title"),
      thumb: cd(b, "video:thumbnail_loc"),
      date: cd(b, "video:publication_date"),
      tags: desc ? desc.split(",").map((t) => t.trim()).filter(Boolean) : [],
    };
  }
  done++;
  if (done % 10 === 0 || done === sitemaps.length) {
    console.log("  " + done + "/" + sitemaps.length + " sitemaps, " + scanned + " blocks, " + Object.keys(found).length + " matches");
  }
}

let failed = 0;
const queue = [...sitemaps];
const workers = Array.from({ length: CONCURRENCY }, async () => {
  while (queue.length) {
    const url = queue.shift();
    try {
      await scan(url);
    } catch (e) {
      failed++;
      console.log("  FAILED " + url + " (" + e.message + ")");
    }
  }
});
await Promise.all(workers);

// 3. save matches (merge with previous run so re-runs never lose data)
let prev = {};
try { prev = JSON.parse(readFileSync(OUT, "utf8")); } catch {}
const merged = { ...prev, ...found };
writeFileSync(OUT, JSON.stringify(merged, null, 1) + "\n");

const currentSet = current.videos.filter((v) => merged[v.direct_url]).length;
const droppedSet = dropped.filter((v) => merged[v.direct_url]).length;
console.log("\nmatched: " + Object.keys(merged).length + " total records");
console.log("  of current videos: " + currentSet + "/" + current.videos.filter((v) => (v.direct_url || "").includes("xxxfollow")).length);
console.log("  of dropped videos: " + droppedSet + "/" + dropped.filter((v) => (v.direct_url || "").includes("xxxfollow")).length);
console.log("sitemaps failed: " + failed);
if (failed) console.log("re-run to retry failed files (previous matches are kept)");
