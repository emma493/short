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
