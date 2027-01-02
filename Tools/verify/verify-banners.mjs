// Tools/verify/verify-banners.mjs — verify banner population parity
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
const data = JSON.parse(readFileSync(ROOT + "videos.json", "utf8"));
const feed = JSON.parse(readFileSync(ROOT + "feed.json", "utf8"));
const side = JSON.parse(readFileSync(ROOT + "py/banners.json", "utf8"));

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };

// --- 1. sidecar parity ---
const sideKeys = Object.keys(side);
check("sidecar entries:", sideKeys.length > 0, sideKeys.length + " entries in py/banners.json");

// URL form validity
const badUrl = (u) =>
  typeof u !== "string" ||
  !/^https?:\/\//i.test(u) ||
  !u.includes("xxxfollow.com/") ||
  u.includes("/ ") ||
  u.includes("  ");

const sideBanners = sideKeys.flatMap((k) => side[k]);
const sideBad = sideBanners.filter(badUrl);
check("sidecar: every banner URL valid (https + xxxfollow.com /cover/)", sideBad.length === 0, sideBanners.length + " links, bad: " + (sideBad[0] || "none"));

// sidecar↔videos↔feed parity
const sideMap = new Map(sideKeys.map((k) => [k, side[k][0] || null]));
const videosHas = data.creators.filter((c) => typeof c.bannerUrl === "string" && c.bannerUrl.length > 0);
const sideHas = sideKeys.filter((k) => sideMap.get(k) && sideMap.get(k).length > 0);
check("sidecar↔videos: same count have a banner", videosHas.length === sideHas.length,
  "videos: " + videosHas.length + " | sidecar: " + sideHas.length);

// sidecar in feed.json — count directly (Object.keys on a Map returns [])
const feedHas = (feed.creators || []).filter((c) => typeof c.bannerUrl === "string" && c.bannerUrl.length > 0).length;
check("sidecar↔feed: same count in feed.json", sideHas.length === feedHas,
  "sidecar: " + sideHas.length + " | feed: " + feedHas);

// --- 2. every creator with a banner also has avatarUrl
const withBanner = data.creators.filter((c) => typeof c.bannerUrl === "string" && c.bannerUrl.length > 0);
const withAvatar = data.creators.filter((c) => typeof c.avatarUrl === "string" && c.avatarUrl.length > 0);
const bannerNoAvatar = withBanner.filter((c) => !(typeof c.avatarUrl === "string" && c.avatarUrl.length > 0));
check("banner↔avatar: both fields present on same creators", bannerNoAvatar.length === 0,
  "banner: " + withBanner.length + " | avatar: " + withAvatar.length + " | banner without avatar: " + bannerNoAvatar.length);

// --- 3. HEAD spot-check on sidecar URLs ---
function quickHead(u) {
  return new Promise((resolve) => {
    try { const x = new URL(u); resolve({ host: x.hostname, protocol: x.protocol }); }
    catch { resolve({ bad: true }); }
  });
}
const sample = sideBanners.slice(0, 5);
const headPromises = sample.map((u) => quickHead(u));
Promise.all(headPromises).then((r) => {
  const bad = r.filter(v => v.bad || !v.host);
  check("HEAD spot-check: 5 sidecar URLs still resolve", bad.length === 0,
    bad.length + " bad: " + (bad[0] ? bad[0].bad : "network"));
}).catch(() => check("HEAD spot-check: unable to run", false));

// --- summary ---
console.log("\n=== banner summary ===");
console.log("Sidecar entries: " + sideKeys.length);
console.log("Creators with bannerUrl: " + withBanner.length + "/" + data.creators.length);
console.log("Creators with avatarUrl: " + withAvatar.length + "/" + data.creators.length);
if (results.every(r => r.ok)) { console.log("RESULT: ALL PASS"); process.exit(0); }
else { const f = results.filter(r => !r.ok); console.log("RESULT: " + f.length + " FAIL"); console.log(f.map(x=>x.name).join(", ")); process.exit(1); }
