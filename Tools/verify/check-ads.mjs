import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]+$/, "") + "/";
import { readFileSync } from "node:fs";
const root = ROOT + "";
const index = readFileSync(root + "index.html", "utf8");
const page = readFileSync(root + "profile.html", "utf8");

const navStart = index.indexOf('<nav class="ntok-chrome sx-nav');
const navEnd = index.indexOf("</nav>", navStart);
const navHtml = index.slice(navStart, navEnd);

const inNav = (navHtml.match(/apiguinee\.org/g) || []).length;
const inProfile = (page.match(/apiguinee\.org/g) || []).length;
const inIndexAll = (index.match(/apiguinee\.org/g) || []).length;

console.log("index nav only:", inNav, "| profile.html:", inProfile, "| index.html total:", inIndexAll);
console.log("RESULT:", inNav === inProfile ? "PASS - profile nav copy preserves every feed-nav ad link" : "FAIL - counts differ");
