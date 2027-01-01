import { creatorFor } from "../vid.js";
import { attachMenuClone } from "./lib/side-menu.js";
import { isFollowingCreator, toggleCreator, onFollowChange } from "./lib/taste.js";

const $ = (id) => document.getElementById(id);
const wanted = (new URLSearchParams(location.search).get("u") || "").trim();

let creatorId = null;

function paintFollow() {
  const btn = $("pf-follow");
  if (!creatorId) { btn.hidden = true; return; }
  const on = isFollowingCreator(creatorId);
  btn.hidden = false;
  btn.textContent = on ? "Following" : "Follow";
  btn.setAttribute("aria-pressed", String(on));
}

$("pf-follow").addEventListener("click", () => {
  toggleCreator(creatorId);
  paintFollow();
});
onFollowChange(paintFollow);

if (window !== window.top) {
  document.documentElement.classList.add("sx-in-panel");
  const closePanel = () => parent.postMessage("sx-close-profile", location.origin);

  document.querySelector(".pf-back")?.addEventListener("click", (e) => {
    e.preventDefault();
    closePanel();
  });

  let x = 0, y = 0;
  addEventListener("touchstart", (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  addEventListener("touchend", (e) => {
    const mx = e.changedTouches[0].clientX - x;
    const my = e.changedTouches[0].clientY - y;
    if (mx > 80 && mx > Math.abs(my) * 1.5) closePanel();
  }, { passive: true });
}

function showMessage(text) {
  $("pf-empty").textContent = text;
  $("pf-empty").hidden = false;
}

function tile(video) {
  const a = document.createElement("a");
  a.className = "pf-tile";
  a.href = "/?u=" + encodeURIComponent(wanted) + "&v=" + encodeURIComponent(video.id);
  if (window !== window.top) a.target = "_top"; // play in the main page, not in the panel
  a.setAttribute("aria-label", video.caption || "Play video");
  if (video.poster_url) {
    const img = document.createElement("img");
    img.src = video.poster_url;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => img.remove());
    a.appendChild(img);
  }
  return a;
}

async function init() {
  const res = await fetch("/feed.json");
  if (!res.ok) throw new Error("feed " + res.status);
  const feed = await res.json();

  const creators = new Map((feed.creators || []).map((c) => [c.id, c]));
  // Same naming rule as the feed: linked creator, else the stable pseudonym.
  const nameOf = (v) => (creators.get(v.creatorId) || {}).username || creatorFor(v.id);
  const videos = (feed.videos || []).filter((v) => nameOf(v) === wanted);
  const creator = (feed.creators || []).find((c) => c.username === wanted) || {};

  if (!wanted || !videos.length) {
    $("pf-name").textContent = "Creator not found";
    return showMessage("No videos to show.");
  }

  const name = creator.name || wanted;
  document.title = name + " - Shortxx";
  $("pf-name").textContent = name;
  $("pf-user").textContent = "@" + wanted;

  if (creator.avatarUrl) {
    const img = $("pf-img");
    img.addEventListener("load", () => { img.hidden = false; });
    img.src = creator.avatarUrl;
  }
  if (creator.bannerUrl) {
    $("pf-banner").style.backgroundImage = "url(" + JSON.stringify(creator.bannerUrl) + ")";
  }

  const owned = videos.find((v) => creators.has(v.creatorId));
  creatorId = owned ? owned.creatorId : null;
  paintFollow();
  $("pf-grid").append(...videos.map(tile));
}

$("pf-share").addEventListener("click", async () => {
  try {
    if (navigator.share) await navigator.share({ title: document.title, url: location.href });
    else await navigator.clipboard.writeText(location.href);
  } catch (e) {}
});

// Loading flow: spinner while feed.json is read, one automatic retry with a
// short pause, then a manual "Try again" button. The spinner hides as soon as
// init() finishes (tiles, empty state or error message all count as "done").
let autoRetries = 0;

async function load() {
  $("pf-retry").hidden = true;
  $("pf-empty").hidden = true;
  $("pf-loader").hidden = false;
  try {
    await init();
    $("pf-loader").hidden = true;
  } catch (e) {
    if (autoRetries < 1) {
      autoRetries += 1;
      await new Promise((r) => setTimeout(r, 1200));
      return load();
    }
    $("pf-loader").hidden = true;
    showMessage("Could not load videos. Please try again.");
    $("pf-retry").hidden = false;
  }
}

$("pf-retry").addEventListener("click", () => { autoRetries = 0; load(); });

load();

const moreBtn = $("more-btn");
if (moreBtn) {
  let menu;
  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    menu = menu || attachMenuClone(document.body);
    menu.open();
  });
}
