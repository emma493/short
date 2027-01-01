// read-only live verification of the sitemap index + child sitemaps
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

const CHILDREN = [
  "sitemap-pages.xml",
  "sitemap-categories.xml",
  "sitemap-tags.xml",
  "sitemap-users.xml",
  "sitemap-searches.xml",
  "sitemap-locales.xml",
  "sitemap-videos.xml",
];

// 1. sitemap.xml must be the index
const idx = await get("/sitemap.xml");
const idxLocs = [...idx.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check("sitemap.xml status", idx.status === 200, idx.status + " " + idx.type);
check("sitemap.xml is sitemap index", idx.text.includes("<sitemapindex") && idx.text.trim().endsWith("</sitemapindex>"), idx.text.trim().slice(-30));
check(
  "sitemap.xml lists all " + CHILDREN.length + " children",
  CHILDREN.every((f) => idxLocs.includes(SITE + "/" + f)),
  idxLocs.length + " entries"
);

// 2. every child serves a valid urlset
const childLocs = {};
for (const f of CHILDREN) {
  const c = await get("/" + f);
  const locs = [...c.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  childLocs[f] = locs;
  const isUrlset =
    c.status === 200 &&
    c.text.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"') &&
    c.text.trim().endsWith("</urlset>") &&
    locs.length > 0;
  check(f + " valid urlset", isUrlset, c.status + " / " + locs.length + " urls");
}

// 3. videos child: one video block per url, video namespace present
const vText = (await get("/sitemap-videos.xml")).text;
const vBlocks = (vText.match(/<video:video>/g) || []).length;
check("sitemap-videos.xml video blocks == urls", vBlocks === childLocs["sitemap-videos.xml"].length, vBlocks + " blocks");
check("sitemap-videos.xml video ns", vText.includes('xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"'), "namespace present");
check(
  "sitemap-videos.xml all video urls",
  childLocs["sitemap-videos.xml"].every((l) => l.includes("/video/")),
  "non-video: " + childLocs["sitemap-videos.xml"].filter((l) => !l.includes("/video/")).length
);

// 4. page children carry no video urls
const pageChildren = CHILDREN.filter((f) => f !== "sitemap-videos.xml");
const leaked = pageChildren.flatMap((f) => childLocs[f]).filter((l) => l.includes("/video/"));
check("no video urls in page sitemaps", leaked.length === 0, "leaked: " + leaked.length);

// 5. robots.txt still advertises the index + videos file
const r = await get("/robots.txt");
const sitemapLines = r.text.split("\n").filter((l) => l.startsWith("Sitemap:"));
check("robots.txt status", r.status === 200, r.status + "");
check("robots.txt has 2 sitemap lines", sitemapLines.length === 2, JSON.stringify(sitemapLines));
check(
  "robots.txt lists both files",
  sitemapLines.some((l) => l.includes("/sitemap.xml")) && sitemapLines.some((l) => l.includes("/sitemap-videos.xml")),
  "both advertised"
);

// 6. sampled video urls still serve pages
const sample = childLocs["sitemap-videos.xml"].filter((_, i) => i % 700 === 0).slice(0, 5);
let okCount = 0;
for (const u of sample) {
  try {
    const rr = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, signal: AbortSignal.timeout(20000) });
    const h = await rr.text();
    const good = rr.status === 200 && h.includes("VideoObject");
    if (good) okCount++;
    console.log("     " + rr.status + (good ? " OK " : " FAIL ") + u.replace(SITE, ""));
  } catch (e) {
    console.log("     ERR " + e.name + " " + u);
  }
}
check("sampled video pages serve VideoObject", okCount === sample.length, okCount + "/" + sample.length);

// 7. sampled tag page from the tags child
const tagUrl = childLocs["sitemap-tags.xml"].find((l) => l.includes("/tag/"));
if (tagUrl) {
  const tr = await fetch(tagUrl, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
  const th = await tr.text();
  check("sampled tag page serves CollectionPage", tr.status === 200 && th.includes("CollectionPage"), tr.status + " " + tagUrl.replace(SITE, ""));
}

// 8. sampled creator profile from the users child serves ProfilePage
const userUrl = childLocs["sitemap-users.xml"].find((l) => l.includes("/@"));
if (userUrl) {
  const ur = await fetch(userUrl, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, signal: AbortSignal.timeout(20000) });
  const uh = await ur.text();
  check("sampled profile page serves ProfilePage", ur.status === 200 && uh.includes("ProfilePage"), ur.status + " " + userUrl.replace(SITE, ""));
} else {
  check("sampled profile page serves ProfilePage", false, "no profile urls in sitemap-users.xml");
}

// 9. sampled search landing page from the searches child
const searchUrl = childLocs["sitemap-searches.xml"].find((l) => l.includes("/search/"));
if (searchUrl) {
  const sr = await fetch(searchUrl, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, signal: AbortSignal.timeout(20000) });
  const sh = await sr.text();
  const indexable = !sh.includes('content="noindex');
  check("sampled search page indexable", sr.status === 200 && indexable, sr.status + " indexable:" + indexable + " " + searchUrl.replace(SITE, ""));
} else {
  check("sampled search page indexable", false, "no search urls in sitemap-searches.xml");
}

// 10. feed still untouched
const home = await get("/");
check("home feed 200", home.status === 200, home.status + "");

const failed = results.filter((x) => !x.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join(", ") : "ALL PASS");
