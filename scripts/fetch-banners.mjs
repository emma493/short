// scripts/fetch-banners.mjs — populates creators[].bannerUrl from xxxfollow
// profile pages (the top banner / cover image shown on the profile page).
//
// For every creator in videos.json:
//   1. fetch https://www.xxxfollow.com/{username}
//   2. banner = og:image when it points at /cover/ (the page's own cover)
//   3. fallback = first /media/fans/cover/ img on the page
//   4. no match -> creator keeps no bannerUrl (profile shows the gradient)
//
// Sidecar py/banners.json is merge-safe: re-runs never lose earlier finds.
// Then applies the sidecar into videos.json creators[].bannerUrl (idempotent).
// Run: node scripts/fetch-banners.mjs   (--refresh re-checks everyone)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const VIDEOS_FILE = "videos.json";
const SIDE = "py/banners.json";
const CONCURRENCY = 5;
const TIMEOUT = 30000;
const ATTEMPTS = 3;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const fail = (msg) => { console.error("fetch-banners: " + msg); process.exit(1); };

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
  u.includes("/cover/") &&
  !u.includes(" ");

// extract the profile cover (top banner) from a profile page's html
function extractBanner(html) {
  // 1) og:image when it is the cover — xxxfollow's canonical profile image
  const og = html.match(/property="og:image"\s+content="([^"]+)"/) ||
             html.match(/content="([^"]+)"\s+property="og:image"/);
  if (og && og[1].includes("/cover/")) return og[1];

  // 2) fallback: first cover img on the page
  const re = /<img[^>]+src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[1].includes("/media/fans/cover/")) return m[1];
  }
  return null;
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
        const banner = extractBanner(res.html);
        if (banner && isGood(banner)) {
          side[username] = banner;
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
  if (url && isGood(url) && c.bannerUrl !== url) {
    c.bannerUrl = url;
    applied++;
  }
}
writeFileSync(VIDEOS_FILE, JSON.stringify(data, null, 2) + "\n");
const withBanner = data.creators.filter((c) => c.bannerUrl).length;
console.log(VIDEOS_FILE + ": updated " + applied + " creators | now " + withBanner + "/" + data.creators.length + " have a banner");

if (failures.length) {
  console.log("\nfailed after " + ATTEMPTS + " attempts (" + failures.length + ") — re-run to retry, sidecar keeps all finds:");
  failures.slice(0, 10).forEach((f) => console.log("  " + f));
  if (failures.length > 10) console.log("  ... and " + (failures.length - 10) + " more");
}
