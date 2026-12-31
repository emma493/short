import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
// static verification of MD/new-c.md checklist (read-only)
import { readFileSync } from "node:fs";

const root = ROOT + "";
const html = readFileSync(root + "index.html", "utf8");
const css = readFileSync(root + "css/features/player.css", "utf8");
const sw = readFileSync(root + "sw.js", "utf8");
const creator = readFileSync(root + "js/features/creator.js", "utf8");

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? "PASS " : "FAIL ") + name + " | " + detail); };

// --- index.html ---
const creatorDivs = (html.match(/id="sx-creator"/g) || []).length;
check("only one id=sx-creator", creatorDivs === 1, creatorDivs + " found");

const divStart = html.indexOf('<div id="sx-creator"');
const divEnd = html.indexOf("</div>", divStart) + "</div>".length;
const block = html.slice(divStart, divEnd);
check("sx-water span added", block.includes('<span class="sx-water" aria-hidden="true"></span>'), "present");
check("sx-follow badge added", block.includes('<span class="sx-follow" aria-hidden="true"></span>'), "present");
check("svg + img still inside", block.includes("<svg viewBox=\"0 0 46 46\"") && block.includes('<img id="sx-creator-img" alt="" hidden>'), "present");
check("no nested stray div", !block.slice(0, -6).includes("<div"), "single-level div");

// order: water, svg, img, follow
const seq = ["sx-water", "<svg", "sx-creator-img", "sx-follow"].map((k) => block.indexOf(k));
check("child order: water, svg, img, follow", seq.every((i) => i >= 0) && seq.every((i, n) => n === 0 || i > seq[n - 1]), JSON.stringify(seq));

// download button untouched & still in rail after creator
const dlTag = (html.match(/<button class="gm-dl"[^>]*>/) || [""])[0];
check("Download button unchanged", dlTag === '<button class="gm-dl" id="gmDl" type="button" aria-label="Download current video" data-center="off">', dlTag);
check("Download still after creator", html.indexOf("sx-creator") < html.indexOf('id="gmDl"'), "order ok");
check("Download always-visible css kept", css.includes("display: flex !important"), "kept");

// --- player.css ---
check("glow removed (no box-shadow on #sx-creator)", !/#sx-creator \{[^}]*box-shadow/s.test(css), "no glow");
check("old gradient background removed", !/#sx-creator \{[^}]*background:/s.test(css), "no background on circle");
check("comment marker once", (css.match(/\/\* Creator circle above Download \*\//g) || []).length === 1, "single copy");
check("water ring rules present", css.includes(".sx-water { position: absolute; inset: 0; }") && css.includes("conic-gradient(#FEDA75"), "layer 1");
check("water ring layer 2 reverse", css.includes("animation: sx-flow 2s linear infinite reverse"), "layer 2");
check("sx-flow keyframes", css.includes("@keyframes sx-flow { to { transform: rotate(360deg); } }"), "keyframes");
check("reduced-motion disables ring", /prefers-reduced-motion: reduce\) \{\s*\.sx-water::before,\s*\.sx-water::after \{ animation: none; \}/.test(css), "a11y");
check("follow badge rules", css.includes("background: #FE2C55") && css.includes("bottom: -12px"), "red badge at bottom");
check("badge plus made of ::before/::after", css.includes(".sx-follow::after { transform: translate(-50%, -50%) rotate(90deg); }"), "plus shape");
check("margin leaves room for badge", css.includes("margin: 0 -4px 8px"), "8px below");
check("photo fills circle (47px + object-fit)", css.includes("width: 47px") && css.includes("object-fit: cover"), "img rules");
check("download comment intact", css.includes("/* Download sits in the rail and is always visible */"), "boundary kept");
// only animations inside #sx-creator scope are on .sx-water layers (photo/badge static)
check("no animation on img/follow", !/#sx-creator img \{[^}]*animation/s.test(css) && !/\.sx-follow \{[^}]*animation/s.test(css), "static");

// --- sw.js ---
check("sw.js cache v30", sw.includes('const CACHE = "shortxx-v30";'), (sw.match(/const CACHE = "[^"]+"/) || [""])[0]);

// --- creator.js untouched by this MD (still has circle.md wiring, no water/follow refs) ---
check("creator.js not touched by new-c", !creator.includes("sx-water") && creator.includes("sx-creator-img"), "unchanged from circle.md");

const failed = results.filter((r) => !r.ok);
console.log("\n---");
console.log(results.length - failed.length + "/" + results.length + " checks passed");
console.log(failed.length ? "FAILURES: " + failed.map((f) => f.name).join("; ") : "ALL PASS");
