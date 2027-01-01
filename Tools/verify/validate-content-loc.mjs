import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
// read-only validation: content_loc fix for Google's sitemap error
import { readFileSync } from "node:fs";

const SITE = "https://shortxx.live";
const t = readFileSync(ROOT + "sitemap-videos.xml", "utf8");

const blocks = [...t.matchAll(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)].map((m) => ({ loc: m[1], body: m[2] }));
const problems = [];
let contentLocs = 0, playerLocs = 0, sameAsLoc = 0, notMp4 = 0;
const mp4Samples = [];

for (const { loc, body } of blocks) {
  const cl = body.match(/<video:content_loc>([^<]+)<\/video:content_loc>/);
  const pl = body.match(/<video:player_loc>([^<]+)<\/video:player_loc>/);
  if (pl) { playerLocs++; problems.push("player_loc still present: " + loc); }
  if (!cl) { problems.push("no content_loc: " + loc); continue; }
  contentLocs++;
  if (cl[1] === loc) sameAsLoc++;
  if (!cl[1].endsWith(".mp4")) notMp4++;
}

console.log("url blocks:", blocks.length);
console.log("content_loc present:", contentLocs);
console.log("player_loc present:", playerLocs, "(must be 0)");
console.log("content_loc == loc (must be 0):", sameAsLoc);
console.log("content_loc not .mp4 (must be 0):", notMp4);

// required fields still intact per block
let missingThumb = 0, missingTitle = 0, missingDesc = 0;
for (const { body } of blocks) {
  if (!body.includes("<video:thumbnail_loc>")) missingThumb++;
  if (!body.includes("<video:title>")) missingTitle++;
  if (!body.includes("<video:description>")) missingDesc++;
}
console.log("missing thumbnail/title/desc:", missingThumb, missingTitle, missingDesc);

// page sitemaps untouched (sitemap.xml is the index; children carry no video blocks)
const idxText = readFileSync(ROOT + "sitemap.xml", "utf8");
const isIndex = idxText.includes("<sitemapindex") && idxText.trim().endsWith("</sitemapindex>");
const CHILDREN = ["sitemap-pages.xml", "sitemap-categories.xml", "sitemap-tags.xml", "sitemap-users.xml", "sitemap-searches.xml", "sitemap-locales.xml"];
let childVideoBlocks = 0, childUrls = 0;
for (const f of CHILDREN) {
  const c = readFileSync(ROOT + f, "utf8");
  childVideoBlocks += (c.match(/<video:video>/g) || []).length;
  childUrls += [...c.matchAll(/<loc>([^<]+)<\/loc>/g)].length;
}
console.log("sitemap.xml is index:", isIndex, "| child page urls:", childUrls, "| video blocks in children:", childVideoBlocks);

// spot-check 6 content_loc urls actually serve video/mp4 (googlebot UA)
console.log("\nspot-check content_loc files:");
let ok = 0;
const picks = [];
for (let i = 0; i < blocks.length && picks.length < 6; i += 600) {
  const cl = blocks[i].body.match(/<video:content_loc>([^<]+)<\/video:content_loc>/);
  if (cl) picks.push(cl[1]);
}
for (const u of picks) {
  try {
    const r = await fetch(u, { method: "HEAD", headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, signal: AbortSignal.timeout(15000) });
    const good = r.status === 200 && (r.headers.get("content-type") || "").includes("video/mp4");
    if (good) ok++;
    console.log(" ", r.status, r.headers.get("content-type"), good ? "OK" : "FAIL", u.slice(-50));
  } catch (e) {
    console.log("  ERR", e.name, u.slice(-50));
  }
}

const pass = problems.length === 0 && playerLocs === 0 && sameAsLoc === 0 && notMp4 === 0 &&
  missingThumb === 0 && missingTitle === 0 && missingDesc === 0 &&
  isIndex && childVideoBlocks === 0 && ok === picks.length;
console.log("\n---");
if (problems.length) console.log("problems:", problems.slice(0, 5));
console.log("content_loc reachable:", ok + "/" + picks.length);
console.log("RESULT:", pass ? "ALL PASS" : "FAILED");
