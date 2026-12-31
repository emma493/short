// read-only probe: does xxxfollow expose a profile avatar per username?
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const usernames = ["anniemartinezz", "katerina-23", "missfrogg", "zukyxyakihiro89"];

async function probe(name) {
  const url = "https://www.xxxfollow.com/" + name;
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    console.log("\n== " + name + " -> " + r.status + " (" + t.length + " bytes)");
    if (r.status !== 200) return;
    const og = t.match(/property="og:image"\s+content="([^"]+)"/);
    console.log("  og:image:", og ? og[1] : "none");
    const ogType = t.match(/property="og:type"\s+content="([^"]+)"/);
    console.log("  og:type:", ogType ? ogType[1] : "none");
    // any image that looks like an avatar
    const imgs = [...t.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    const avatarish = imgs.filter((u) => /avatar|profile|user|account/i.test(u));
    console.log("  img tags:", imgs.length, "| avatar-ish:", avatarish.length);
    avatarish.slice(0, 5).forEach((u) => console.log("    ", u));
    // json-ld or embedded json with avatar
    const j = t.match(/"avatar[^"]*"\s*:\s*"([^"]+)"/i);
    console.log("  json avatar field:", j ? j[1] : "none");
    // first few img srcs for context
    imgs.slice(0, 6).forEach((u) => console.log("    img:", u));
  } catch (e) {
    console.log("\n== " + name + " ERR " + e.name + " " + e.message);
  }
}

for (const u of usernames) await probe(u);
