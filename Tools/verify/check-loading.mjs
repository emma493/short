// read-only verification of the loading spinner + retry logic:
//   profile: spinner while feed.json loads, auto-retry once, manual Try again
//   discover: skeletons on boot, showError/onRetry API with Try again button
//   feed loader and no-ad pages untouched, sw cache bumped
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };
const read = (p) => readFileSync(ROOT + p, "utf8");
const count = (hay, needle) => hay.split(needle).length - 1;

// --- profile page ---
const ph = read("profile.html");
check("profile.html: spinner element", ph.includes('id="pf-loader"') && ph.includes('role="status"'), "pf-loader with role=status");
check("profile.html: retry button", ph.includes('id="pf-retry"') && ph.includes('type="button"'), "pf-retry button");
check("profile.html: existing ids untouched", ["pf-grid", "pf-empty", "pf-name", "pf-img"].every((id) => ph.includes('id="' + id + '"')), "all present");

const pc = read("css/features/profile.css");
check("profile.css: TikTok spinner styles", pc.includes(".pf-loader {") && pc.includes("@keyframes pf-tiktok-pink") && pc.includes("@keyframes pf-tiktok-cyan"), "dual-circle loader");
check("profile.css: reduced-motion respected", pc.includes("prefers-reduced-motion: reduce) { .pf-loader"), "a11y");
check("profile.css: retry button style", pc.includes(".pf-retry {") && pc.includes("#FF2B55"), "pink pill button");

const pj = read("js/profile.js");
check("profile.js: spinner shown before fetch", /pf-loader"\)\.hidden = false/.test(pj), "shown in load()");
check("profile.js: spinner hidden when done", /await init\(\);\s*\n\s*\$\("pf-loader"\)\.hidden = true;/.test(pj), "hidden after init resolves");
check("profile.js: one automatic retry", pj.includes("autoRetries < 1") && pj.includes("setTimeout(r, 1200)"), "backoff 1.2s");
check("profile.js: manual retry button wired", /pf-retry"\)\.addEventListener\("click"/.test(pj) && pj.includes("autoRetries = 0; load()"), "click re-runs load()");
check("profile.js: error message kept", pj.includes("Could not load videos. Please try again."), "same wording");
check("profile.js: no count fields (rule)", !/views|likes|followers/i.test(pj), "clean");

// --- discover page ---
const dh = read("discover.html");
check("discover.html: error element", dh.includes('id="dc-error"'), "dc-error");
check("discover.html: retry button", dh.includes('id="dc-retry"') && dh.includes('type="button"'), "dc-retry button");
check("discover.html: existing ids untouched", ["dc-videos", "dc-empty", "dc-q", "dc-filters"].every((id) => dh.includes('id="' + id + '"')), "all present");

const dc = read("css/features/discover-page.css");
check("discover-page.css: error + retry styles", dc.includes(".dc-error {") && dc.includes(".dc-retry {") && dc.includes("#FF2B55"), "styled");
check("discover-page.css: original opening intact", dc.startsWith("/* Discover page */\nhtml, body.dc-page"), "unchanged head");

const dj = read("js/discover-ui.js");
check("discover-ui.js: showError API", /showError\(isError, onRetry\)/.test(dj), "DiscoverUI.showError");
check("discover-ui.js: retry button wired", /\$\("dc-retry"\)\.addEventListener\("click"/.test(dj), "click handler");
check("discover-ui.js: retry re-runs search", dj.includes("window.DiscoverUI.showLoading();") && /else \{\s*\n\s*window\.DiscoverUI\.showLoading\(\);\s*\n\s*emit\(\);/.test(dj), "skeletons + re-emit by default");
check("discover-ui.js: error hides section", dj.includes('$("dc-videos-box").hidden = true'), "no stale grid behind error");
check("discover-ui.js: still UI-only (rule)", !/feed\.json|getAllVideos|filter\(/.test(dj.replace(/data-filter|querySelectorAll/g, "")), "no logic added");
check("discover-ui.js: still boots with showLoading", dj.includes("window.DiscoverUI.showLoading();\ndocument.dispatchEvent(new CustomEvent(\"discover:ready\"))"), "boot intact");
check("discover-ui.js: no count fields (rule)", !/views|likes|followers/i.test(dj), "clean");

// --- regression: feed loader + no-ad pages + cache ---
const idx = read("index.html");
check("index.html: feed spinner untouched", count(idx, 'id="sx-loader"') === 1, "exactly one");
const mainjs = read("js/main.js");
check("main.js: feed retry logic untouched", mainjs.includes("sx-retry") && mainjs.includes("Database retry failed"), "tap-to-retry + reload safety net");
for (const p of ["app.html", "404.html", "files/download-3d.html"]) {
  check(p + ": still ad-free", !read(p).includes("carwheelcn"), "clean");
}
const sw = read("sw.js");
const v = Number((sw.match(/shortxx-v(\d+)/) || [0, 0])[1]);
check("sw.js: cache bumped to v34", v >= 34, "shortxx-v" + v);

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
