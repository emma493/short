// read-only verification of social-bar (carwheelcn) coverage:
//   present exactly once on feed/profile/discover/worker SEO pages,
//   completely absent from app.html / 404.html / files/download-3d.html
//   and the Worker's inline 404, and SOCIAL_BAR_SRC matches the static tag.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
const TAG = '<script data-cfasync="false" src="https://carwheelcn.com/14/9d05edea603d0e834ca55d26bdcfc85b"></script>';
const SRC_URL = "https://carwheelcn.com/14/9d05edea603d0e834ca55d26bdcfc85b";

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };
const read = (p) => readFileSync(ROOT + p, "utf8");
const count = (hay, needle) => hay.split(needle).length - 1;

// --- 1. pages that MUST have the social bar ---
const index = read("index.html");
check("index.html: static tag exactly once", count(index, TAG) === 1, count(index, TAG) + " found");

const profile = read("profile.html");
check("profile.html: static tag exactly once", count(profile, TAG) === 1, count(profile, TAG) + " found");
check("profile.html: loads social-bar.js module", profile.includes('src="/js/features/social-bar.js"'), "module tag present");

const discover = read("discover.html");
check("discover.html: static tag exactly once", count(discover, TAG) === 1, count(discover, TAG) + " found");
check("discover.html: loads social-bar.js module", discover.includes('src="/js/features/social-bar.js"'), "module tag present");

const liked = read("liked.html");
check("liked.html: static tag exactly once", count(liked, TAG) === 1, count(liked, TAG) + " found");
check("liked.html: loads social-bar.js module", liked.includes('src="/js/features/social-bar.js"'), "module tag present");

// social-bar.js rules intact (the "same rule" requirement)
const sb = read("js/features/social-bar.js");
check("social-bar.js: SOCIAL_BAR_SRC matches static tag", sb.includes('const SOCIAL_BAR_SRC = "' + SRC_URL + '"'), "URL identical");
check("social-bar.js: re-injects on scroll", /addEventListener\("scroll"/.test(sb), "scroll listener present");
check("social-bar.js: re-injects on click", /addEventListener\("click"/.test(sb), "click listener present");
check("social-bar.js: dedupes (removes old first)", sb.includes("removeSocialBar") && sb.includes('querySelectorAll(\'script[src*="carwheelcn.com"]\')'), "duplicate removal present");

// timed refresh (income maximisation: old bar removed → new bar injected)
check("social-bar.js: timed refresh every 30s", sb.includes("setInterval") && sb.includes("REFRESH_MS = 30000"), "setInterval + REFRESH_MS = 30000");
check("social-bar.js: refresh skipped while tab hidden", sb.includes("document.hidden"), "document.hidden guard present");
check("social-bar.js: catches up on visibility return", sb.includes('addEventListener("visibilitychange"'), "visibilitychange listener present");
check("social-bar.js: every inject is cache-busted", sb.includes('"?t=" + Date.now()'), "?t= timestamp appended");
check("social-bar.js: lastInjectAt tracked", sb.includes("lastInjectAt = Date.now()"), "timestamp recorded per inject");

// --- 2. worker SEO pages (video/tag/category share FOOT; inline 404 must not) ---
const worker = read("worker.js");
const footLine = worker.split("\n").find((l) => l.includes("const FOOT")) || "";
check("worker.js FOOT: static tag exactly once", count(footLine, TAG) === 1, count(footLine, TAG) + " found in FOOT");
check("worker.js FOOT: loads social-bar.js module", footLine.includes('src="/js/features/social-bar.js"'), "module tag in FOOT");
const notFoundLine = worker.split("\n").find((l) => l.includes("Video not found")) || "";
check("worker.js inline 404: NO social bar", count(notFoundLine, "carwheelcn") === 0, "clean");
const footUses = worker.split("\n").filter((l) => /^\s+FOOT\s*$/.test(l)).length;
// every SEO page builder must end with the shared FOOT (social bar lives there)
const SEO_BUILDERS = ["videoPage", "listingPage", "profilePage", "searchPage"];
for (const fn of SEO_BUILDERS) {
  const start = worker.indexOf("function " + fn + "(");
  const next = worker.indexOf("\nfunction ", start + 1);
  const body = start === -1 ? "" : worker.slice(start, next === -1 ? worker.length : next);
  check("worker.js: " + fn + " uses FOOT", /^\s+FOOT\s*$/m.test(body), start === -1 ? "builder not found" : "FOOT present");
}
check(
  "worker.js: FOOT used by all SEO builders (and nothing else)",
  footUses === SEO_BUILDERS.length,
  footUses + " bare FOOT lines, expected " + SEO_BUILDERS.length
);

// --- 3. pages that MUST NOT have ads ---
for (const p of ["app.html", "404.html", "files/download-3d.html"]) {
  const t = read(p);
  check(p + ": NO social bar", !t.includes("carwheelcn"), "clean");
}
// broader: no ad scripts at all on the three no-ad pages
const AD_HOSTS = ["carwheelcn", "apiguinee", "adsterra", "effectivecpmnetwork", "highperformanceformat", "biomanos", "benchform", "profitableratecpmnetwork"];
for (const p of ["app.html", "404.html", "files/download-3d.html"]) {
  const t = read(p);
  const hits = AD_HOSTS.filter((h) => t.includes(h));
  check(p + ": no ad hosts of any kind", hits.length === 0, hits.join(", ") || "clean");
}

// --- 4. main.js keeps exactly one social-bar feature entry (regression) ---
const mainjs = read("js/main.js");
check("main.js: exactly one social-bar FEATURE entry", count(mainjs, '"social-bar"') === 1, "present once");

// --- 5. cache bump + ad never intercepted by the SW ---
const sw = read("sw.js");
check("sw.js: cache bumped past v32", /const CACHE = "shortxx-v(\d+)"/.test(sw) && Number(sw.match(/shortxx-v(\d+)/)[1]) >= 33, (sw.match(/shortxx-v\d+/) || ["?"])[0]);
check("sw.js: isBypass covers carwheelcn.com", sw.includes('url.includes("carwheelcn.com")'), "social bar never enters SW cache");

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
