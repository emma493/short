import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
// read-only verification of the avatar population (local, no deploy)
import { readFileSync } from "node:fs";

const root = ROOT + "";
const videos = JSON.parse(readFileSync(root + "videos.json", "utf8"));
const feed = JSON.parse(readFileSync(root + "feed.json", "utf8"));
const side = JSON.parse(readFileSync(root + "py/avatars.json", "utf8"));
const creatorJs = readFileSync(root + "js/features/creator.js", "utf8");

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };

// 1. counts (baseline moves when a batch ingest lands: 1684 creators / 11630 videos)
check("videos.json: 1684 creators", videos.creators.length === 1684, videos.creators.length + "");
check("feed.json: 1684 creators", feed.creators.length === 1684, feed.creators.length + "");
check("feed.json: 11630 videos", feed.videos.length === 11630, feed.videos.length + "");

// 2. every creator has a well-formed avatar
const bad = feed.creators.filter((c) =>
  typeof c.avatarUrl !== "string" ||
  !c.avatarUrl.startsWith("https://") ||
  !c.avatarUrl.includes("xxxfollow.com/") ||
  !c.avatarUrl.includes("/avatar/") ||
  c.avatarUrl.includes(" ")
);
check("all feed creators have valid avatarUrl", bad.length === 0, bad.length + " bad" + (bad.length ? " e.g. " + bad[0].username : ""));

// 3. sidecar parity
const sideMismatch = feed.creators.filter((c) => side[c.username] !== c.avatarUrl);
check("sidecar matches feed for every creator", sideMismatch.length === 0, sideMismatch.length + " mismatch");

// 4. videos.json <-> feed.json parity on avatars
const vidByName = new Map(videos.creators.map((c) => [c.username, c.avatarUrl]));
const parity = feed.creators.filter((c) => vidByName.get(c.username) !== c.avatarUrl);
check("videos.json and feed.json avatars agree", parity.length === 0, parity.length + " differ");

// 5. only avatarUrl changed in videos.json (identity fields intact)
const idsOk = videos.creators.every((c) => typeof c.id === "string" && c.id.length > 36 - 5);
check("creator ids intact", idsOk, "all ids present");
check("videos count unchanged", videos.videos.length === 11630, videos.videos.length + "");

// 6. unique avatars (not one image reused everywhere)
const uniq = new Set(feed.creators.map((c) => c.avatarUrl));
check("avatars are per-creator (not one shared image)", uniq.size > 700, uniq.size + " unique of " + feed.creators.length);

// 7. frontend chain untouched and still wired
check("creator.js paint block present", creatorJs.includes('current.avatarUrl === "string"'), "reads store.current.avatarUrl");
check("creator.js load/error listeners present", creatorJs.includes('addEventListener("load"') && creatorJs.includes('addEventListener("error"'), "placeholder fallback intact");

// 8. HEAD-sample 10 avatars
const picks = [];
for (let i = 0; i < feed.creators.length && picks.length < 10; i += 82) picks.push(feed.creators[i]);
let okCount = 0;
console.log("\nsample HEAD checks:");
for (const c of picks) {
  try {
    const r = await fetch(c.avatarUrl, { method: "HEAD", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15000) });
    const ct = r.headers.get("content-type") || "";
    const good = r.status === 200 && ct.startsWith("image/");
    if (good) okCount++;
    console.log("  " + r.status + " " + ct.padEnd(12) + (good ? "OK  " : "FAIL") + " @" + c.username);
  } catch (e) {
    console.log("  ERR " + e.name + " @" + c.username);
  }
}
check("10/10 sampled avatars serve images", okCount === 10, okCount + "/10");

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
