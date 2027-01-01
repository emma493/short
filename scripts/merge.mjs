// scripts/merge.mjs — Phase C merge. Combines:
//   videos.json          current feed
//   py/sitemap-data.json real titles + tags + page urls (from xxxfollow sitemaps)
//   py/link-audit.json   liveness results (HEAD checks)
//   py/dropped-videos.json the 324 previously dropped videos
//
// Actions:
//   1. removes definitively dead videos (HTTP 404/410) from the feed
//   2. replaces fake hashtags with real tags from the sitemaps
//   3. upgrades captions to the original full sitemap title where available
//   4. recovers dropped xxxfollow videos that are (a) matched in sitemaps
//      with full data and (b) still alive
//   5. rebuilds the creators list from the usernames actually in use
//
// Run: node scripts/merge.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const fail = (msg) => { console.error("merge: " + msg); process.exit(1); };

const load = (p, optional = false) => {
  try { return JSON.parse(readFileSync(p, "utf8")); }
  catch (e) { if (optional) return null; fail("cannot read " + p + ": " + e.message); }
};

const current = load("videos.json");
const dropped = load("py/dropped-videos.json");
const sitemap = load("py/sitemap-data.json") || {};
const audit = load("py/link-audit.json") || {};

console.log("inputs: " + current.videos.length + " current, " + dropped.length + " dropped, " +
  Object.keys(sitemap).length + " sitemap records, " + Object.keys(audit).length + " audit results");

const isDead = (url) => {
  const a = audit[url];
  return !!a && !a.ok && (a.status === 404 || a.status === 410);
};
const isAlive = (url) => {
  const a = audit[url];
  return !!a && a.ok;
};
const notChecked = (url) => !audit[url] || (!audit[url].ok && audit[url].status !== 404 && audit[url].status !== 410);

// slug/username from a page url
function parsePageUrl(url) {
  const m = (url || "").match(/xxxfollow\.com\/([^/?#]+)\/(\d+)(?:-(.+))?\/?$/);
  if (!m) return null;
  return { username: m[1], postId: m[2], slug: m[3] || "" };
}
function creatorId(username) {
  const h = createHash("sha1").update("shortxx-creator:" + username).digest("hex");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join("-");
}
const toHashtags = (tags) => [...new Set(tags.map((t) => "#" + t.trim().replace(/\s+/g, "").replace(/^#/, "")).filter((t) => t.length > 1))];

// --- 1. current videos: drop dead, real hashtags, full titles ---
let deadRemoved = 0, tagsFixed = 0, titleUpgraded = 0, notCheckedCount = 0;
const kept = [];
for (const v of current.videos) {
  if (isDead(v.direct_url)) { deadRemoved++; continue; }
  if (notChecked(v.direct_url)) notCheckedCount++;
  const rec = sitemap[v.direct_url];
  if (rec) {
    if (rec.tags.length) {
      const tags = toHashtags(rec.tags);
      if (JSON.stringify(tags) !== JSON.stringify(v.hashtags)) { v.hashtags = tags; tagsFixed++; }
    } else if (v.hashtags && v.hashtags.length) {
      v.hashtags = []; // no real tags known -> remove fake ones
      tagsFixed++;
    }
    if (rec.title && rec.title !== v.caption) { v.caption = rec.title; titleUpgraded++; }
  } else if (v.hashtags && v.hashtags.length) {
    v.hashtags = []; // fake hashtags with no real data available
    tagsFixed++;
  }
  kept.push(v);
}

// --- 2. recover dropped videos ---
const userByName = new Map();
for (const c of current.creators) userByName.set(c.username, c);

// never re-add a video the feed already has (dropped list keeps recovered
// entries, so a later run would otherwise duplicate them)
const keptUrls = new Set(kept.map((v) => v.direct_url));

let recovered = 0, skipNoMatch = 0, skipDead = 0, skipIncomplete = 0, skipAlreadyIn = 0;
for (const v of dropped) {
  if (!(v.direct_url || "").includes("xxxfollow.com")) continue; // own videos stay out
  if (keptUrls.has(v.direct_url)) { skipAlreadyIn++; continue; }
  const rec = sitemap[v.direct_url];
  if (!rec) { skipNoMatch++; continue; }
  if (isDead(v.direct_url)) { skipDead++; continue; }
  if (notChecked(v.direct_url)) { skipDead++; continue; } // not proven alive -> stay out
  const info = parsePageUrl(rec.pageUrl);
  if (!info || !rec.title || !rec.thumb) { skipIncomplete++; continue; }

  v.page_url = rec.pageUrl;
  v.poster_url = rec.thumb;
  v.caption = rec.title;
  v.hashtags = toHashtags(rec.tags);
  if (!userByName.has(info.username)) {
    userByName.set(info.username, {
      id: creatorId(info.username),
      username: info.username,
      avatarUrl: "",
      bio: null,
      followers: null,
      following: null,
      likesTotal: null,
      category: "girls",
      is_active: true,
      created_at: "2026-12-21T22:19:21.015Z",
    });
  }
  v.creatorId = userByName.get(info.username).id;
  kept.push(v);
  keptUrls.add(v.direct_url);
  recovered++;
}

// --- 3. creators: only ones actually referenced, in username order ---
const usedIds = new Set(kept.map((v) => v.creatorId));
const creators = [...userByName.values()]
  .filter((c) => usedIds.has(c.id))
  .sort((a, b) => a.username.localeCompare(b.username));

// sanity: every video must resolve a creator
const orphan = kept.filter((v) => !usedIds.has(v.creatorId));
if (orphan.length) fail(orphan.length + " videos point at missing creators");

writeFileSync("videos.json", JSON.stringify({ creators, videos: kept }, null, 2) + "\n");

console.log("\nresults:");
console.log("  dead removed:     " + deadRemoved);
console.log("  hashtags fixed:   " + tagsFixed);
console.log("  titles upgraded: " + titleUpgraded);
console.log("  recovered:        " + recovered +
  "  (already in feed: " + skipAlreadyIn + ", no sitemap match: " + skipNoMatch + ", dead: " + skipDead + ", incomplete: " + skipIncomplete + ")");
console.log("  not liveness-checked (kept): " + notCheckedCount);
console.log("  videos: " + current.videos.length + " -> " + kept.length);
console.log("  creators: " + current.creators.length + " -> " + creators.length);
const withTags = kept.filter((v) => v.hashtags && v.hashtags.length).length;
console.log("  videos with real hashtags: " + withTags + "/" + kept.length);
