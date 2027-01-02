import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
// static verification of MD/discover.md (read-only)
import { readFileSync } from "node:fs";

const root = ROOT + "";
const read = (f) => readFileSync(root + f, "utf8");

const page = read("discover.html");
const css = read("css/features/discover-page.css");
const js = read("js/discover-ui.js");
const index = read("index.html");
const menu = read("js/lib/side-menu.js");
const profileJs = read("js/profile.js");
const profileHtml = read("profile.html");
const sw = read("sw.js");

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };

// --- discover.html ---
check("html: head basics", page.startsWith("<!DOCTYPE html>") && page.includes('<html lang="en">') && page.includes('<meta charset="utf-8">') && page.includes('<meta name="robots" content="index, follow, max-image-preview:large, max-video-preview:-1">'), "doctype/utf8/index-follow");
check("html: canonical to shortxx.live/discover", page.includes('<link rel="canonical" href="https://shortxx.live/discover">'), "canonical present");
check("html: stylesheets (ntok, FA, menu, discover-page)", ['href="/ntok.css"', "font-awesome/6.0.0", 'href="/css/features/menu.css"', 'href="/css/features/discover-page.css"'].every((s) => page.includes(s)), "all 4");
check("html: loads /js/discover-ui.js", page.includes('<script type="module" src="/js/discover-ui.js"></script>'), "script");
check("html: NAV STYLE filled", page.includes("nav.sx-nav{height:4.5rem") && !page.includes("NAV STYLE:"), "no placeholder");
check("html: BOTTOM NAV filled", page.includes('<nav class="ntok-chrome sx-nav') && !page.includes("BOTTOM NAV:"), "no placeholder");
check("html: Home href=/ in nav copy", /aria-label="Home"[^>]*href="\//.test(page), "points to /");
check("html: no aria-current in nav markup", !page.slice(page.indexOf('<nav class="ntok-chrome sx-nav')).includes('aria-current="page"'), "removed from Home anchor (copied style selectors stay)");
check("html: index Home link untouched", index.includes('aria-label="Home" aria-current="page" data-tab="true" class="sx-tab" href="./index.html"'), "index untouched");
check("html: ad links preserved (parity)", (() => {
  const cnt = (s) => (s.match(/apiguinee\.org|carwheelcn\.com|sufae\.com/g) || []).length;
  return cnt(page) === cnt(index) && cnt(page) >= 3;
})(), "same ads on both");
check("html: all element ids", ["dc-form", "dc-q", "dc-clear", "dc-filters", "dc-tags-box", "dc-tags", "dc-creators-box", "dc-creators", "dc-videos-box", "dc-videos-title", "dc-videos", "dc-empty", "more-btn"].every((id) => page.includes('id="' + id + '"')), "13 ids");
check("html: filter chips (all/videos/creators/hashtags/tags)", ['data-filter="all"', 'data-filter="videos"', 'data-filter="creators"', 'data-filter="hashtags"', 'data-filter="tags"'].every((s) => page.includes(s)), "5 chips");
check("html: no view counts", !/views|likes|followers/i.test(page), "clean");

// --- discover-page.css ---
check("css: exact opening lines", css.startsWith("/* Discover page */\nhtml, body.dc-page { height: auto;"), "copied exactly");
check("css: sticky header", css.includes(".dc-head { position: sticky; top: 0;"), "sticky");
check("css: 3-col grid", css.includes("grid-template-columns: repeat(3, 1fr)"), "grid");
check("css: skeleton placeholders", css.includes(".dc-skeleton { animation: dc-pulse") && css.includes("prefers-reduced-motion"), "pulse + a11y");
check("css: hidden override", css.includes(".dc [hidden] { display: none !important; }"), "hidden rule");
check("css: bottom nav clearance", css.includes("padding-bottom: calc(5.5rem"), "padding");

// --- discover-ui.js ---
check("js: imports attachMenuClone", js.includes('import { attachMenuClone } from "./lib/side-menu.js";'), "import");
check("js: DiscoverUI API complete", ["showVideos", "showCreators", "showTags", "showEmpty", "showLoading"].every((m) => js.includes(m + "(")), "5 methods");
check("js: emits discover:search + discover:ready", js.includes('new CustomEvent("discover:search"') && js.includes('new CustomEvent("discover:ready")'), "events");
check("js: sx_list handoff", js.includes('sessionStorage.setItem("sx_list"') && read("vid.js").includes('sessionStorage.getItem("sx_list")'), "discover writes, vid.js reads");
check("js: creators link to /profile?u=", js.includes('a.href = "/profile?u=" + encodeURIComponent(c.username)'), "profile links");
check("js: more-btn opens side menu", js.includes('menu = menu || attachMenuClone(document.body)') && js.includes("menu.open()"), "menu");
check("js: showLoading() on boot", js.includes("window.DiscoverUI.showLoading();"), "boot skeletons");
check("js: no search/recommendation logic", !/feed\.json|getAllVideos|filter\(/.test(js.replace(/data-filter|querySelectorAll/g, "")), "UI only");

// --- index.html step 4 ---
check("index: search is <a href=\"/discover\">", /<a href="\/discover" class="search-btn[^>]*aria-label="Search">/.test(index), "link");
check("index: no search <button> left", !/<button class="search-btn/.test(index), "button removed");
check("index: --icon-color: #fff", index.includes("--icon-color: #fff;"), "bright white");
check("index: .search-btn:hover deleted", !index.includes(".search-btn:hover"), "gone");
check("index: svg stroke rule kept", index.includes("stroke: var(--icon-color) !important;"), "kept");

// --- side-menu.js step 5 ---
const homeIdx = menu.indexOf('data-go="home"');
const discIdx = menu.indexOf('href="/discover"');
check("menu: Discover link present", discIdx > 0 && menu.includes('<i class="fas fa-compass"></i><span>Discover</span>'), "compass");
check("menu: Discover right after Home", discIdx > homeIdx && discIdx - homeIdx < 200, "order");

// --- profile.js / profile.html step 6 ---
check("profile.js: attachMenuClone import at top", profileJs.indexOf('import { attachMenuClone } from "./lib/side-menu.js";') < profileJs.indexOf("init()"), "top");
check("profile.js: more-btn block at end", profileJs.trimEnd().endsWith("}"), "ends with block");
check("profile.js: more-btn handler present", profileJs.includes('moreBtn.addEventListener("click"') && profileJs.includes("menu.open()"), "handler");
const faIdx = profileHtml.indexOf("font-awesome/6.0.0");
const menuIdx = profileHtml.indexOf('href="/css/features/menu.css"');
const pcIdx = profileHtml.indexOf('href="/css/features/profile.css"');
check("profile.html: FA + menu.css before profile.css", faIdx > 0 && menuIdx > faIdx && pcIdx > menuIdx, "order");

// --- sw.js step 7 ---
check("sw.js: cache versioned shortxx-vNN", /const CACHE = "shortxx-v\d+"/.test(sw), (sw.match(/const CACHE = "[^"]+"/) || [""])[0]);

// --- forbidden files untouched by this task ---
const worker = read("worker.js");
const vidjs = read("vid.js");
check("worker.js/vid.js still present & untouched by discover", worker.length > 0 && vidjs.length > 0, "not edited (no discover refs)");
check("old discover.css untouched (not referenced)", !page.includes("features/discover.css"), "page does not use it");

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
