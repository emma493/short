// Tools/verify/verify-structured-live.mjs — post-deploy check of the live
// structured data (Phases 3, 4 and 6) on shortxx.live.
//
// Fixtures are read from the live sitemaps, so this keeps working after every
// ingest batch. Run it after any `npx wrangler deploy`.
//
// Run: node Tools/verify/verify-structured-live.mjs
// Exit code 0 = ALL PASS.
const SITE = "https://shortxx.live";

const get = async (p) => {
  const r = await fetch(SITE + p, { redirect: "manual" });
  return { status: r.status, t: await r.text(), loc: r.headers.get("location") };
};

// one <script type="application/ld+json"> per block, parsed
const ld = (t) =>
  [...t.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => {
    try {
      return JSON.parse(m[1]);
    } catch {
      return { __parseError: true };
    }
  });

const locs = (t) => [...t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

let pass = 0,
  fail = 0;
const check = (n, ok, d = "") => {
  ok ? pass++ : fail++;
  console.log((ok ? "PASS " : "FAIL ") + n + (d ? " | " : "") + d);
};

// ---------- fixtures from the live sitemaps ----------
const videoSitemap = await get("/sitemap-videos.xml");
const tagSitemap = await get("/sitemap-tags.xml");
const videoUrl = locs(videoSitemap.t)[0];
const tagUrl = locs(tagSitemap.t)[0];
check("fixtures resolved", !!videoUrl && !!tagUrl, (videoUrl || "none") + " / " + (tagUrl || "none"));

// ---------- sitemaps (Phase 3) ----------
{
  const { status, t } = await get("/sitemap.xml");
  check("sitemap index 200", status === 200, status + "");
  // the tag carries attributes: <sitemapindex xmlns="...">
  check("sitemap is a sitemapindex", t.includes("<sitemapindex"));
  check("sitemap has 7 children", locs(t).length === 7, locs(t).length + "");
  const n = (videoSitemap.t.match(/<url>/g) || []).length;
  check("video sitemap serves", videoSitemap.status === 200, videoSitemap.status + " / " + n + " urls");
}

// ---------- video page: item 6 + item 9 ----------
if (videoUrl) {
  const { status, t } = await get(new URL(videoUrl).pathname);
  check("video page 200", status === 200, status + "");
  const vo = ld(t).find((b) => b["@type"] === "VideoObject");
  check("video: VideoObject present", !!vo);
  check("video: contentRating adult", !!vo && vo.contentRating === "adult");
  // standing rule: no view/like counts anywhere, markup included
  check("video: no interactionStatistic", !!vo && !("interactionStatistic" in vo));
  check(
    "video: author Person with @id + image",
    !!vo && vo.author && vo.author["@type"] === "Person" && !!vo.author["@id"] && !!vo.author.image,
    vo && vo.author ? vo.author["@id"] : "none"
  );

  // the profile page must describe the same entity
  const profilePath = vo && vo.author ? new URL(vo.author.url).pathname : null;
  if (profilePath) {
    const { status: ps, t: pt } = await get(profilePath);
    check("profile 200", ps === 200, ps + "");
    const person = ld(pt).find((b) => b["@type"] === "Person");
    check("profile: Person emitted", !!person);
    check(
      "entity: @id agrees on both pages",
      !!person && person["@id"] === vo.author["@id"],
      (person && person["@id"]) + " vs " + vo.author["@id"]
    );
    check("entity: image agrees on both pages", !!person && person.image === vo.author.image);
  }
}

// ---------- tag page: item 7 ----------
if (tagUrl) {
  const { status, t } = await get(new URL(tagUrl).pathname);
  check("tag page 200", status === 200, status + "");
  const blocks = ld(t);
  const c = blocks.find((b) => b["@type"] === "CollectionPage");
  const f = blocks.find((b) => b["@type"] === "FAQPage");
  check(
    "tag: BreadcrumbList 3 levels",
    !!c && c.breadcrumb && c.breadcrumb.itemListElement.length === 3,
    c && c.breadcrumb ? c.breadcrumb.itemListElement.map((x) => x.name).join(" > ") : "none"
  );
  check("tag: FAQPage emitted", !!f, f ? f.mainEntity.length + " questions" : "none");
  // FAQ must be visible on the page, not markup-only
  check("tag: FAQ visible on page", t.includes('<section class="faq">') && t.includes("<details>"));
  if (f && f.mainEntity[0]) {
    const q = f.mainEntity[0].name;
    check("tag: FAQ question text on page", t.includes(q.slice(0, 24)), q.slice(0, 40));
  }
  // numberOfItems must equal the items actually emitted
  check(
    "tag: numberOfItems honest",
    !!c && c.mainEntity.numberOfItems === c.mainEntity.itemListElement.length,
    c ? c.mainEntity.numberOfItems + " vs " + c.mainEntity.itemListElement.length : "none"
  );
}

// ---------- home page: item 8 ----------
{
  const { status, t } = await get("/");
  check("home 200", status === 200, status + "");
  const blocks = ld(t);
  check("home: no bogus VideoObject", !blocks.some((b) => b["@type"] === "VideoObject"));
  const wa = blocks.find((b) => b["@type"] === "WebApplication");
  check("home: WebApplication emitted", !!wa);
  check("home: offers price 0", !!wa && wa.offers && wa.offers.price === "0" && wa.offers.priceCurrency === "USD");
  check("home: isFamilyFriendly false", !!wa && wa.isFamilyFriendly === false);
  check("home: WebSite + SearchAction kept", blocks.some((b) => b["@type"] === "WebSite" && b.potentialAction));
}

// ---------- Phase 4 assets ----------
{
  check("llms.txt live", (await get("/llms.txt")).status === 200);
  check("rss.xml live", (await get("/rss.xml")).status === 200);
  check("feed.xml live", (await get("/feed.xml")).status === 200);
  const o = await get("/oembed?url=" + encodeURIComponent(videoUrl || SITE + "/"));
  check("oembed live", o.status === 200, o.status + "");
  const es = await get("/es/tag/" + (tagUrl ? new URL(tagUrl).pathname.split("/").pop() : ""));
  check("locale /es/tag/* live", es.status === 200 && es.t.includes('<html lang="es"'), es.status + "");
  const robots = await get("/robots.txt");
  const blocks = (robots.t.match(/^User-agent:/gm) || []).length;
  check("robots per-bot", robots.status === 200 && blocks > 20, blocks + " blocks");
}

console.log("\n" + pass + "/" + (pass + fail) + " passed");
console.log(fail ? "LIVE RESULT: FAILED" : "LIVE RESULT: ALL PASS");
process.exit(fail ? 1 : 0);
