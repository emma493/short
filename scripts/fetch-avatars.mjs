// scripts/fetch-avatars.mjs — populates creators[].avatarUrl from xxxfollow
// profile pages (the blank-circle fix).
//
// For every creator in videos.json:
//   1. fetch https://www.xxxfollow.com/{username}
//   2. owner avatar = the /media/fans/avatar/{a}/{b}/ image whose id pair
//      matches the page cover (/cover/{a}/{b}/ from og:image)
//   3. fallback = first /media/fans/avatar/ img on the page
//   4. no match -> creator keeps its previous value (placeholder stays)
//
// Sidecar py/avatars.json is merge-safe: re-runs never lose earlier finds.
// Then applies the sidecar into videos.json creators[].avatarUrl (idempotent).
// Run: node scripts/fetch-avatars.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const VIDEOS_FILE = "videos.json";
const SIDE = "py/avatars.json";
const CONCURRENCY = 5;
const TIMEOUT = 30000;
const ATTEMPTS = 3;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const fail = (msg) => { console.error("fetch-avatars: " + msg); process.exit(1); };

let data;
try { data = JSON.parse(readFileSync(VIDEOS_FILE, "utf8")); } catch (e) { fail(e.message); }
if (!Array.isArray(data.creators)) fail('needs a "creators" list');

// previous finds (merge-safe)
let side = {};
if (existsSync(SIDE)) {
  try { side = JSON.parse(readFileSync(SIDE, "utf8")); } catch (e) { fail("cannot read " + SIDE + ": " + e.message); }
}
if (typeof side !== "object" || side === null || Array.isArray(side)) fail(SIDE + " must be an object");

const isGood = (u) =>
  typeof u === "string" &&
  u.startsWith("https://") &&
  u.includes("xxxfollow.com/") &&
  u.includes("/avatar/") &&
  !u.includes(" ");

// extract the owner avatar from a profile page's html
function extractAvatar(html) {
  const imgs = [];
  const re = /<img[^>]+src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) imgs.push(m[1]);

  // id pair from the page cover (og:image -> /cover/{a}/{b}/)
  const og = html.match(/property="og:image"\s+content="([^"]+)"/) ||
             html.match(/content="([^"]+)"\s+property="og:image"/);
  let pair = null;
  if (og) {
    const c = og[1].match(/\/cover\/(\d+)\/(\d+)\//);
    if (c) pair = c[1] + "/" + c[2];
  }

  // 1) avatar whose id pair matches the cover -> that is the page owner
  if (pair) {
    const hit = imgs.find((u) => u.includes("/avatar/" + pair + "/"));
    if (hit) return hit;
  }
  // 2) fallback: first avatar img on the page
  const first = imgs.find((u) => u.includes("/media/fans/avatar/"));
  return first || null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchProfile(username) {
  const url = "https://www.xxxfollow.com/" + encodeURIComponent(username);
  let lastErr = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT) });
      if (r.status === 404) return { html: null, status: 404 }; // profile gone: not an error
      if (!r.ok) throw new Error("HTTP " + r.status);
      return { html: await r.text(), status: r.status };
    } catch (e) {
      lastErr = e;
      if (attempt < ATTEMPTS) await sleep(attempt * 1200);
    }
  }
  throw lastErr || new Error("fetch failed");
}

// --- fetch pass ---
// skip creators already in the sidecar (merge-safe re-runs only fetch what's
// missing); pass --refresh to re-check everyone
const refresh = process.argv.includes("--refresh");
const targets = data.creators
  .map((c) => c.username)
  .filter((u) => typeof u === "string" && u && (refresh || !side[u]));
console.log("creators: " + data.creators.length + " | sidecar entries: " + Object.keys(side).length + " | to fetch now: " + targets.length + (refresh ? " (--refresh)" : ""));

const queue = [...targets];
let done = 0, found = 0, keptOld = 0, gone = 0, failed = 0;
const failures = [];

const workers = Array.from({ length: CONCURRENCY }, async () => {
  while (queue.length) {
    const username = queue.shift();
    try {
      await sleep(250); // gentle pacing: bursts of "fetch failed" = rate limiting
      const res = await fetchProfile(username);
      if (res.status === 404) {
        gone++;
      } else {
        const avatar = extractAvatar(res.html);
        if (avatar && isGood(avatar)) {
          side[username] = avatar;
          found++;
        } else if (side[username]) {
          keptOld++;
        }
      }
    } catch (e) {
      failed++;
      failures.push(username + " (" + (e && e.message ? e.message : e) + ")");
    }
    done++;
    if (done % 50 === 0 || done === targets.length) {
      console.log("  " + done + "/" + targets.length + " | new finds: " + found + " | kept old: " + keptOld + " | gone: " + gone + " | failed: " + failed);
    }
  }
});
await Promise.all(workers);

// --- write sidecar ---
if (!existsSync("py")) mkdirSync("py");
writeFileSync(SIDE, JSON.stringify(side, null, 1) + "\n");
console.log("\n" + SIDE + ": " + Object.keys(side).length + " entries");

// --- apply into videos.json ---
let applied = 0;
for (const c of data.creators) {
  const url = side[c.username];
  if (url && isGood(url) && c.avatarUrl !== url) {
    c.avatarUrl = url;
    applied++;
  }
}
writeFileSync(VIDEOS_FILE, JSON.stringify(data, null, 2) + "\n");
const withAvatar = data.creators.filter((c) => c.avatarUrl).length;
console.log(VIDEOS_FILE + ": updated " + applied + " creators | now " + withAvatar + "/" + data.creators.length + " have an avatar");

if (failures.length) {
  console.log("\nfailed after " + ATTEMPTS + " attempts (" + failures.length + ") — re-run to retry, sidecar keeps all finds:");
  failures.slice(0, 10).forEach((f) => console.log("  " + f));
  if (failures.length > 10) console.log("  ... and " + (failures.length - 10) + " more");
}
