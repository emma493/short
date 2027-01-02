// read-only verification of the workers.dev mirror noindex policy:
//   shortxx.live   -> untouched: index,follow, no X-Robots-Tag, canonical intact
//   *.workers.dev  -> noindex via meta + X-Robots-Tag header, canonical still
//                     shortxx.live, page still renders (200) for inspectors,
//                     asset bodies streamed through unmodified
//   config         -> name = "shortxx-live", workers_dev = true, "/" worker-first
//   static         -> index/app/discover public with canonicals to shortxx.live,
//                     profile/liked + files/download-3d.html stay noindex
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "");
const MAIN = "https://shortxx.live";
const MIRROR = "https://shortxx-live.lisascott.workers.dev";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " | " + detail : ""));
};
const read = (p) => readFileSync(join(ROOT, p), "utf8");

// --- load worker.js the same way test-worker-routes.mjs does ---
const indexJson = read("seo-index.json");
const index = JSON.parse(indexJson);
const tmp = join(ROOT, "node_modules", ".cache", "mirror-noindex-test");
mkdirSync(tmp, { recursive: true });
const tmpModule = join(tmp, "worker.mjs");
writeFileSync(tmpModule, read("worker.js"));
const { default: worker } = await import(pathToFileURL(tmpModule).href);

// --- fake assets layer ---
const INDEX_HTML =
  '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="robots" content="index, follow, max-image-preview:large">' +
  '<link rel="canonical" href="https://shortxx.live/">' +
  "<title>Shortxx</title></head><body>feed</body></html>";

const env = {
  ASSETS: {
    fetch(req) {
      const url = new URL(typeof req === "string" ? req : req.url);
      if (url.pathname === "/seo-index.json") {
        return Promise.resolve(
          new Response(indexJson, { status: 200, headers: { "content-type": "application/json" } })
        );
      }
      if (url.pathname === "/") {
        return Promise.resolve(
          new Response(INDEX_HTML, {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" },
          })
        );
      }
      if (url.pathname === "/app" || url.pathname === "/discover") {
        return Promise.resolve(
          new Response(read(url.pathname === "/app" ? "app.html" : "discover.html"), {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          })
        );
      }
      return Promise.resolve(new Response("not found", { status: 404 }));
    },
  },
};

const someVideo = index.videos[0];
const someTag = index.tags.find((t) => t.count >= 20)?.name || index.tags[0].name;
const someUser = [...new Set(index.videos.map((v) => v.u))][0];
const videoPath = "/video/" + someVideo.u + "/" + someVideo.p + (someVideo.s ? "-" + someVideo.s : "");

const hit = (base, path) => worker.fetch(new Request(base + path), env);
const robotsMeta = (html) => (html.match(/<meta name="robots" content="([^"]*)">/) || [])[1] || "NONE";
const canonical = (html) => (html.match(/<link rel="canonical" href="([^"]*)">/) || [])[1] || "NONE";

// ============ 1. shortxx.live must be untouched ============
{
  const r = await hit(MAIN, "/tag/" + someTag);
  const h = await r.text();
  check("main: tag page 200", r.status === 200, r.status + "");
  check("main: tag page keeps index,follow", robotsMeta(h).startsWith("index, follow"), robotsMeta(h));
  check("main: tag page has NO X-Robots-Tag header", !r.headers.get("X-Robots-Tag"), String(r.headers.get("X-Robots-Tag")));
  check("main: tag canonical unchanged", canonical(h) === MAIN + "/tag/" + someTag, canonical(h));

  const v = await hit(MAIN, videoPath);
  const vh = await v.text();
  check("main: video page keeps index,follow", robotsMeta(vh).startsWith("index, follow"), robotsMeta(vh));
  check("main: video page has NO X-Robots-Tag header", !v.headers.get("X-Robots-Tag"), String(v.headers.get("X-Robots-Tag")));

  const p = await hit(MAIN, "/@" + someUser);
  const ph = await p.text();
  check("main: profile keeps index,follow", robotsMeta(ph).startsWith("index, follow"), robotsMeta(ph));

  const s = await hit(MAIN, "/search/" + someTag + "-videos");
  const sh = await s.text();
  check(
    "main: search keeps worker's own robots",
    ["index, follow, max-image-preview:large, max-video-preview:-1", "noindex, follow"].includes(robotsMeta(sh)),
    robotsMeta(sh)
  );

  const home = await hit(MAIN, "/");
  const homeHtml = await home.text();
  check("main: homepage asset returned byte-identical", homeHtml === INDEX_HTML, homeHtml.length + " bytes");
  check("main: homepage has NO X-Robots-Tag header", !home.headers.get("X-Robots-Tag"), String(home.headers.get("X-Robots-Tag")));

  const app = await hit(MAIN, "/app");
  const appHtml = await app.text();
  check("main: /app 200 + index,follow", app.status === 200 && robotsMeta(appHtml).startsWith("index, follow"), robotsMeta(appHtml));
  check("main: /app canonical", canonical(appHtml) === MAIN + "/app", canonical(appHtml));
  check("main: /app has NO X-Robots-Tag header", !app.headers.get("X-Robots-Tag"), String(app.headers.get("X-Robots-Tag")));

  const disc = await hit(MAIN, "/discover");
  const discHtml = await disc.text();
  check("main: /discover 200 + index,follow", disc.status === 200 && robotsMeta(discHtml).startsWith("index, follow"), robotsMeta(discHtml));
  check("main: /discover canonical", canonical(discHtml) === MAIN + "/discover", canonical(discHtml));
  check("main: /discover has NO X-Robots-Tag header", !disc.headers.get("X-Robots-Tag"), String(disc.headers.get("X-Robots-Tag")));

  const nf = await hit(MAIN, "/no-such-page-xyz");
  check("main: unknown path stays 404", nf.status === 404, nf.status + "");
  check("main: unknown path has NO X-Robots-Tag header", !nf.headers.get("X-Robots-Tag"), String(nf.headers.get("X-Robots-Tag")));
}

// ============ 2. the mirror must be noindex everywhere ============
{
  const r = await hit(MIRROR, "/tag/" + someTag);
  const h = await r.text();
  check("mirror: tag page still renders 200", r.status === 200, r.status + "");
  check("mirror: tag page meta is noindex", robotsMeta(h) === "noindex", robotsMeta(h));
  check("mirror: tag page X-Robots-Tag: noindex", r.headers.get("X-Robots-Tag") === "noindex", String(r.headers.get("X-Robots-Tag")));
  check("mirror: tag canonical still points at shortxx.live", canonical(h) === MAIN + "/tag/" + someTag, canonical(h));

  const v = await hit(MIRROR, videoPath);
  const vh = await v.text();
  check("mirror: video page meta is noindex", robotsMeta(vh) === "noindex", robotsMeta(vh));
  check("mirror: video page X-Robots-Tag: noindex", v.headers.get("X-Robots-Tag") === "noindex", String(v.headers.get("X-Robots-Tag")));
  check("mirror: video canonical still points at shortxx.live", canonical(vh) === MAIN + videoPath, canonical(vh));

  const c = await hit(MIRROR, "/category/" + index.categories[0].name);
  const ch = await c.text();
  check("mirror: category page meta is noindex", robotsMeta(ch) === "noindex", robotsMeta(ch));

  const p = await hit(MIRROR, "/@" + someUser);
  const ph = await p.text();
  check("mirror: profile page meta is noindex", robotsMeta(ph) === "noindex", robotsMeta(ph));
  check("mirror: profile X-Robots-Tag: noindex", p.headers.get("X-Robots-Tag") === "noindex", String(p.headers.get("X-Robots-Tag")));

  const l = await hit(MIRROR, "/es/tag/" + someTag);
  const lh = await l.text();
  check("mirror: locale page meta is noindex", robotsMeta(lh) === "noindex", robotsMeta(lh));

  const s = await hit(MIRROR, "/search/" + someTag + "-videos");
  const sh = await s.text();
  check("mirror: search page meta is noindex", robotsMeta(sh) === "noindex", robotsMeta(sh));
  check("mirror: search X-Robots-Tag: noindex", s.headers.get("X-Robots-Tag") === "noindex", String(s.headers.get("X-Robots-Tag")));

  const home = await hit(MIRROR, "/");
  const homeHtml = await home.text();
  check("mirror: homepage renders 200 for inspectors", home.status === 200, home.status + "");
  check("mirror: homepage X-Robots-Tag: noindex", home.headers.get("X-Robots-Tag") === "noindex", String(home.headers.get("X-Robots-Tag")));
  check("mirror: homepage body streamed through unmodified", homeHtml === INDEX_HTML, homeHtml.length + " bytes");

  const app = await hit(MIRROR, "/app");
  const appHtml = await app.text();
  check("mirror: /app still renders 200", app.status === 200, app.status + "");
  check("mirror: /app X-Robots-Tag: noindex", app.headers.get("X-Robots-Tag") === "noindex", String(app.headers.get("X-Robots-Tag")));
  check("mirror: /app body untouched, canonical intact", appHtml.includes('rel="canonical" href="https://shortxx.live/app"'), "header-only policy");

  const disc = await hit(MIRROR, "/discover");
  check("mirror: /discover still renders 200", disc.status === 200, disc.status + "");
  check("mirror: /discover X-Robots-Tag: noindex", disc.headers.get("X-Robots-Tag") === "noindex", String(disc.headers.get("X-Robots-Tag")));

  const nf = await hit(MIRROR, "/no-such-page-xyz");
  const nh = await nf.text();
  check("mirror: unknown path 404 + X-Robots-Tag", nf.status === 404 && nf.headers.get("X-Robots-Tag") === "noindex", nf.status + "/" + nf.headers.get("X-Robots-Tag"));
  check("mirror: asset body left untouched (header-only policy)", nh === "not found", JSON.stringify(nh));
}

// ============ 3. config ============
{
  const toml = read("wrangler.toml");
  check("wrangler.toml: name is shortxx-live", toml.includes('name = "shortxx-live"'), "current worker name");
  check("wrangler.toml: workers_dev = true", toml.includes("workers_dev = true"), "mirror reachable");
  const rlf = (toml.match(/run_worker_first\s*=\s*\[([^\]]*)\]/) || [])[1] || "";
  const patterns = rlf.split(",").map((s) => s.trim());
  check('wrangler.toml: "/" is worker-first', patterns.includes('"/"'), rlf.slice(0, 40) + "...");
  check('wrangler.toml: "/index.html" is worker-first', patterns.includes('"/index.html"'), "mirror homepage copy covered");
  check('wrangler.toml: "/app*" is worker-first', patterns.includes('"/app*"'), "mirror copy covered");
  check('wrangler.toml: "/discover*" is worker-first', patterns.includes('"/discover*"'), "mirror copy covered");
  check("wrangler.toml: main = worker.js", toml.includes('main = "worker.js"'), "entry intact");
}

// ============ 4. static pages ============
{
  const dl = read("files/download-3d.html");
  check("download-3d.html: noindex", dl.includes('<meta name="robots" content="noindex">'), "orphan page hidden");

  const idx = read("index.html");
  check("index.html: canonical still shortxx.live", idx.includes('<link rel="canonical" href="https://shortxx.live/" />'), "unchanged");
  check("index.html: still index,follow", idx.includes('content="index, follow'), "live homepage stays indexed");

  for (const p of ["app.html", "discover.html"]) {
    const t = read(p);
    check(p + ": public (index, follow)", t.includes('content="index, follow, max-image-preview:large, max-video-preview:-1"'), "indexable");
    check(p + ": canonical to shortxx.live", /<link rel="canonical" href="https:\/\/shortxx\.live\//.test(t), "canonical present");
  }
  for (const p of ["profile.html", "liked.html"]) {
    check(p + ": still noindex", read(p).includes('<meta name="robots" content="noindex">'), "unchanged");
  }

  const w = read("worker.js");
  check("worker.js: SITE constant is shortxx.live", w.includes('const SITE = "https://shortxx.live"'), "canonical source unchanged");
  check("worker.js: canonical tag still emitted from SITE", w.includes('<link rel="canonical" href="${esc(canonical)}">'), "head() intact");
  check("worker.js: mirror check is host-based", w.includes('url.hostname.endsWith(".workers.dev")'), "only workers.dev is affected");
}

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
if (failed.length) process.exitCode = 1;
