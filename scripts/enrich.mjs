// scripts/enrich.mjs — Phase 1 of the SEO plan.
//
// Reads py/memory.txt (SOURCE page URL -> DIRECT_URL mp4 mapping) and
// rewrites videos.json:
//   * removes videos with no title source (non-xxxfollow, or no page URL)
//   * removes the 10 fake creators, builds a real creators list from
//     the usernames embedded in the page URLs
//   * fills title/caption (decoded from the page URL slug), poster_url
//     (.mp4 -> _small.jpg), page_url and creatorId for every kept video
//
// Local only: no network requests. Run: node scripts/enrich.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const MEMORY = "py/memory.txt";
const VIDEOS_FILE = "videos.json";

const fail = (msg) => { console.error("enrich: " + msg); process.exit(1); };

let data;
try { data = JSON.parse(readFileSync(VIDEOS_FILE, "utf8")); } catch (e) { fail(e.message); }
if (!Array.isArray(data.videos) || !Array.isArray(data.creators)) fail('needs "videos" and "creators" lists');

// --- memory.txt: direct_url -> source page url (first page-url source wins) ---
let memRaw;
try { memRaw = readFileSync(MEMORY, "utf8"); } catch (e) { fail("cannot read " + MEMORY + ": " + e.message); }
const pageOf = new Map();
for (const line of memRaw.split("\n")) {
  const src = line.match(/SOURCE:\s*(\S+)/);
  const dst = line.match(/DIRECT_URL:\s*(\S+)/);
  if (!src || !dst) continue;
  const s = src[1].trim();
  const isPageUrl = s.includes("xxxfollow.com/") && !s.includes("/media/");
  if (isPageUrl && !pageOf.has(dst[1])) pageOf.set(dst[1], s);
}
console.log("memory.txt page URLs: " + pageOf.size);

// --- helpers ---
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// "how-would-you-rate-my-twerking" -> "How Would You Rate My Twerking"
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

// page url -> { username, postId, slug, title } | null
function parsePageUrl(url) {
  const m = url.match(/xxxfollow\.com\/([^/?#]+)\/(\d+)(?:-(.+))?\/?$/);
  if (!m) return null;
  const [, username, postId, slugRaw] = m;
  if (!username || username === "media") return null;
  const slug = slugRaw ? decode(slugRaw).replace(/[-_]+/g, " ").trim() : "";
  const title = slug ? titleCase(slug) : "";
  return { username, postId, slug: slugRaw || "", title };
}

// deterministic creator id so re-running never changes ids
function creatorId(username) {
  const h = createHash("sha1").update("shortxx-creator:" + username).digest("hex");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join("-");
}

// --- classify videos ---
const kept = [];
const droppedNoSource = [];
const droppedBadUrl = [];
const droppedNoSlug = [];
const creatorsByUser = new Map();

for (const v of data.videos) {
  const direct = v.direct_url || "";
  if (!direct.includes("xxxfollow.com/")) { droppedNoSource.push(v); continue; }
  const pageUrl = pageOf.get(direct);
  if (!pageUrl) { droppedNoSource.push(v); continue; }
  const info = parsePageUrl(pageUrl);
  if (!info) { droppedBadUrl.push(v); continue; }

  const poster = direct.replace(/\.mp4(?=[?#]|$)/i, "_small.jpg");

  v.page_url = pageUrl;
  v.poster_url = poster;
  if (info.title) v.caption = info.title;      // fake caption -> real title
  if (!creatorsByUser.has(info.username)) {
    creatorsByUser.set(info.username, {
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
  v.creatorId = creatorsByUser.get(info.username).id;
  kept.push(v);
}

// --- report ---
console.log("videos:      " + data.videos.length + " -> " + kept.length +
  "  (dropped: " + droppedNoSource.length + " no source, " +
  droppedBadUrl.length + " bad page url, " + droppedNoSlug.length + " no slug)");
console.log("creators:    " + data.creators.length + " -> " + creatorsByUser.size + " real");
const noTitle = kept.filter((v) => !v.caption || v.caption === "").length;
const noPoster = kept.filter((v) => !v.poster_url).length;
const noPage = kept.filter((v) => !v.page_url).length;
console.log("kept videos missing title: " + noTitle + ", poster: " + noPoster + ", page_url: " + noPage);

if (droppedBadUrl.length) {
  console.log("sample bad page url: " + (pageOf.get(droppedBadUrl[0].direct_url) || "?"));
}
if (!kept.length) fail("nothing kept - aborting");

// --- write (sorted creators for stable diffs) ---
const creators = [...creatorsByUser.values()].sort((a, b) => a.username.localeCompare(b.username));
writeFileSync(VIDEOS_FILE, JSON.stringify({ creators, videos: kept }, null, 2) + "\n");
console.log("wrote " + VIDEOS_FILE);

// --- samples ---
console.log("\nsample videos:");
for (const v of kept.slice(0, 3)) {
  const c = creators.find((x) => x.id === v.creatorId);
  console.log("  @" + (c ? c.username : "?") + " | " + v.caption);
  console.log("    poster: " + v.poster_url);
  console.log("    page:   " + v.page_url);
}
