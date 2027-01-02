// read-only verification of popunder coverage:
//   the static sufae.com tag exists exactly once on every page that carries
//   the social bar (index/profile/discover + the Worker SEO FOOT),
//   popunder-guard.js is wired up wherever that tag exists,
//   nothing ad-related leaks onto the no-ad pages,
//   popunder.js stays deleted (guard-only restore).
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";

const TAG = '<script data-cfasync="false" src="https://sufae.com/1/0b015e93a783594d0b1e5e072c63ad0c"></script>';
const SRC_URL = "https://sufae.com/1/0b015e93a783594d0b1e5e072c63ad0c";
const GUARD_TAG = '<script type="module" src="/js/features/popunder-guard.js"></script>';

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };
const read = (p) => readFileSync(ROOT + p, "utf8");
const count = (hay, needle) => hay.split(needle).length - 1;

// --- 1. pages that MUST have the popunder (social bar lives here) ---

const index = read("index.html");
check("index.html: static tag exactly once", count(index, TAG) === 1, count(index, TAG) + " found");

const profile = read("profile.html");
check("profile.html: static tag exactly once", count(profile, TAG) === 1, count(profile, TAG) + " found");
check("profile.html: loads popunder-guard.js module", profile.includes(GUARD_TAG), "module tag present");

const discover = read("discover.html");
check("discover.html: static tag exactly once", count(discover, TAG) === 1, count(discover, TAG) + " found");
check("discover.html: loads popunder-guard.js module", discover.includes(GUARD_TAG), "module tag present");

const liked = read("liked.html");
check("liked.html: static tag exactly once", count(liked, TAG) === 1, count(liked, TAG) + " found");
check("liked.html: loads popunder-guard.js module", liked.includes(GUARD_TAG), "module tag present");

// --- 2. guard rules intact (it must never remove an existing tag) ---

const guard = read("js/features/popunder-guard.js");
check("guard: POPUNDER_SRC matches static tag", guard.includes('const POPUNDER_SRC = "' + SRC_URL + '"'), "URL identical");
check("guard: finds the static tag by selector", guard.includes('script[src*="sufae.com/1/"]'), "selector present");
check("guard: append-only (never removes a tag)", !/\.remove\(\)|removeChild/.test(guard), "no removal calls");
check("guard: re-checks on scroll", /addEventListener\("scroll"/.test(guard), "scroll listener present");
check("guard: re-checks on click", /addEventListener\("click"/.test(guard), "click listener present");
check("guard: re-checks on visibility return", /addEventListener\("visibilitychange"/.test(guard), "visibilitychange listener present");
check("guard: every inject is cache-busted", guard.includes('"?t=" + Date.now()'), "?t= timestamp appended");
check("guard: exports init for the feature pipeline", /export async function init\(/.test(guard), "init export present");

// --- 3. worker SEO pages (video/tag/category/profile/search share FOOT) ---

const worker = read("worker.js");
const footLine = worker.split("\n").find((l) => l.includes("const FOOT")) || "";
check("worker.js FOOT: static tag exactly once", count(footLine, TAG) === 1, count(footLine, TAG) + " found in FOOT");
check("worker.js FOOT: loads popunder-guard.js module", footLine.includes(GUARD_TAG), "module tag in FOOT");
const notFoundLine = worker.split("\n").find((l) => l.includes("Video not found")) || "";
check("worker.js inline 404: NO popunder", count(notFoundLine, "sufae") === 0, "clean");

const SEO_BUILDERS = ["videoPage", "listingPage", "profilePage", "searchPage"];
for (const fn of SEO_BUILDERS) {
  const start = worker.indexOf("function " + fn + "(");
  const next = worker.indexOf("\nfunction ", start + 1);
  const body = start === -1 ? "" : worker.slice(start, next === -1 ? worker.length : next);
  check("worker.js: " + fn + " uses FOOT", /^\s+FOOT\s*$/m.test(body), start === -1 ? "builder not found" : "FOOT present");
}

// --- 4. guard wiring on the feed (main.js feature pipeline) ---

const mainjs = read("js/main.js");
check("main.js: exactly one popunder-guard FEATURE entry", count(mainjs, '"popunder-guard"') === 1, "present once");

// --- 5. popunder.js must stay deleted (guard-only restore) ---

check("js/features/popunder.js: NOT restored", !existsSync(ROOT + "js/features/popunder.js"), "absent as required");

// --- 6. pages that MUST NOT have ads ---

const AD_HOSTS = ["sufae", "carwheelcn", "apiguinee", "adsterra", "effectivecpmnetwork", "highperformanceformat", "biomanos", "benchform", "profitableratecpmnetwork"];
for (const p of ["app.html", "404.html", "files/download-3d.html"]) {
  const t = read(p);
  const hits = AD_HOSTS.filter((h) => t.includes(h));
  check(p + ": no ad hosts of any kind", hits.length === 0, hits.join(", ") || "clean");
}

// --- 7. SW: ad script never intercepted / cached ---

const sw = read("sw.js");
check("sw.js: isBypass covers sufae.com", sw.includes('url.includes("sufae.com")'), "popunder never enters SW cache");

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
if (failed.length) process.exitCode = 1;
