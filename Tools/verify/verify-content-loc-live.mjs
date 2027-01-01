// read-only live verification of the content_loc fix
const SITE = "https://shortxx.live";
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail);
}

const r = await fetch(SITE + "/sitemap-videos.xml", { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60000) });
const t = await r.text();
check("status 200", r.status === 200, r.status + " " + r.headers.get("content-type"));

const blocks = [...t.matchAll(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)].map((m) => ({ loc: m[1], body: m[2] }));
const allLocs = [...t.matchAll(/<loc>([^<]+)<\/loc>/g)].length;
check("one url block per loc", blocks.length === allLocs, blocks.length + " blocks / " + allLocs + " locs");

let contentLocs = 0, playerLocs = 0, sameAsLoc = 0, notMp4 = 0, missingFields = 0;
for (const { loc, body } of blocks) {
  const cl = body.match(/<video:content_loc>([^<]+)<\/video:content_loc>/);
  if (body.includes("<video:player_loc>")) playerLocs++;
  if (!cl) continue;
  contentLocs++;
  if (cl[1] === loc) sameAsLoc++;
  if (!cl[1].endsWith(".mp4")) notMp4++;
  if (!body.includes("<video:thumbnail_loc>") || !body.includes("<video:title>") || !body.includes("<video:description>")) missingFields++;
}
check("content_loc on all entries", contentLocs === blocks.length, contentLocs + "/" + blocks.length);
check("player_loc gone", playerLocs === 0, playerLocs + "");
check("content_loc != loc", sameAsLoc === 0, sameAsLoc + "");
check("content_loc all .mp4", notMp4 === 0, notMp4 + "");
check("required fields intact", missingFields === 0, missingFields + "");

// sample content_loc files with googlebot UA
const picks = [];
for (let i = 0; i < blocks.length && picks.length < 5; i += 700) {
  const cl = blocks[i].body.match(/<video:content_loc>([^<]+)<\/video:content_loc>/);
  if (cl) picks.push(cl[1]);
}
let okFiles = 0;
for (const u of picks) {
  try {
    const v = await fetch(u, { method: "HEAD", headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, signal: AbortSignal.timeout(15000) });
    const good = v.status === 200 && (v.headers.get("content-type") || "").includes("video/mp4");
    if (good) okFiles++;
    console.log("     " + v.status + " " + v.headers.get("content-type") + " " + (good ? "OK" : "FAIL"));
  } catch (e) { console.log("     ERR " + e.name); }
}
check("sampled content_loc files serve mp4", okFiles === picks.length, okFiles + "/" + picks.length);

// pages sitemaps still clean (sitemap.xml is now the index)
const p = await fetch(SITE + "/sitemap.xml", { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
const pt = await p.text();
const isIndex = p.status === 200 && pt.includes("<sitemapindex") && pt.trim().endsWith("</sitemapindex>");
const pLocs = [...pt.matchAll(/<loc>([^<]+)<\/loc>/g)];
check("sitemap.xml is a sitemap index", isIndex, p.status + " / " + pLocs.length + " child entries / video blocks: " + (pt.match(/<video:video>/g) || []).length);

// robots.txt
const rb = await fetch(SITE + "/robots.txt", { signal: AbortSignal.timeout(30000) });
const rbt = await rb.text();
check("robots.txt advertises both", (rbt.match(/Sitemap:/g) || []).length === 2, (rbt.match(/Sitemap:/g) || []).length + " lines");

// video page still works
const page = blocks[0].loc;
const pr = await fetch(page, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
const ph = await pr.text();
check("video page serves VideoObject", pr.status === 200 && ph.includes("VideoObject"), pr.status + "");

// feed untouched
const home = await fetch(SITE + "/", { signal: AbortSignal.timeout(30000) });
check("home feed 200", home.status === 200, home.status + "");

const failed = results.filter((x) => !x.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join(", ") : "ALL PASS");
