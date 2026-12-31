// read-only: which Cloudflare accounts does the current wrangler OAuth token see?
import { readFileSync } from "node:fs";

const txt = readFileSync("C:/Users/USER/AppData/Roaming/xdg.config/.wrangler/config/default.toml", "utf8");
const m = txt.match(/oauth_token\s*=\s*"([^"]+)"/);
if (!m) { console.log("no oauth token found"); process.exit(1); }

const res = await fetch("https://api.cloudflare.com/client/v4/accounts", {
  headers: { Authorization: "Bearer " + m[1] },
});
const j = await res.json();
if (!j.success) { console.log("error", JSON.stringify(j.errors)); process.exit(1); }
for (const a of j.result) console.log(a.id, "|", a.name);
