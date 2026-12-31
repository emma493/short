// read-only live verification of the split sitemaps
const SITE = "https://shortxx.live";

async function get(path) {
  const r = await fetch(SITE + path, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
  return { status: r.status, type: r.headers.get("content-type"), text: await r.text() };
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail);
}

// 1. pages sitemap
const p = await get("/sitemap.xml");
const pLocs = [...p.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check("sitemap.xml status", p.status === 200, p.status + " " + p.type);
check("sitemap.xml has 226 urls", pLocs.length === 226, pLocs.length + "");
check("sitemap.xml has 0 video blocks", !p.text.includes("<video:video>"), "video blocks: " + (p.text.match(/<video:video>/g) || []).length);
check("sitemap.xml closes properly", p.text.trim().endsWith("</urlset>"), p.text.trim().slice(-20));
check("sitemap.xml no video urls", !pLocs.some((l) => l.includes("/video/")), "video locs: " + pLocs.filter((l) => l.includes("/video/")).length);

// 2. videos sitemap
const v = await get("/sitemap-videos.xml");
const vLocs = [...v.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const vBlocks = (v.text.match(/<video:video>/g) || []).length;
check("sitemap-videos.xml status", v.status === 200, v.status + " " + v.type);
check("sitemap-videos.xml has 3557 urls", vLocs.length === 3557, vLocs.length + "");
check("sitemap-videos.xml has 3557 video blocks", vBlocks === 3557, vBlocks + "");
check("sitemap-videos.xml closes properly", v.text.trim().endsWith("</urlset>"), v.text.trim().slice(-20));
check("sitemap-videos.xml video ns", v.text.includes('xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"'), "namespace present");
check("sitemap-videos.xml all video urls", vLocs.every((l) => l.includes("/video/")), "non-video: " + vLocs.filter((l) => !l.includes("/video/")).length);

// 3. robots.txt
const r = await get("/robots.txt");
const sitemapLines = r.text.split("\n").filter((l) => l.startsWith("Sitemap:"));
check("robots.txt status", r.status === 200, r.status + "");
check("robots.txt has 2 sitemap lines", sitemapLines.length === 2, JSON.stringify(sitemapLines));
check("robots.txt lists both files", sitemapLines.some((l) => l.includes("/sitemap.xml")) && sitemapLines.some((l) => l.includes("/sitemap-videos.xml")), "both advertised");

// 4. sampled video urls from the videos sitemap still serve pages
const sample = vLocs.filter((_, i) => i % 700 === 0).slice(0, 5);
let okCount = 0;
for (const u of sample) {
  try {
    const rr = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
    const h = await rr.text();
    const good = rr.status === 200 && h.includes("VideoObject");
    if (good) okCount++;
    console.log("     " + rr.status + (good ? " OK " : " FAIL ") + u.replace(SITE, ""));
  } catch (e) {
    console.log("     ERR " + e.name + " " + u);
  }
}
check("sampled video pages serve VideoObject", okCount === sample.length, okCount + "/" + sample.length);

// 5. a sampled page url from the pages sitemap
const tagUrl = pLocs.find((l) => l.includes("/tag/"));
const tr = await fetch(tagUrl, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
check("sampled tag page from pages sitemap", tr.status === 200, tr.status + " " + tagUrl);

// 6. feed still untouched
const home = await get("/");
check("home feed 200", home.status === 200, home.status + "");

const failed = results.filter((x) => !x.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join(", ") : "ALL PASS");
