// Tools/testing/test-worker-routes.mjs — smoke test for worker.js SEO routes:
// /video/*, /tag/*, /category/*, /@user (profile), /search/* (indexable landing,
// noindex guard, canonicalisation to /tag/ and /category/).
//
// Run: node Tools/testing/test-worker-routes.mjs
// Reads seo-index.json from the repo root (read-only) and loads worker.js via
// a temp .mjs copy, because package.json has no "type": "module".
import { readFileSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "");
const indexJson = readFileSync(join(ROOT, "seo-index.json"), "utf8");
const index = JSON.parse(indexJson);

const tmp = join(ROOT, "node_modules", ".cache", "worker-route-test");
mkdirSync(tmp, { recursive: true });
const tmpModule = join(tmp, "worker.mjs");
writeFileSync(tmpModule, readFileSync(join(ROOT, "worker.js"), "utf8"));

const { default: worker } = await import(pathToFileURL(tmpModule).href);

const env = {
  ASSETS: {
    fetch(req) {
      const url = new URL(typeof req === "string" ? req : req.url);
      if (url.pathname === "/seo-index.json") {
        return Promise.resolve(
          new Response(indexJson, { status: 200, headers: { "content-type": "application/json" } })
        );
      }
      return Promise.resolve(new Response("not found", { status: 404 }));
    },
  },
};

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " | " + detail : ""));
};
const hit = (path) => worker.fetch(new Request("https://shortxx.live" + path), env);

// fixtures picked from the real index
const someVideo = index.videos[0];
const someTag = index.tags.find((t) => t.count >= 20)?.name || index.tags[0]?.name;
const someUser = [...new Set(index.videos.map((v) => v.u))][0];
const heavyTag = index.tags.find((t) => t.count >= 8);

// --- video page ---
{
  const r = await hit("/video/" + someVideo.u + "/" + someVideo.p + (someVideo.s ? "-" + someVideo.s : ""));
  const h = await r.text();
  check("video page 200", r.status === 200, r.status + "");
  check("video page has VideoObject", h.includes('"VideoObject"'));
  check("video page links to /@profile", h.includes('href="/@' + someVideo.u + '"'));
}

// --- tag page ---
{
  const r = await hit("/tag/" + someTag);
  const h = await r.text();
  check("tag page 200", r.status === 200, r.status + "");
  check("tag page has CollectionPage", h.includes('"CollectionPage"'));
  check("tag page has related-tag cross links", h.includes('class="chip" href="/tag/'));
}

// --- profile page ---
{
  const r = await hit("/@" + someUser);
  const h = await r.text();
  check("profile 200", r.status === 200, r.status + "");
  check("profile serves ProfilePage", h.includes('"ProfilePage"'));
  check("profile serves Person", h.includes('"Person"'));
  check("profile has index robots", h.includes('name="robots" content="index, follow'));
  check("profile lists videos", h.includes('class="card"'));
}
{
  const r = await hit("/@" + someUser.toUpperCase());
  check("profile case-insensitive 200", r.status === 200, r.status + " /@" + someUser.toUpperCase());
}
{
  const r = await hit("/@definitely-not-a-real-user-xyz");
  check("unknown profile 404", r.status === 404, r.status + "");
}

// --- search: exact tag canonicalises to /tag/ ---
{
  const r = await hit("/search/" + someTag);
  check("exact tag search 301 -> /tag/", r.status === 301, r.status + " -> " + r.headers.get("location"));
}

// --- search: heavy query is indexable ---
if (heavyTag) {
  const r = await hit("/search/" + heavyTag.name + "-videos");
  const h = await r.text();
  check("search landing 200", r.status === 200, r.status + "");
  check("search landing indexable", h.includes('name="robots" content="index, follow'));
  check("search landing has CollectionPage", h.includes('"CollectionPage"'));
} else {
  check("search landing 200", false, "no tag with count>=8 in index");
}

// --- search: nonsense query is noindex ---
{
  const r = await hit("/search/zzqqxx-nowhere-video");
  const h = await r.text();
  check("empty search 200", r.status === 200, r.status + "");
  check("thin search noindex,follow", h.includes('name="robots" content="noindex, follow'));
}

// --- localized tag page (hreflang variant) ---
{
  const r = await hit("/es/tag/" + someTag);
  const h = await r.text();
  check("es tag page 200", r.status === 200, r.status + "");
  check("es tag page html lang=es", h.includes('<html lang="es"'));
  check("es tag page canonical is locale URL", h.includes('rel="canonical" href="https://shortxx.live/es/tag/' + someTag + '"'));
  check("es tag page has hreflang alternates", h.includes('hreflang="pt"') && h.includes('hreflang="x-default"'));
  check("es tag page CollectionPage", h.includes('"CollectionPage"'));
}
{
  const r = await hit("/ar/tag/" + someTag);
  const h = await r.text();
  check("ar tag page 200 + rtl", r.status === 200 && h.includes('<html lang="ar" dir="rtl"'), r.status + "");
}
{
  const r = await hit("/xx/tag/" + someTag);
  check("unknown locale falls through to assets 404", r.status === 404, r.status + "");
}
// en tag page must carry reciprocal hreflang
{
  const r = await hit("/tag/" + someTag);
  const h = await r.text();
  check("en tag page reciprocal hreflang", h.includes('hreflang="es"') && h.includes('hreflang="x-default"'));
}

{
  const r = await hit("/es/category/girls");
  const h = await r.text();
  check("es category page 200", r.status === 200, r.status + "");
  check("es category canonical locale URL", h.includes('rel="canonical" href="https://shortxx.live/es/category/girls"'));
}

// --- oEmbed ---
{
  const url = "https://shortxx.live/video/" + someVideo.u + "/" + someVideo.p + (someVideo.s ? "-" + someVideo.s : "");
  const r = await hit("/oembed?url=" + encodeURIComponent(url));
  const j = await r.json();
  check("oembed 200", r.status === 200, r.status + "");
  check("oembed type video + html", j.type === "video" && typeof j.html === "string" && j.html.includes("<iframe"), j.type + "");
  check("oembed CORS header", r.headers.get("access-control-allow-origin") === "*");
  check("video page links oembed", (await (await hit("/video/" + someVideo.u + "/" + someVideo.p + (someVideo.s ? "-" + someVideo.s : ""))).text()).includes('type="application/json+oembed"'));
}
{
  const r = await hit("/oembed?url=" + encodeURIComponent("https://evil.example.com/video/a/1-x"));
  check("oembed foreign origin 403", r.status === 403, r.status + "");
}

// --- feeds referenced from SSR pages ---
{
  const h = await (await hit("/tag/" + someTag)).text();
  check("SSR pages link feed.xml + rss.xml", h.includes('type="application/atom+xml"') && h.includes('type="application/rss+xml"'));
}

// --- Phase 6: structured data ---
const ldBlocks = (h) => {
  const out = [];
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      out.push(JSON.parse(m[1]));
    } catch {
      out.push({ __parseError: true });
    }
  }
  return out;
};
const videoPath = "/video/" + someVideo.u + "/" + someVideo.p + (someVideo.s ? "-" + someVideo.s : "");

// item 6 — VideoObject upgrades, engagement counters gone
{
  const h = await (await hit(videoPath)).text();
  check("v6: no interactionStatistic", !h.includes("interactionStatistic"));
  check("v6: no userInteractionCount", !h.includes("userInteractionCount"));
  check("v6: contentRating adult", h.includes('"contentRating":"adult"'));
  check("v6: no fabricated duration", !h.includes('"duration"'));
}

// item 9 — Person author linked to the profile entity
{
  const vh = await (await hit(videoPath)).text();
  const ph = await (await hit("/@" + someVideo.u)).text();
  const author = ldBlocks(vh).map((b) => b.author).find(Boolean);
  const person = ldBlocks(ph).find((b) => b["@type"] === "Person");
  check("v9: author is a Person", !!author && author["@type"] === "Person");
  check("v9: profile emits Person", !!person);
  check(
    "v9: author @id === profile Person @id",
    !!author && !!person && author["@id"] === person["@id"],
    (author && author["@id"]) + " vs " + (person && person["@id"])
  );
  check("v9: author links to /@profile", !!author && author.url === "https://shortxx.live/@" + someVideo.u);
  // the entity must carry the same image on both ends
  check(
    "v9: profile Person has image",
    !!person && typeof person.image === "string",
    person && person.image ? person.image.slice(0, 60) : "no image"
  );
  check(
    "v9: author image === profile Person image",
    !!author && !!person && author.image === person.image,
    (author && author.image) + " vs " + (person && person.image)
  );
}

// item 7 — tag page: breadcrumb + FAQPage (visible) + honest ItemList
{
  const h = await (await hit("/tag/" + someTag)).text();
  const blocks = ldBlocks(h);
  const collection = blocks.find((b) => b["@type"] === "CollectionPage");
  const faq = blocks.find((b) => b["@type"] === "FAQPage");
  check("v7: CollectionPage emitted", !!collection);
  check("v7: BreadcrumbList on tag page", !!collection && !!collection.breadcrumb);
  check(
    "v7: breadcrumb has 3 levels",
    !!collection && collection.breadcrumb.itemListElement.length === 3,
    collection ? collection.breadcrumb.itemListElement.map((x) => x.name).join(" > ") : "no collection"
  );
  check("v7: FAQPage emitted", !!faq);
  check("v7: FAQPage has 3 questions", !!faq && faq.mainEntity.length === 3, faq ? faq.mainEntity.length + "" : "none");
  // FAQ must be visible on the page, not markup-only
  check("v7: FAQ visible in HTML", h.includes('<section class="faq">') && h.includes("<details>"));
  if (faq) {
    const firstQ = faq.mainEntity[0].name;
    check("v7: FAQ question text appears on page", h.includes(firstQ.slice(0, 24)), firstQ.slice(0, 40));
  }
  // numberOfItems must equal the items actually emitted
  const list = collection && collection.mainEntity;
  check(
    "v7: numberOfItems matches emitted items",
    !!list && list.numberOfItems === list.itemListElement.length,
    list ? list.numberOfItems + " vs " + list.itemListElement.length : "no ItemList"
  );
  check("v7: ItemList positions sequential", !!list && list.itemListElement.every((x, i) => x.position === i + 1));
}

// item 7 — locale variant carries localized FAQ
{
  const h = await (await hit("/es/tag/" + someTag)).text();
  check("v7: es FAQ localized", h.includes("¿Shortxx es gratis?"));
  const collection = ldBlocks(h).find((b) => b["@type"] === "CollectionPage");
  check(
    "v7: es breadcrumb localized",
    !!collection && collection.breadcrumb.itemListElement[1].name === "Etiquetas",
    collection ? collection.breadcrumb.itemListElement.map((x) => x.name).join(" > ") : "none"
  );
}
{
  const h = await (await hit("/ar/tag/" + someTag)).text();
  check("v7: ar FAQ localized", h.includes("هل Shortxx مجاني؟"));
}

// item 8 — homepage schema
{
  const home = readFileSync(join(ROOT, "index.html"), "utf8");
  const blocks = ldBlocks(home);
  check("v8: bogus VideoObject removed", !blocks.some((b) => b["@type"] === "VideoObject"));
  const webApp = blocks.find((b) => b["@type"] === "WebApplication");
  check("v8: WebApplication emitted", !!webApp);
  check(
    "v8: WebApplication offers price 0",
    !!webApp && webApp.offers && webApp.offers.price === "0" && webApp.offers.priceCurrency === "USD",
    webApp && webApp.offers ? webApp.offers.price + " " + webApp.offers.priceCurrency : "no offers"
  );
  check("v8: isFamilyFriendly false", !!webApp && webApp.isFamilyFriendly === false);
  check("v8: WebSite + SearchAction kept", blocks.some((b) => b["@type"] === "WebSite" && b.potentialAction));
  check("v8: Organization kept (no invalid isFamilyFriendly)", blocks.some((b) => b["@type"] === "Organization"));
}

// head() must emit one script tag per block (arrays must not stringify flat)
{
  const ph = await (await hit("/@" + someVideo.u)).text();
  const n = (ph.match(/<script type="application\/ld\+json">/g) || []).length;
  check("profile: separate ld+json per block", n === 3, n + " blocks");
  check("profile: no top-level JSON array", !ph.includes('ld+json">['));
}

// --- 404s ---
{
  const r = await hit("/tag/definitely-not-a-tag");
  check("unknown tag 404", r.status === 404, r.status + "");
}
{
  const r = await hit("/video/nope/9999999-x");
  check("unknown video 404", r.status === 404, r.status + "");
}

try { rmSync(tmp, { recursive: true, force: true }); } catch {}

console.log("\n" + pass + "/" + (pass + fail) + " passed");
console.log(fail ? "RESULT: FAILED" : "RESULT: ALL PASS");
process.exit(fail ? 1 : 0);
