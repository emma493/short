// scripts/audit-videos.mjs — dead-link audit. HEAD-requests every video
// URL (current feed + dropped candidates) and records the result in
// py/link-audit.json. Definitive answers are cached, so re-runs only
// retry timeouts/network errors.
//
// Run: node scripts/audit-videos.mjs
import { readFileSync, writeFileSync } from "node:fs";

const OUT = "py/link-audit.json";
const CONCURRENCY = 12;
const TIMEOUT = 8000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const current = JSON.parse(readFileSync("videos.json", "utf8"));
const dropped = JSON.parse(readFileSync("py/dropped-videos.json", "utf8"));

const urls = new Set();
for (const v of [...current.videos, ...dropped]) {
  if (v.direct_url) urls.add(v.direct_url);
}

let audit = {};
try { audit = JSON.parse(readFileSync(OUT, "utf8")); } catch {}

const DEFINITIVE = (s) => s === 200 || s === 206 || s === 404 || s === 410 || s === 403;
const todo = [...urls].filter((u) => !(audit[u] && DEFINITIVE(audit[u].status)));
console.log("total urls: " + urls.size + ", cached: " + (urls.size - todo.length) + ", to check: " + todo.length);

const check = async (url) => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { method: "HEAD", headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT), redirect: "follow" });
      return { status: r.status, ok: r.status === 200 || r.status === 206 };
    } catch (e) {
      if (attempt === 1) return { status: 0, ok: false, error: e.name || "error" };
      await new Promise((res) => setTimeout(res, 500));
    }
  }
};

let done = 0;
const queue = [...todo];
const workers = Array.from({ length: CONCURRENCY }, async () => {
  while (queue.length) {
    const url = queue.shift();
    audit[url] = await check(url);
    done++;
    if (done % 250 === 0) {
      writeFileSync(OUT, JSON.stringify(audit) + "\n");
      console.log("  " + done + "/" + todo.length + " checked");
    }
  }
});
await Promise.all(workers);
writeFileSync(OUT, JSON.stringify(audit) + "\n");

let alive = 0, dead = 0, unknown = 0;
for (const u of urls) {
  const a = audit[u];
  if (!a) unknown++;
  else if (a.ok) alive++;
  else if (DEFINITIVE(a.status)) dead++;
  else unknown++;
}
console.log("\nalive: " + alive + "  dead: " + dead + "  unknown(timeout): " + unknown);
const deadList = [...urls].filter((u) => audit[u] && !audit[u].ok && DEFINITIVE(audit[u].status));
if (deadList.length) {
  console.log("sample dead:");
  deadList.slice(0, 5).forEach((u) => console.log("  " + (audit[u].status || "?") + " " + u));
}
