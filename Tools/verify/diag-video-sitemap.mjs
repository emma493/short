import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
// read-only diagnostic: can a normal UA and a Googlebot UA fetch the video
// page, and can they fetch the MP4 that page points at?
import { readFileSync } from "node:fs";

const t = readFileSync(ROOT + "sitemap-videos.xml", "utf8");

const playerLocs = [...t.matchAll(/<video:player_loc>([^<]+)<\/video:player_loc>/g)].map((m) => m[1]);
const locs = [...t.matchAll(/<loc>(https:\/\/shortxx\.live\/video\/[^<]+)<\/loc>/g)].map((m) => m[1]);
console.log("player_loc:", playerLocs.length, "| video loc:", locs.length);
console.log("player_loc identical to loc:", playerLocs.length === locs.length && playerLocs.every((s, i) => s === locs[i]));

const UAS = {
  plain: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
  googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
};

const page = locs[0];
console.log("\npage:", page);

for (const [k, ua] of Object.entries(UAS)) {
  const r = await fetch(page, { headers: { "User-Agent": ua }, signal: AbortSignal.timeout(15000) });
  const h = await r.text();
  const hasVideoTag = h.includes("<video");
  const hasMp4 = h.includes(".mp4");
  console.log(k, "page status", r.status, "| <video> tag:", hasVideoTag, "| .mp4 present:", hasMp4);

  const m = h.match(/src="(https:[^"]+\.mp4)"/);
  if (m) {
    try {
      const v = await fetch(m[1], { method: "HEAD", headers: { "User-Agent": ua }, signal: AbortSignal.timeout(15000) });
      console.log(k, "mp4 status", v.status, "| type", v.headers.get("content-type"), "| bytes", v.headers.get("content-length"));
    } catch (e) {
      console.log(k, "mp4 ERROR", e.name, m[1]);
    }
  } else {
    console.log(k, "NO MP4 SRC FOUND IN PAGE HTML");
  }
}

// sample 5 more pages for status only
console.log("\nsample of 5 video pages:");
for (let i = 1; i <= 5; i++) {
  const u = locs[i * 500];
  if (!u) continue;
  const r = await fetch(u, { headers: { "User-Agent": UAS.googlebot }, signal: AbortSignal.timeout(15000) });
  console.log(" ", r.status, u);
}
