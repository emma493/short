import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
// static verification of MD/circle.md checklist (read-only)
import { readFileSync } from "node:fs";

const root = ROOT + "";
const html = readFileSync(root + "index.html", "utf8");
const css = readFileSync(root + "css/features/player.css", "utf8");
const creator = readFileSync(root + "js/features/creator.js", "utf8");
const sw = readFileSync(root + "sw.js", "utf8");

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };

// 1. exactly one gmDl
const gmCount = (html.match(/id="gmDl"/g) || []).length;
check("single id=gmDl", gmCount === 1, gmCount + " found");

// 2. rail child order
const railStart = html.indexOf('class="ntok-chrome sx-rail');
const railEnd = html.indexOf("</button>", html.indexOf('id="sx-rail-install"'));
const railHtml = html.slice(railStart, railEnd);
const order = ["sx-creator", "gmDl", 'aria-label="Like"', "share-btn", "sx-rail-mute", "sx-rail-install"]
  .map((k) => railHtml.indexOf(k));
check("rail order: creator, Download, Like, Share, Sound, Install",
  order.every((i) => i >= 0) && order.every((i, n) => n === 0 || i > order[n - 1]),
  JSON.stringify(order));

// 3. no display:none on gmDl button tag
const btnTag = (html.match(/<button class="gm-dl"[^>]*>/) || [""])[0];
check("gmDl opening tag has no display:none", !btnTag.includes("display:none"), btnTag);

// 4. creator circle markup present in rail
check("sx-creator div present", html.includes('<div id="sx-creator" role="img" aria-label="Creator">'), "found");
check("sx-creator-img img present", html.includes('<img id="sx-creator-img" alt="" hidden>'), "found");
check("placeholder svg circles present", html.includes('<ellipse cx="23" cy="44.2" rx="15.6" ry="15.6" fill="#fff"/>'), "found");

// 5. moved blocks still intact in the download script
check("download script still present", html.includes("window.GerbonDownload"), "API intact");
check("download click logic intact", html.includes("shortxx-video-${Date.now()}.mp4") || html.includes("shortxx-video-"), "blob download intact");
check("gmTop svg left in place", html.includes('id="gmTop"'), "gradient def present");
check("gm-dl style block left in place", html.includes(".gm-dl{position:fixed"), "inline style present");
check("gmDl script left in place", html.includes("setLikePosition"), "script present");

// 6. CSS rules appended
check("css: #sx-creator rule", css.includes("#sx-creator {") && css.includes("width: 52px"), "52px circle");
check("css: glow border", css.includes("box-shadow: 0 0 4px 1px rgba(255, 60, 90, 0.9)"), "glow present");
check("css: always-visible download", css.includes(".sx-rail #gmDl {") && css.includes("display: flex !important"), "!important flex");
check("css: transform none in rail", /\.sx-rail #gmDl \{[^}]*transform: none/s.test(css), "transform none");

// 7. creator.js wiring
check("creator.js: avatarImg listeners", creator.includes('avatarImg.addEventListener("load"') && creator.includes('avatarImg.addEventListener("error"'), "load/error wired");
check("creator.js: paint avatar block", creator.includes('current.avatarUrl === "string"') && creator.includes("avatarImg.removeAttribute"), "paint block present");
check("creator.js: block above paint", creator.indexOf("const avatarImg") < creator.indexOf("const paint = () =>"), "order correct");
check("creator.js: no creator-profile added", !creator.includes("creator-profile") || creator.includes('querySelector(".creator-profile")'), "existing hide untouched");

// 8. sw bump
check("sw.js cache v29", sw.includes('const CACHE = "shortxx-v29";'), (sw.match(/const CACHE = "[^"]+"/) || [""])[0]);

// 9. no forbidden class introduced anywhere
check("no creator-profile class added in html", !html.includes('class="creator-profile"'), "absent");

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
