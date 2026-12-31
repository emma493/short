import { creatorFor } from "../vid.js";
import { attachMenuClone } from "./lib/side-menu.js";

const $ = (id) => document.getElementById(id);
const wanted = (new URLSearchParams(location.search).get("u") || "").trim();

function showMessage(text) {
  $("pf-empty").textContent = text;
  $("pf-empty").hidden = false;
}

function tile(video) {
  const a = document.createElement("a");
  a.className = "pf-tile";
  a.href = "/";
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
  // The feed already starts on the video saved under "shortxx_pick".
  a.addEventListener("click", () => {
    try { sessionStorage.setItem("shortxx_pick", video.id); } catch (e) {}
  });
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
