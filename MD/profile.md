# Creator profile page

Build a creator page at `/profile?u=USERNAME` with a top banner, profile image, name, username
and a 3-column grid of video thumbnails. **Do not show view counts** or any other counts.

## Rules
- Copy the code exactly.
- The **+** badge is look only: no click action, no backend, no database.
- Do not change ads, the feed, `videos.json`, `worker.js` or `vid.js`.
- New files: `profile.html`, `css/features/profile.css`, `js/profile.js`.
- Edited files: `js/features/creator.js`, `sw.js`.

## 1. Create `profile.html` (in the root, next to `index.html`)

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b0b10">
<title>Creator - Shortxx</title>
<meta name="robots" content="noindex">
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="/ntok.css">
<link rel="stylesheet" href="/css/features/profile.css">
<!-- NAV STYLE: paste the sx-nav <style> block from index.html here -->
</head>
<body class="pf-page">
<main class="pf">
  <div class="pf-banner" id="pf-banner">
    <a class="pf-round pf-back" href="/" aria-label="Back">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
    </a>
    <button class="pf-round pf-share" id="pf-share" type="button" aria-label="Share profile">
      <svg width="20" height="20" viewBox="25 25 75 75" fill="#fff"><path d="M66.5 33.5 L94 57 L66.5 81 V67.5 C50 67 39 72.5 31 85 C32.5 62 45 48.5 66.5 47 Z"/></svg>
    </button>
  </div>

  <div class="pf-avatar">
    <span class="pf-water" aria-hidden="true"></span>
    <div class="pf-photo">
      <svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="17.5" r="8.3" fill="#fff"/><circle cx="23" cy="44.2" r="15.6" fill="#fff"/></svg>
      <img id="pf-img" alt="" hidden>
    </div>
    <span class="pf-plus" aria-hidden="true"></span>
  </div>

  <h1 id="pf-name">&nbsp;</h1>
  <p class="pf-user" id="pf-user">&nbsp;</p>

  <div class="pf-tab">
    <span><svg width="14" height="14" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>Videos</span>
  </div>

  <div class="pf-grid" id="pf-grid"></div>
  <p class="pf-empty" id="pf-empty" hidden></p>
</main>

<!-- BOTTOM NAV: paste the <nav ...> from index.html here -->

<script type="module" src="/js/profile.js"></script>
</body>
</html>
```

Then fill the two marked places from `index.html`:
1. **NAV STYLE:** copy the whole `<style>` block that contains `nav.sx-nav`.
2. **BOTTOM NAV:** copy the whole `<nav class="... sx-nav ..."> ... </nav>`. In the copy only,
   change the Home link `href="./index.html"` to `href="/"`.

## 2. Create `css/features/profile.css`

```css
/* Creator profile page */
html, body.pf-page { height: auto; min-height: 100%; margin: 0; overflow-x: hidden; overflow-y: auto; }
body.pf-page { position: static; background: #0b0b10; color: #fff; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.pf { max-width: 480px; margin: 0 auto; padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px)); }

.pf-banner {
  position: relative;
  height: 150px;
  background: radial-gradient(90% 140% at 15% 10%, rgba(255,255,255,.35), transparent 45%),
    linear-gradient(135deg, #ff9a1f, #ff5a3c 35%, #ff2b55 65%, #962fbf);
  background-size: cover;
  background-position: center;
}
.pf-round {
  position: absolute;
  top: calc(14px + env(safe-area-inset-top, 0px));
  width: 36px;
  height: 36px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255,255,255,.25);
  border-radius: 50%;
  background: rgba(0,0,0,.35);
  cursor: pointer;
}
.pf-back { left: 12px; }
.pf-share { right: 12px; }

.pf-avatar { position: relative; width: 100px; height: 100px; margin: -50px auto 0; }
.pf-water { position: absolute; inset: 0; }
.pf-water::before,
.pf-water::after { content: ""; position: absolute; inset: 0; }
.pf-water::before {
  border-radius: 46% 54% 50% 50% / 52% 48% 52% 48%;
  background: conic-gradient(#FEDA75, #FA7E1E, #D62976, #962FBF, #4F5BD5, #D62976, #FEDA75);
  animation: pf-flow 3s linear infinite;
}
.pf-water::after {
  border-radius: 52% 48% 46% 54% / 47% 53% 47% 53%;
  background: conic-gradient(#4F5BD5, transparent 18%, #FA7E1E 35%, transparent 52%, #D62976 70%, transparent 85%, #4F5BD5);
  opacity: .85;
  animation: pf-flow 2s linear infinite reverse;
}
@keyframes pf-flow { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .pf-water::before, .pf-water::after { animation: none; }
}
.pf-photo {
  position: absolute;
  inset: 4px;
  overflow: hidden;
  box-sizing: border-box;
  border: 4px solid #0b0b10;
  border-radius: 50%;
  background: #2a2a2e;
}
.pf-photo svg, .pf-photo img { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; }
.pf-photo img { object-fit: cover; background: #2a2a2e; }
.pf-photo img[hidden] { display: none; }
.pf-plus {
  position: absolute;
  left: 50%;
  bottom: -12px;
  width: 28px;
  height: 28px;
  margin-left: -14px;
  box-sizing: border-box;
  border: 2px solid #0b0b10;
  border-radius: 50%;
  background: #FE2C55;
}
.pf-plus::before, .pf-plus::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: 12px;
  height: 2.5px;
  border-radius: 2px;
  background: #fff;
  transform: translate(-50%, -50%);
}
.pf-plus::after { transform: translate(-50%, -50%) rotate(90deg); }

.pf h1 { margin: 20px 16px 0; font-size: 21px; font-weight: 700; text-align: center; overflow-wrap: anywhere; }
.pf-user { margin: 4px 16px 0; font-size: 14px; color: #9a9aa3; text-align: center; overflow-wrap: anywhere; }
.pf-tab { display: flex; justify-content: center; height: 40px; margin-top: 16px; border-bottom: 1px solid #24242b; }
.pf-tab span { display: flex; align-items: center; gap: 6px; padding: 0 22px; font-size: 13px; font-weight: 700; border-bottom: 2px solid #ff2b55; }
.pf-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; }
.pf-tile { display: block; aspect-ratio: 9 / 14; overflow: hidden; background: #17171d; }
.pf-tile img { display: block; width: 100%; height: 100%; object-fit: cover; }
.pf-empty { margin: 32px 16px; text-align: center; color: #9a9aa3; font-size: 14px; }
```

## 3. Create `js/profile.js`

```js
import { creatorFor } from "../vid.js";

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

init().catch(() => showMessage("Could not load videos. Please try again."));
```

## 4. `js/features/creator.js`: open the page from the feed
Inside `init()`, add this just above `const paint = () => {`.
It needs the `#sx-creator` circle from the earlier circle instructions.

```js
  const circle = document.getElementById("sx-creator");
  if (circle && !circle.dataset.wired) {
    circle.dataset.wired = "1";
    circle.setAttribute("role", "link");
    circle.setAttribute("tabindex", "0");
    circle.setAttribute("aria-label", "Open creator profile");
    circle.style.cursor = "pointer";
    const open = (e) => {
      e.stopPropagation();
      const name = (store.current && store.current.creator) || "";
      if (name) location.href = "/profile?u=" + encodeURIComponent(name);
    };
    circle.addEventListener("click", open);
    circle.addEventListener("keydown", (e) => { if (e.key === "Enter") open(e); });
  }
```

## 5. `sw.js`
Add 1 to the number in the `CACHE` name.

## Data
The page reads `feed.json`. To show a display name or banner for a creator, add `name` or `bannerUrl`
to that creator in `videos.json`; for a photo, fill `avatarUrl`. Without them it shows the username,
the gradient banner and a placeholder.

## Check before finishing
- [ ] Run `npm run build`, then open `/profile?u=` followed by a username from `videos.json`.
- [ ] Banner, photo circle, name, username and thumbnails show. No counts anywhere.
- [ ] The page scrolls and the bottom nav stays in place.
- [ ] Tapping a thumbnail opens the feed on that video.
- [ ] Tapping the circle in the feed opens that creator's page.
- [ ] No console errors.
