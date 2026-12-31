import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
// static verification of MD/profile.md (read-only)
import { readFileSync } from "node:fs";

const root = ROOT + "";
const page = readFileSync(root + "profile.html", "utf8");
const css = readFileSync(root + "css/features/profile.css", "utf8");
const js = readFileSync(root + "js/profile.js", "utf8");
const creator = readFileSync(root + "js/features/creator.js", "utf8");
const sw = readFileSync(root + "sw.js", "utf8");
const index = readFileSync(root + "index.html", "utf8");

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };

// profile.html
check("profile.html: doctype/lang/utf8", page.startsWith("<!DOCTYPE html>") && page.includes('<html lang="en">') && page.includes('<meta charset="utf-8">'), "head ok");
check("profile.html: noindex", page.includes('<meta name="robots" content="noindex">'), "present");
check("profile.html: loads ntok.css + profile.css", page.includes('href="/ntok.css"') && page.includes('href="/css/features/profile.css"'), "stylesheets");
check("profile.html: loads /js/profile.js module", page.includes('<script type="module" src="/js/profile.js"></script>'), "script");
check("profile.html: nav style block filled (nav.sx-nav style)", page.includes("<style>") && page.includes("nav.sx-nav{height:4.5rem") && !page.includes("NAV STYLE:"), "no placeholder left");
check("profile.html: bottom nav filled", page.includes('<nav class="ntok-chrome sx-nav') && !page.includes("BOTTOM NAV:"), "no placeholder left");
check("profile.html: Home href=/ (copy only)", /aria-label="Home"[^>]*href="\//.test(page), "points to /");
check("profile.html: index.html Home unchanged", index.includes('aria-label="Home" aria-current="page" data-tab="true" class="sx-tab" href="./index.html"'), "index untouched");
check("profile.html: ad links preserved in nav copy", (page.match(/apiguinee\.org/g) || []).length === (index.match(/apiguinee\.org/g) || []).length - 1, "same ads (feed nav has 4 incl. sidebar? compare below)");
check("profile.html: no counts rendered", !/views|likes|followers/i.test(page) && !/views|likes|followers/i.test(js), "no count fields");
check("profile.html: elements by id", ["pf-banner","pf-share","pf-img","pf-name","pf-user","pf-grid","pf-empty"].every((id) => page.includes('id="' + id + '"')), "all ids");

// profile.css
check("profile.css: water ring", css.includes("pf-flow") && css.includes("conic-gradient(#FEDA75"), "ring");
check("profile.css: plus badge", css.includes(".pf-plus {") && css.includes("background: #FE2C55"), "badge");
check("profile.css: 3-col grid", css.includes("grid-template-columns: repeat(3, 1fr)"), "grid");
check("profile.css: scroll + fixed nav clearance", css.includes("padding-bottom: calc(5.5rem"), "bottom padding");

// profile.js
check("profile.js: imports creatorFor", js.includes('import { creatorFor } from "../vid.js";'), "import");
check("profile.js: reads ?u=", js.includes('URLSearchParams(location.search).get("u")'), "param");
check("profile.js: fetches /feed.json", js.includes('fetch("/feed.json")'), "feed");
check("profile.js: shortxx_pick handoff", js.includes('sessionStorage.setItem("shortxx_pick", video.id)'), "tile click");
check("profile.js: avatar + banner wiring", js.includes("creator.avatarUrl") && js.includes("creator.bannerUrl"), "media");
check("profile.js: error fallback", js.includes("Could not load videos"), "message");

// creator.js
check("creator.js: circle wired above paint", creator.indexOf("const circle = document.getElementById") < creator.indexOf("const paint = () => {") && creator.indexOf("const circle") > creator.indexOf("avatarImg"), "order: avatarImg, circle, paint");
check("creator.js: opens /profile?u=", creator.includes('location.href = "/profile?u=" + encodeURIComponent(name)'), "nav");
check("creator.js: role=link + keyboard", creator.includes('setAttribute("role", "link")') && creator.includes('e.key === "Enter"'), "a11y");
check("creator.js: stopPropagation", creator.includes("e.stopPropagation();"), "no feed gesture leak");
check("creator.js: single wiring (dataset.wired)", creator.includes("circle.dataset.wired"), "idempotent");

// sw.js
check("sw.js: cache v31", sw.includes('const CACHE = "shortxx-v31";'), (sw.match(/const CACHE = "[^"]+"/) || [""])[0]);

// forbidden changes
check("no counts class/labels in css", !/count|badge-num/i.test(css), "clean");

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
