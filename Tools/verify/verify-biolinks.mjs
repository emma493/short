// read-only verification of the bio-links population (local + sample HEADs)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
const AD_HOSTS = ["apiguinee.org", "adsterra.com"];
const SELF_HOSTS = ["xxxfollow.com", "www.xxxfollow.com"];

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };

const side = JSON.parse(readFileSync(ROOT + "py/biolinks.json", "utf8"));
const data = JSON.parse(readFileSync(ROOT + "videos.json", "utf8"));
const feed = JSON.parse(readFileSync(ROOT + "feed.json", "utf8"));

const badUrl = (u) => {
  if (typeof u !== "string" || !/^https:\/\//i.test(u)) return "not https";
  let x; try { x = new URL(u); } catch { return "unparsable"; }
  const h = x.hostname.toLowerCase();
  if (!h.includes(".")) return "no dot host";
  if (AD_HOSTS.some((a) => h === a || h.endsWith("." + a))) return "ad host";
  if (SELF_HOSTS.some((a) => h === a || h.endsWith("." + a))) return "source-platform host";
  return null;
};
const keyOf = (u) => { try { const x = new URL(u); return x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/$/, ""); } catch { return u; } };

// --- 1. sidecar ---
const sideKeys = Object.keys(side);
const sideArrOk = sideKeys.every((k) => Array.isArray(side[k]));
check("sidecar: object of arrays", sideArrOk, sideKeys.length + " entries");
const sideLinks = sideKeys.flatMap((k) => side[k]);
const sideBad = sideLinks.filter(badUrl);
check("sidecar: every link valid (https, no ad/self hosts)", sideBad.length === 0, sideLinks.length + " links, bad: " + (sideBad[0] || "none"));
const sideDupes = sideKeys.filter((k) => new Set(side[k].map(keyOf)).size !== side[k].length);
check("sidecar: no duplicate links per creator", sideDupes.length === 0, sideDupes.slice(0, 3).join(", ") || "clean");

// --- 2. videos.json ---
check("videos.json: counts unchanged", data.videos.length === 11630 && data.creators.length === 1684,
  data.videos.length + " videos, " + data.creators.length + " creators");
const withBio = data.creators.filter((c) => Array.isArray(c.bioLinks) && c.bioLinks.length);
check("videos.json: bioLinks coverage", withBio.length === sideKeys.filter((k) => side[k].length).length,
  withBio.length + "/" + data.creators.length + " creators");
const vBad = withBio.flatMap((c) => c.bioLinks).filter(badUrl);
check("videos.json: all bioLinks valid", vBad.length === 0, "bad: " + (vBad[0] || "none"));
const bioText = data.creators.filter((c) => c.bio !== null && c.bio !== undefined).length;
check("videos.json: NO bio text stored (bio stays null)", bioText === 0, bioText + " non-null bio fields");
const noField = data.creators.filter((c) => c.bioLinks !== undefined && !Array.isArray(c.videoIds)).length;
const fields = new Set(data.creators.flatMap((c) => Object.keys(c)));
check("videos.json: creator schema has bioLinks, no surprise fields",
  fields.has("bioLinks") && [...fields].every((f) => ["id","username","avatarUrl","bannerUrl","bio","followers","following","likesTotal","category","is_active","created_at","bioLinks"].includes(f)),
  [...fields].join(","));
const sampleV = data.videos[0];
check("videos.json: video records intact", sampleV.id && sampleV.direct_url && sampleV.caption !== undefined,
  "first video " + String(sampleV.id).slice(0, 8) + "…");

// --- 3. feed.json pass-through ---
const feedBio = feed.creators.filter((c) => Array.isArray(c.bioLinks) && c.bioLinks.length);
check("feed.json: bioLinks passed through", feedBio.length === withBio.length, feedBio.length + " creators");
const mism = withBio.filter((c) => {
  const f = feed.creators.find((x) => x.id === c.id);
  return !f || JSON.stringify(f.bioLinks) !== JSON.stringify(c.bioLinks);
});
check("feed.json: videos.json == feed.json for every bioLinks", mism.length === 0, mism.length + " mismatches");
check("feed.json: avatarUrl still intact", feed.creators.filter((c) => c.avatarUrl).length === 1684, "1684 expected");

// --- 4. stats ---
const hosts = {};
for (const u of sideLinks) { const h = new URL(u).hostname.replace(/^www\./, ""); hosts[h] = (hosts[h] || 0) + 1; }
const top = Object.entries(hosts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([h, n]) => h + ":" + n);
const counts = withBio.map((c) => c.bioLinks.length).sort((a, b) => b - a);
console.log("\nlinks total: " + sideLinks.length + " | max per creator: " + counts[0] + " | creators with 2+: " + counts.filter((n) => n >= 2).length);
console.log("top hosts: " + top.join(", "));
console.log("creators with 0 links: " + (data.creators.length - withBio.length));

// --- 5. live HEAD sample ---
// Cam platforms (camsoda, stripchat, …) answer with 401/403/405/406/429 to
// datacenter fetchers while the link itself is perfectly alive — only a
// network error or 404/410 means the link is actually dead.
const PROTECTED = new Set([401, 403, 405, 406, 429]);
const sample = withBio.slice(0, 8).map((c) => c.bioLinks[0]);
const heads = await Promise.all(sample.map(async (u) => {
  try {
    const r = await fetch(u, { method: "HEAD", redirect: "follow", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15000) });
    return { u, status: r.status };
  } catch (e) { return { u, status: "ERR " + (e && e.message ? e.message : e) }; }
}));
const alive = heads.filter((h) => (typeof h.status === "number" && (h.status < 400 || PROTECTED.has(h.status))));
const dead = heads.filter((h) => !alive.includes(h));
check("sample HEAD: host alive (dead = ERR/404/410)", dead.length === 0,
  alive.length + "/" + heads.length + " alive | " + heads.map((h) => h.status).join(","));

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
