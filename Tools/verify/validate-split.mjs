import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
// read-only validation of the two split sitemaps
import { readFileSync } from "node:fs";

const SITE = "https://shortxx.live";

function check(file, expectVideo) {
  const t = readFileSync(ROOT + "" + file, "utf8");
  const locs = [...t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const videos = (t.match(/<video:video>/g) || []).length;
  const hasVideoNs = t.includes('xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"');
  const problems = [];

  if (!t.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) problems.push("bad xml declaration");
  if (!t.trim().endsWith("</urlset>")) problems.push("does not close with </urlset>");
  if (!t.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')) problems.push("bad urlset root/ns");
  if (locs.length === 0) problems.push("no <loc> entries");
  if (locs.some((l) => !l.startsWith(SITE + "/") && l !== SITE)) problems.push("loc not on " + SITE);
  if (expectVideo && videos !== locs.length) problems.push(`video blocks ${videos} != locs ${locs.length}`);
  if (!expectVideo && videos !== 0) problems.push(`unexpected ${videos} video blocks in pages file`);
  if (expectVideo && !hasVideoNs) problems.push("missing video namespace");
  if (!expectVideo && hasVideoNs) problems.push("pages file declares video namespace unnecessarily");

  // per-url sanity: every <url> has exactly one <loc>
  const urlBlocks = (t.match(/<url>/g) || []).length;
  if (urlBlocks !== locs.length) problems.push(`<url> count ${urlBlocks} != loc count ${locs.length}`);

  const byType = {};
  for (const l of locs) {
    const p = l.replace(SITE, "");
    const k = p.startsWith("/video/") ? "video" : p.startsWith("/tag/") ? "tag" : p.startsWith("/category/") ? "category" : p === "/" ? "home" : p || "root";
    byType[k] = (byType[k] || 0) + 1;
  }

  console.log(`\n=== ${file} ===`);
  console.log("  locs:", locs.length, "| <url>:", urlBlocks, "| video blocks:", videos, "| video ns:", hasVideoNs);
  console.log("  breakdown:", JSON.stringify(byType));
  console.log(problems.length ? "  FAIL: " + problems.join("; ") : "  PASS");
  return problems.length === 0;
}

const a = check("sitemap.xml", false);
const b = check("sitemap-videos.xml", true);

// overlap check: video pages should NOT be in sitemap.xml
const pages = readFileSync(ROOT + "sitemap.xml", "utf8");
const overlap = [...pages.matchAll(/<loc>([^<]+)<\/loc>/g)].filter((m) => m[1].includes("/video/"));
console.log("\nvideo URLs leaked into sitemap.xml:", overlap.length);

console.log("\nRESULT:", a && b && overlap.length === 0 ? "ALL PASS" : "FAILED");
