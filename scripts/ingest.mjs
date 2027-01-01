// scripts/ingest.mjs — incremental batch ingest from py/memory.txt.
//
// Adds videos (and their creators) that exist in memory.txt as
// SOURCE/DIRECT_URL pairs but are not yet in videos.json. Existing rows
// are NEVER modified — avatars, bioLinks and banners stay intact, which
// is why this exists instead of enrich.mjs (phase-1 semantics: enrich
// only rewrites existing videos and rebuilds creators from scratch with
// empty extras; it must not run on a merged file).
//
// Field filling mirrors enrich.mjs for the new rows only:
//   page_url      first xxxfollow page source wins
//   poster_url    .mp4 -> _small.jpg
//   caption       decoded from the page URL slug (title case)
//   creatorId     deterministic sha1("shortxx-creator:" + username)
//   video id      deterministic sha1("shortxx-video:" + direct_url)
//
// Sources that cannot yield a title (non-xxxfollow hosts, /media/ URLs)
// are skipped, same as enrich would drop them.
//
// Run: node scripts/ingest.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const MEMORY = "py/memory.txt";
const VIDEOS_FILE = "videos.json";

const fail = (msg) => { console.error("ingest: " + msg); process.exit(1); };

let data;
try { data = JSON.parse(readFileSync(VIDEOS_FILE, "utf8")); } catch (e) { fail(e.message); }
if (!Array.isArray(data.videos) || !Array.isArray(data.creators)) fail('needs "videos" and "creators" lists');

// --- memory.txt: direct_url -> source page url (first page-url source wins) ---
let memRaw;
try { memRaw = readFileSync(MEMORY, "utf8"); } catch (e) { fail("cannot read " + MEMORY + ": " + e.message); }
const pageOf = new Map();
let failedLines = 0;
for (const line of memRaw.split("\n")) {
  const src = line.match(/SOURCE:\s*(\S+)/);
  const dst = line.match(/DIRECT_URL:\s*(\S+)/);
  if (!src || !dst) { if (/FAILED:/.test(line)) failedLines++; continue; }
  const s = src[1].trim();
  const isPageUrl = s.includes("xxxfollow.com/") && !s.includes("/media/");
  if (isPageUrl && !pageOf.has(dst[1])) pageOf.set(dst[1], s);
}
console.log("memory.txt page URLs: " + pageOf.size + " (+" + failedLines + " FAILED lines ignored)");

// --- helpers (same semantics as enrich.mjs) ---
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const SMALL = new Set(["a","an","the","and","or","but","of","to","in","on","at","for","with","your","my","our","it","is","as","by","from","up","so","if","me","you","be","do","no","off","out","over","into","than","then","too","very","just","that","this","they","their","what","when","who","how","i"]);
const titleCase = (slug) => slug
  .split(/[^a-z0-9']+/i)
  .filter(Boolean)
  .map((w, i) => {
    const lw = w.toLowerCase();
    if (i > 0 && SMALL.has(lw)) return lw;
    return lw.charAt(0).toUpperCase() + lw.slice(1);
  })
  .join(" ");

function parsePageUrl(url) {
  const m = url.match(/xxxfollow\.com\/([^/?#]+)\/(\d+)(?:-(.+))?\/?$/);
  if (!m) return null;
  const [, username, postId, slugRaw] = m;
  if (!username || username === "media") return null;
  const slug = slugRaw ? decode(slugRaw).replace(/[-_]+/g, " ").trim() : "";
  return { username, postId, slug, title: slug ? titleCase(slug) : "" };
}

const creatorId = (username) => {
  const h = createHash("sha1").update("shortxx-creator:" + username).digest("hex");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join("-");
};
const videoId = (direct) => {
  const h = createHash("sha1").update("shortxx-video:" + direct).digest("hex");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join("-");
};

// --- classify ---
const haveUrl = new Set(data.videos.map((v) => v.direct_url));
const haveId = new Set(data.videos.map((v) => v.id));
const userByName = new Map(data.creators.map((c) => [c.username, c]));
const existingIds = new Set(data.creators.map((c) => c.id));

const addVideos = [];
const addCreators = [];
let skipExisting = 0, skipNoSource = 0, skipBadUrl = 0, dupId = 0;

for (const [direct, pageUrl] of pageOf) {
  if (haveUrl.has(direct)) { skipExisting++; continue; }
  if (!direct.includes("xxxfollow.com/")) { skipNoSource++; continue; }
  const info = parsePageUrl(pageUrl);
  if (!info) { skipBadUrl++; continue; }

  let cid;
  if (!userByName.has(info.username)) {
    cid = creatorId(info.username);
    if (existingIds.has(cid)) fail("creator id collision for @" + info.username);
    const creator = {
      id: cid,
      username: info.username,
      avatarUrl: "",
      bio: null,
      followers: null,
      following: null,
      likesTotal: null,
      category: "girls",
      is_active: true,
      created_at: "2026-12-21T22:19:21.015Z",
    };
    userByName.set(info.username, creator);
    addCreators.push(creator);
    existingIds.add(cid);
  } else {
    cid = userByName.get(info.username).id;
  }

  const id = videoId(direct);
  if (haveId.has(id)) { dupId++; continue; }
  haveId.add(id);

  addVideos.push({
    id,
    direct_url: direct,
    page_url: pageUrl,
    source_webpage: "",
    creatorId: cid,
    category: "girls",
    caption: info.title,
    hashtags: [],
    is_active: true,
    views: 0,
    likes: 0,
    status: null,
    status_error: null,
    hls_url: null,
    poster_url: direct.replace(/\.mp4(?=[?#]|$)/i, "_small.jpg"),
    created_at: new Date().toISOString(),
    last_viewed: null,
  });
}

if (!addVideos.length && !addCreators.length) {
  console.log("nothing to add - videos.json already covers memory.txt");
  process.exit(0);
}

// --- write: existing videos untouched, new appended; creators re-sorted ---
const creators = [...userByName.values()].sort((a, b) => a.username.localeCompare(b.username));
const videos = [...data.videos, ...addVideos];
writeFileSync(VIDEOS_FILE, JSON.stringify({ creators, videos }, null, 2) + "\n");

console.log("\ningest results:");
console.log("  videos:      " + data.videos.length + " -> " + videos.length + "  (added " + addVideos.length + ")");
console.log("  creators:    " + data.creators.length + " -> " + creators.length + "  (added " + addCreators.length + ")");
console.log("  skipped:     already in feed " + skipExisting + ", no page source " + skipNoSource + ", bad page url " + skipBadUrl + ", id dup " + dupId);
const withPoster = addVideos.filter((v) => v.poster_url).length;
const withCaption = addVideos.filter((v) => v.caption).length;
console.log("  new rows:    poster " + withPoster + "/" + addVideos.length + ", caption " + withCaption + "/" + addVideos.length);
console.log("\nsample new videos:");
for (const v of addVideos.slice(0, 3)) {
  const c = creators.find((x) => x.id === v.creatorId);
  console.log("  @" + (c ? c.username : "?") + " | " + v.caption);
  console.log("    " + v.direct_url);
}
