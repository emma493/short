// scripts/fetch-biolinks.mjs — populates creators[].bioLinks from xxxfollow
// profile pages (bio LINKS ONLY — bio text is never stored, by decision).
//
// For every creator in videos.json:
//   1. fetch https://www.xxxfollow.com/{username}
//   2. primary source  = JSON-LD mainEntity.sameAs (the full array — a creator
//      with 5 links has all 5 here)
//   3. secondary       = anchors inside the profile's urlsHolder block
//   4. tertiary        = any anchor whose display text looks like a URL
//   5. clickbait unwrap: when href is an ad smartlink but the label is a real
//      URL, the LABEL is kept (never the smartlink)
//   6. ad domains (apiguinee.org, adsterra.com) and xxxfollow self/media links
//      are filtered out; links without a scheme get https:// added
//   7. no cap — every link a creator lists is kept
//
// Sidecar py/biolinks.json is merge-safe (union of old + new finds, so re-runs
// never lose links). Then applies the sidecar into videos.json
// creators[].bioLinks (idempotent; creators with no links simply get no field).
// Run: node scripts/fetch-biolinks.mjs            (add --refresh to re-check all)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const VIDEOS_FILE = "videos.json";
const SIDE = "py/biolinks.json";
const CONCURRENCY = 5;
const TIMEOUT = 30000;
const ATTEMPTS = 3;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// ad / smartlink hosts that must never end up in bioLinks, and the source
// platform itself (self-links and /media/ assets are useless to us)
const AD_HOSTS = ["apiguinee.org", "adsterra.com"];
const SELF_HOSTS = ["xxxfollow.com", "www.xxxfollow.com"];

const fail = (msg) => { console.error("fetch-biolinks: " + msg); process.exit(1); };

let data;
try { data = JSON.parse(readFileSync(VIDEOS_FILE, "utf8")); } catch (e) { fail(e.message); }
if (!Array.isArray(data.creators)) fail('needs a "creators" list');

// previous finds (merge-safe)
let side = {};
if (existsSync(SIDE)) {
  try { side = JSON.parse(readFileSync(SIDE, "utf8")); } catch (e) { fail("cannot read " + SIDE + ": " + e.message); }
}
if (typeof side !== "object" || side === null || Array.isArray(side)) fail(SIDE + " must be an object");

// --- link hygiene -----------------------------------------------------------
const decodeEntities = (s) => s
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");

const hostOf = (u) => {
  try { return new URL(u).hostname.toLowerCase(); } catch { return null; }
};

// normalize a candidate into a clean absolute https URL, or null if unusable
function normalize(raw) {
  if (typeof raw !== "string") return null;
  let s = decodeEntities(raw).trim();
  if (!s) return null;
  if (s.startsWith("//")) s = "https:" + s;
  if (!/^https?:\/\//i.test(s)) {
    // bare domain like "onlyfans.com/waifuamy.uwu/c3" (label-as-link case)
    if (/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}([/?#].*)?$/i.test(s)) s = "https://" + s;
    else return null;
  }
  let url;
  try { url = new URL(s); } catch { return null; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!host.includes(".")) return null;
  if (AD_HOSTS.some((h) => host === h || host.endsWith("." + h))) return null;
  if (SELF_HOSTS.some((h) => host === h || host.endsWith("." + h))) return null;
  url.hash = "";
  url.protocol = "https:"; // source pages sometimes list http:// — store https
  return url.toString();
}

const looksLikeUrl = (text) => /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}([/?#\s].*)?$/i.test((text || "").trim());

// dedupe key: treats www/non-www, trailing slash and query-string variants of
// the same destination as one link (first-seen URL is the one kept)
const keyOf = (u) => {
  try {
    const x = new URL(u);
    return x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/$/, "");
  } catch { return String(u).toLowerCase(); }
};

// --- extraction -------------------------------------------------------------
function extractLinks(html) {
  const found = [];
  const push = (u) => { const n = normalize(u); if (n) found.push(n); };

  // 1) JSON-LD: the Person node's sameAs (full list of the creator's links)
  const ld = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g) || [];
  for (const block of ld) {
    const json = block.replace(/^[\s\S]*?>/, "").replace(/<\/script>$/, "");
    let parsed;
    try { parsed = JSON.parse(json); } catch { continue; }
    const nodes = [];
    (function walk(n) {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(walk);
      nodes.push(n);
      Object.values(n).forEach(walk);
    })(parsed);
    const person = nodes.find((n) => n["@type"] === "Person" && Array.isArray(n.sameAs));
    if (person) person.sameAs.forEach(push);
    else for (const n of nodes) if (Array.isArray(n.sameAs)) n.sameAs.forEach(push);
  }

  // 2) rendered anchors inside the profile's urlsHolder block (class hash varies)
  const uh = html.match(/<div class="[^"]*urlsHolder[^"]*">([\s\S]*?)<\/div>/);
  if (uh) {
    for (const m of uh[1].matchAll(/<a[^>]+href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const text = decodeEntities(m[2].replace(/<[^>]+>/g, "")).trim();
      // href is a smartlink but the label is the real URL -> keep the label
      const hrefHost = hostOf(normalize(m[1]) || "");
      if (hrefHost && AD_HOSTS.some((h) => hrefHost === h || hrefHost.endsWith("." + h)) && looksLikeUrl(text)) push(text);
      else push(m[1]);
    }
  }

  // 3) any anchor whose display text looks like a URL (catches labels whose
  //    href points at an ad elsewhere on the page)
  for (const m of html.matchAll(/<a[^>]+href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, "")).trim();
    if (looksLikeUrl(text)) push(text);
  }

  // dedupe, preserve first-seen order
  const seen = new Set();
  return found.filter((u) => {
    const k = keyOf(u);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchProfile(username) {
  const url = "https://www.xxxfollow.com/" + encodeURIComponent(username);
  let lastErr = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT) });
      if (r.status === 404) return { html: null, status: 404 }; // profile gone: not an error
      if (!r.ok) throw new Error("HTTP " + r.status);
      return { html: await r.text(), status: r.status };
    } catch (e) {
      lastErr = e;
      if (attempt < ATTEMPTS) await sleep(attempt * 1200);
    }
  }
  throw lastErr || new Error("fetch failed");
}

// --- fetch pass -------------------------------------------------------------
// spot-check mode: node scripts/fetch-biolinks.mjs --only name1,name2
// fetches just those profiles, prints what would be stored, writes nothing
const onlyIdx = process.argv.indexOf("--only");
if (onlyIdx > -1) {
  const names = (process.argv[onlyIdx + 1] || "").split(",").map((s) => s.trim()).filter(Boolean);
  for (const name of names) {
    try {
      const res = await fetchProfile(name);
      if (res.status === 404) { console.log(name + " -> 404 (profile gone)"); continue; }
      console.log(name + " -> " + JSON.stringify(extractLinks(res.html), null, 1));
    } catch (e) {
      console.log(name + " -> ERROR " + (e && e.message ? e.message : e));
    }
  }
  process.exit(0);
}

// skip creators already in the sidecar (merge-safe re-runs only fetch what's
// missing); pass --refresh to re-check everyone
const refresh = process.argv.includes("--refresh");
const targets = data.creators
  .map((c) => c.username)
  .filter((u) => typeof u === "string" && u && (refresh || !side[u]));
console.log("creators: " + data.creators.length + " | sidecar entries: " + Object.keys(side).length + " | to fetch now: " + targets.length + (refresh ? " (--refresh)" : ""));

const queue = [...targets];
let done = 0, withLinks = 0, noneFound = 0, grown = 0, gone = 0, failed = 0;
const failures = [];

const workers = Array.from({ length: CONCURRENCY }, async () => {
  while (queue.length) {
    const username = queue.shift();
    try {
      await sleep(250); // gentle pacing: bursts of failures = rate limiting
      const res = await fetchProfile(username);
      if (res.status === 404) {
        if (!side[username]) side[username] = []; // checked: profile gone
        gone++;
      } else {
        const links = extractLinks(res.html);
        const old = Array.isArray(side[username]) ? side[username] : [];
        if (links.length) {
          // union: re-runs never lose an earlier find
          const merged = [...old];
          const seen = new Set(old.map(keyOf));
          for (const u of links) {
            const k = keyOf(u);
            if (!seen.has(k)) { seen.add(k); merged.push(u); }
          }
          if (merged.length > old.length) grown++;
          side[username] = merged;
          withLinks++;
        } else {
          if (!side[username]) side[username] = []; // checked: none on the page
          noneFound++;
        }
      }
    } catch (e) {
      failed++;
      failures.push(username + " (" + (e && e.message ? e.message : e) + ")");
    }
    done++;
    if (done % 50 === 0 || done === targets.length) {
      console.log("  " + done + "/" + targets.length + " | with links: " + withLinks + " | none: " + noneFound + " | grew: " + grown + " | gone: " + gone + " | failed: " + failed);
    }
  }
});
await Promise.all(workers);

// --- write sidecar ----------------------------------------------------------
if (!existsSync("py")) mkdirSync("py");
writeFileSync(SIDE, JSON.stringify(side, null, 1) + "\n");
const totalLinks = Object.values(side).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0);
console.log("\n" + SIDE + ": " + Object.keys(side).length + " entries, " + totalLinks + " links total");

// --- apply into videos.json --------------------------------------------------
let applied = 0;
for (const c of data.creators) {
  const links = side[c.username];
  if (Array.isArray(links) && links.length) {
    const cur = Array.isArray(c.bioLinks) ? c.bioLinks : null;
    if (!cur || JSON.stringify(cur) !== JSON.stringify(links)) {
      c.bioLinks = links;
      applied++;
    }
  } else if (c.bioLinks) {
    delete c.bioLinks; // creator has no links now: field stays absent
    applied++;
  }
}
writeFileSync(VIDEOS_FILE, JSON.stringify(data, null, 2) + "\n");
const withBio = data.creators.filter((c) => Array.isArray(c.bioLinks) && c.bioLinks.length).length;
const bioSet = data.creators.filter((c) => c.bio !== null && c.bio !== undefined).length;
console.log(VIDEOS_FILE + ": updated " + applied + " creators | now " + withBio + "/" + data.creators.length + " have bioLinks | bio text fields written: " + bioSet + " (must stay 0)");

if (failures.length) {
  console.log("\nfailed after " + ATTEMPTS + " attempts (" + failures.length + ") — re-run to retry, sidecar keeps all finds:");
  failures.slice(0, 10).forEach((f) => console.log("  " + f));
  if (failures.length > 10) console.log("  ... and " + (failures.length - 10) + " more");
}
