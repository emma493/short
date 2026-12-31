# Discover page (front end only)

Add a Discover page at `/discover`, make the search icon on the feed open it, and add
**Discover** to the side menu.

## Rules
- Copy the code exactly.
- **UI only.** Do not write search or recommendation logic yet. Do not change `vid.js`, `worker.js`, `videos.json` or ads.
- No view counts.
- New files: `discover.html`, `css/features/discover-page.css`, `js/discover-ui.js`.
- Edited files: `index.html`, `js/lib/side-menu.js`, `sw.js`.
- Leave the old `css/features/discover.css` alone; this page does not use it.

## 1. Create `discover.html` (in the root)

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b0b10">
<title>Discover - Shortxx</title>
<meta name="robots" content="noindex">
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="/ntok.css">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
<link rel="stylesheet" href="/css/features/menu.css">
<link rel="stylesheet" href="/css/features/discover-page.css">
<!-- NAV STYLE: paste the sx-nav <style> block from index.html here -->
</head>
<body class="dc-page">
<main class="dc">
  <header class="dc-head">
    <div class="dc-title">
      <a class="dc-back" href="/" aria-label="Back">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
      </a>
      <h1>Discover</h1>
    </div>

    <form class="dc-search" id="dc-form" role="search">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
      <input id="dc-q" type="search" placeholder="Creators, titles, #hashtags, tags" aria-label="Search videos" autocomplete="off" enterkeyhint="search">
      <button id="dc-clear" type="button" aria-label="Clear search" hidden>&times;</button>
    </form>

    <div class="dc-chips" id="dc-filters">
      <button type="button" class="dc-chip" data-filter="all" aria-pressed="true">All</button>
      <button type="button" class="dc-chip" data-filter="videos" aria-pressed="false">Videos</button>
      <button type="button" class="dc-chip" data-filter="creators" aria-pressed="false">Creators</button>
      <button type="button" class="dc-chip" data-filter="hashtags" aria-pressed="false">Hashtags</button>
      <button type="button" class="dc-chip" data-filter="tags" aria-pressed="false">Tags</button>
    </div>
  </header>

  <section id="dc-tags-box" hidden>
    <h2>Popular hashtags</h2>
    <div class="dc-chips" id="dc-tags"></div>
  </section>

  <section id="dc-creators-box" hidden>
    <h2>Creators</h2>
    <div id="dc-creators"></div>
  </section>

  <section id="dc-videos-box">
    <h2 id="dc-videos-title">Recommended for you</h2>
    <div class="dc-grid" id="dc-videos" aria-live="polite"></div>
  </section>

  <p class="dc-empty" id="dc-empty" hidden>No results. Try another word or #hashtag.</p>
</main>

<!-- BOTTOM NAV: paste the <nav ...> from index.html here -->

<script type="module" src="/js/discover-ui.js"></script>
</body>
</html>
```

Then fill the two marked places from `index.html`:
1. **NAV STYLE:** copy the whole `<style>` block that contains `nav.sx-nav`.
2. **BOTTOM NAV:** copy the whole `<nav class="... sx-nav ..."> ... </nav>`. In the copy only,
   change `href="./index.html"` to `href="/"` and delete `aria-current="page"`.

## 2. Create `css/features/discover-page.css`

```css
/* Discover page */
html, body.dc-page { height: auto; min-height: 100%; margin: 0; overflow-x: hidden; overflow-y: auto; }
body.dc-page { position: static; background: #0b0b10; color: #fff; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.dc { max-width: 480px; margin: 0 auto; padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px)); }
.dc [hidden] { display: none !important; }

.dc-head { position: sticky; top: 0; z-index: 10; padding: calc(12px + env(safe-area-inset-top, 0px)) 0 10px; background: #0b0b10; }
.dc-title { display: flex; align-items: center; gap: 12px; padding: 0 12px; }
.dc-title h1 { margin: 0; font-size: 21px; font-weight: 700; }
.dc-back { width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; box-sizing: border-box; border: 1px solid rgba(255,255,255,.22); border-radius: 50%; background: rgba(255,255,255,.13); }

.dc-search { display: flex; align-items: center; gap: 8px; height: 46px; margin: 12px 12px 10px; padding: 0 8px 0 14px; border: 1px solid rgba(255,255,255,.18); border-radius: 999px; background: rgba(255,255,255,.1); color: #9a9aa3; }
.dc-search:focus-within { border-color: #ff2b55; box-shadow: 0 0 0 3px rgba(255,43,85,.22); }
.dc-search svg { flex: none; }
.dc-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: #fff; font: inherit; font-size: 16px; }
.dc-search input::-webkit-search-cancel-button { display: none; }
.dc-search button { width: 30px; height: 30px; padding: 0; border: 0; border-radius: 50%; background: rgba(255,255,255,.14); color: #fff; font-size: 20px; line-height: 1; cursor: pointer; }

.dc-chips { display: flex; gap: 8px; overflow-x: auto; padding: 0 12px; scrollbar-width: none; }
.dc-chips::-webkit-scrollbar { display: none; }
.dc-chip { flex: none; height: 34px; padding: 0 16px; border: 1px solid rgba(255,255,255,.18); border-radius: 999px; background: rgba(255,255,255,.1); color: #fff; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.dc-chip[aria-pressed="true"] { border-color: transparent; background: linear-gradient(135deg, #ff9a1f, #ff2b55 65%, #d4136f); }
.dc h2 { margin: 14px 12px 10px; font-size: 15px; font-weight: 700; }

.dc-creator { display: flex; align-items: center; gap: 12px; padding: 8px 12px; color: #fff; text-decoration: none; }
.dc-face { flex: none; width: 46px; height: 46px; border-radius: 50%; box-sizing: border-box; border: 2px solid transparent; background: linear-gradient(#2a2a2e, #2a2a2e) padding-box, linear-gradient(to top right, #FEDA75, #FA7E1E, #D62976, #962FBF) border-box; overflow: hidden; }
.dc-face img { display: block; width: 100%; height: 100%; object-fit: cover; }
.dc-creator b { display: block; font-size: 14px; }
.dc-creator small { display: block; font-size: 12px; color: #9a9aa3; }

.dc-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; }
.dc-tile { position: relative; display: block; aspect-ratio: 9 / 14; overflow: hidden; background: #17171d; color: #fff; text-decoration: none; }
.dc-tile img { display: block; width: 100%; height: 100%; object-fit: cover; }
.dc-tile span { position: absolute; left: 0; right: 0; bottom: 0; padding: 20px 6px 6px; background: linear-gradient(transparent, rgba(0,0,0,.85)); font-size: 11px; font-weight: 600; line-height: 1.3; }
.dc-tile span i { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-style: normal; }
.dc-tile span small { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: #c9c9d1; font-size: 10px; }
.dc-skeleton { animation: dc-pulse 1.2s ease-in-out infinite alternate; }
@keyframes dc-pulse { to { background: #24242c; } }
@media (prefers-reduced-motion: reduce) { .dc-skeleton { animation: none; } }
.dc-empty { margin: 40px 16px; text-align: center; color: #9a9aa3; font-size: 14px; }
```

## 3. Create `js/discover-ui.js`

```js
/* Discover page: UI only. Search and recommendations are NOT done here.
 * The logic code listens for events and calls window.DiscoverUI. */
import { attachMenuClone } from "./lib/side-menu.js";

const $ = (id) => document.getElementById(id);
const input = $("dc-q");
const clearBtn = $("dc-clear");
let filter = "all";
let timer;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function image(src) {
  const img = el("img");
  img.alt = "";
  img.loading = "lazy";
  img.addEventListener("error", () => img.remove());
  img.src = src;
  return img;
}

// Tells the logic code what the user is searching for.
function emit() {
  clearTimeout(timer);
  document.dispatchEvent(new CustomEvent("discover:search", {
    detail: { query: input.value.trim(), filter },
  }));
}

function setQuery(value) {
  input.value = value;
  clearBtn.hidden = !value;
  emit();
}

window.DiscoverUI = {
  // [{ id, title, creator, thumbnail }]
  showVideos(list, heading = "Recommended for you") {
    $("dc-videos-title").textContent = heading;
    $("dc-videos").replaceChildren(...list.map((v) => {
      const a = el("a", "dc-tile");
      a.href = "/";
      if (v.thumbnail) a.append(image(v.thumbnail));
      const info = el("span");
      info.append(el("i", "", v.title || "Video"), el("small", "", v.creator ? "@" + v.creator : ""));
      a.append(info);
      a.addEventListener("click", () => {
        try { sessionStorage.setItem("shortxx_pick", v.id); } catch (e) {}
      });
      return a;
    }));
    $("dc-videos-box").hidden = !list.length;
  },
  // [{ username, name, avatar }]
  showCreators(list) {
    $("dc-creators").replaceChildren(...list.map((c) => {
      const a = el("a", "dc-creator");
      a.href = "/profile?u=" + encodeURIComponent(c.username);
      const face = el("span", "dc-face");
      if (c.avatar) face.append(image(c.avatar));
      const info = el("span");
      info.append(el("b", "", c.name || c.username), el("small", "", "@" + c.username));
      a.append(face, info);
      return a;
    }));
    $("dc-creators-box").hidden = !list.length;
  },
  // ["#tag", ...]
  showTags(list) {
    $("dc-tags").replaceChildren(...list.map((tag) => {
      const b = el("button", "dc-chip", tag);
      b.type = "button";
      b.addEventListener("click", () => setQuery(tag));
      return b;
    }));
    $("dc-tags-box").hidden = !list.length;
  },
  showEmpty(isEmpty) {
    $("dc-empty").hidden = !isEmpty;
  },
  showLoading() {
    $("dc-videos-box").hidden = false;
    $("dc-videos").replaceChildren(...Array.from({ length: 9 }, () => el("div", "dc-tile dc-skeleton")));
  },
};

input.addEventListener("input", () => {
  clearBtn.hidden = !input.value;
  clearTimeout(timer);
  timer = setTimeout(emit, 250);
});
$("dc-form").addEventListener("submit", (e) => {
  e.preventDefault();
  input.blur();
  emit();
});
clearBtn.addEventListener("click", () => {
  setQuery("");
  input.focus();
});
$("dc-filters").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-filter]");
  if (!chip) return;
  filter = chip.dataset.filter;
  $("dc-filters").querySelectorAll("[data-filter]").forEach((c) =>
    c.setAttribute("aria-pressed", String(c === chip)));
  emit();
});

// "More" in the bottom nav opens the same side menu as the feed.
const moreBtn = $("more-btn");
if (moreBtn) {
  let menu;
  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    menu = menu || attachMenuClone(document.body);
    menu.open();
  });
}

window.DiscoverUI.showLoading();
document.dispatchEvent(new CustomEvent("discover:ready"));
```

## 4. `index.html`: turn on the search icon
Replace the whole `<button class="search-btn ..." aria-label="Search"> ... </button>` with:

```html
<a href="/discover" class="search-btn p-3 -m-1 inline-flex items-center justify-center min-h-11 min-w-11" aria-label="Search">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="8"></circle>
        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
</a>
```

In the `<style>` block marked `Search button fade effect`, change
`--icon-color: rgba(255, 255, 255, 0.3);` to `--icon-color: #fff;` and delete the `.search-btn:hover` rule.

## 5. `js/lib/side-menu.js`: add Discover to the menu
In `getMenuHTML()`, add this line right after the **Home** button line:

```js
    '<a class="sidebar-link" href="/discover"><i class="fas fa-compass"></i><span>Discover</span></a>' +
```

## 6. `js/profile.js` (only if the creator page exists)
So that **More** also opens the menu there, add at the top:

```js
import { attachMenuClone } from "./lib/side-menu.js";
```

and at the end:

```js
const moreBtn = $("more-btn");
if (moreBtn) {
  let menu;
  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    menu = menu || attachMenuClone(document.body);
    menu.open();
  });
}
```

In `profile.html`, add these inside `<head>`, before `profile.css`:

```html
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
<link rel="stylesheet" href="/css/features/menu.css">
```

## 7. `sw.js`
Add 1 to the number in the `CACHE` name.

## Check before finishing
- [ ] The search icon is bright white and opens `/discover`.
- [ ] Discover shows the search box, filter chips and grey placeholder tiles.
- [ ] **More** on the feed and on Discover opens the side menu, with Discover in it.
- [ ] Typing shows the clear (x) button.
- [ ] No console errors.

## For the logic (later, not part of this task)
Until this is written, the grid stays as grey placeholders.
- Listen on `document` for `discover:ready` (load recommendations) and `discover:search`
  (`detail.query`, `detail.filter`: all, videos, creators, hashtags, tags). Load your script
  **before** `discover-ui.js` so it does not miss `discover:ready`.
- Show results with `DiscoverUI.showVideos(list, heading)`, `showCreators(list)`,
  `showTags(list)`, `showEmpty(true/false)` and `showLoading()`.
- Search should cover creator name, username, video title (`caption`), `hashtags` and tags (`category`).
