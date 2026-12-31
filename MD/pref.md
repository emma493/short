# Silent profile: likes and follows shape the feed

For https://github.com/emma493/short. Everything stays in the visitor's browser (localStorage). No database, no API.

## How it works
| The visitor has | From favourite creators | Random |
|---|---|---|
| Liked videos | 4 of every 10 | 6 |
| Followed creators | 6 of every 10 | 4 |
| Both | 6 of every 10 (followed first, then liked) | 4 |
| Neither | 0 | 10 |

The new mix applies from the next time the site is loaded. When a favourite creator has no unwatched videos left, random videos take those places.

## Rules for opencode
- Make only these changes. Keep each file's line endings. No new packages.
- Each **Find** block is exact. If one does not match, stop and report it.

## 1. New files

### `js/lib/taste.js`
```js
// js/lib/taste.js
// Silent profile, kept only in this browser. Likes and follows decide which
// creators get more space in the feed. No server, no database.
import { isSeen } from "./seen.js";

const LIKES = "shortxx_liked"; // { videoId: true }, already written by likes.js
const FOLLOWS = "shortxx_follows"; // { creatorId: true }

const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; }
};

let creators = new Map(); // videoId -> creatorId
export function learn(videos) {
  creators = new Map(videos.map((v) => [v.id, v.creatorId]));
}

export const isFollowing = (videoId) => !!read(FOLLOWS)[creators.get(videoId)];

export function toggleFollow(videoId) {
  const id = creators.get(videoId);
  if (!id) return false;
  const follows = read(FOLLOWS);
  if (follows[id]) delete follows[id];
  else follows[id] = true;
  try { localStorage.setItem(FOLLOWS, JSON.stringify(follows)); } catch (e) {}
  return !!follows[id];
}

// Which of every 10 slots go to favourite creators
const FOLLOW_SLOTS = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0]; // 6 of 10
const LIKE_SLOTS = [1, 0, 0, 1, 0, 1, 0, 0, 1, 0]; // 4 of 10

// One video per creator in turn, so one favourite does not fill every slot
function takeTurns(list) {
  const groups = new Map();
  for (const v of list) {
    const id = creators.get(v.id);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(v);
  }
  const out = [];
  for (let i = 0; out.length < list.length; i++) {
    for (const g of groups.values()) if (g[i]) out.push(g[i]);
  }
  return out;
}

/** Reorders an already shuffled list. Same videos, nothing added or removed. */
export function arrange(list) {
  const follows = read(FOLLOWS);
  const liked = new Set(Object.keys(read(LIKES)).map((id) => creators.get(id)).filter(Boolean));
  const followed = [], likedOnly = [], others = [];
  for (const v of list) {
    const id = creators.get(v.id);
    if (!isSeen(v.id) && follows[id]) followed.push(v);
    else if (!isSeen(v.id) && liked.has(id)) likedOnly.push(v);
    else others.push(v);
  }
  if (!followed.length && !likedOnly.length) return list;

  const a = takeTurns(followed), b = takeTurns(likedOnly);
  const out = [];
  let i = 0, j = 0, k = 0;
  while (out.length < list.length) {
    const slots = i < a.length ? FOLLOW_SLOTS : LIKE_SLOTS;
    const favourite = slots[out.length % 10] && (i < a.length || j < b.length);
    if (favourite) out.push(i < a.length ? a[i++] : b[j++]);
    else if (k < others.length) out.push(others[k++]);
    else out.push(i < a.length ? a[i++] : b[j++]); // only favourites are left
  }
  return out;
}
```

### `liked.html` (project root)
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Liked Videos - Shortxx</title>
<link rel="icon" href="/favicon.ico">
<style>
  body{margin:0;background:#0b0b10;color:#fff;font:600 14px system-ui,sans-serif}
  header{display:flex;align-items:center;gap:12px;padding:16px}
  header a{color:#fff;text-decoration:none;font-size:22px}
  h1{margin:0;font-size:18px}
  #grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:4px;padding:0 4px 24px}
  #grid button{padding:0;border:0;background:#1c1c20;aspect-ratio:9/16;border-radius:8px;overflow:hidden;cursor:pointer}
  #grid img{width:100%;height:100%;object-fit:cover}
  #empty{text-align:center;color:#8b8b94;padding:48px 16px}
</style>
</head>
<body>
<header><a href="/" aria-label="Back to home">&larr;</a><h1>Liked Videos</h1></header>
<div id="grid"></div>
<p id="empty" hidden></p>
<script type="module">
const grid = document.getElementById("grid");
const empty = document.getElementById("empty");
const say = (text) => { empty.textContent = text; empty.hidden = false; };
let ids = [];
try { ids = Object.keys(JSON.parse(localStorage.getItem("shortxx_liked")) || {}).reverse(); } catch (e) {}

try {
  const feed = await (await fetch("/feed.json")).json();
  const byId = new Map(feed.videos.map((v) => [v.id, v]));
  for (const v of ids.map((id) => byId.get(id)).filter(Boolean)) {
    const card = document.createElement("button");
    card.type = "button";
    card.setAttribute("aria-label", v.caption || "Play video");
    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = "";
    img.src = v.poster_url || "";
    card.append(img);
    card.onclick = () => {
      try { sessionStorage.setItem("shortxx_pick", v.id); } catch (e) {}
      location.href = "/";
    };
    grid.append(card);
  }
  if (!grid.children.length) say("No liked videos yet. Double-tap a video to like it.");
} catch (e) {
  say("Could not load your videos. Check your connection and reload.");
}
</script>
</body>
</html>
```

## 2. Edits

### `js/lib/seen.js`

**Find**
```js
export function markSeen(id) {
```
**Replace with**
```js
export const isSeen = (id) => seen.has(id);

export function markSeen(id) {
```

### `vid.js`

**Find**
```js
import { unseenFirst } from "./js/lib/seen.js";
```
**Replace with**
```js
import { unseenFirst } from "./js/lib/seen.js";
import { learn, arrange } from "./js/lib/taste.js";
```

**Find**
```js
    feed.videos = unseenFirst(shuffleArray(feed.videos));
```
**Replace with**
```js
    learn(feed.videos);
    feed.videos = arrange(unseenFirst(shuffleArray(feed.videos)));
```

**Find**
```js
  const scoped = applyPreference(newRaw);
  return shuffleArray([...scoped]);
```
**Replace with**
```js
  return [...applyPreference(newRaw)];
```

**Find**
```js
  return shuffleArray([...applyPreference(list)]);
```
**Replace with**
```js
  return [...applyPreference(list)];
```

**Find**
```js
  fetchedVideos = unseenFirst(shuffleArray([...(base.length ? base : fetchedVideos)]));
```
**Replace with**
```js
  fetchedVideos = arrange(unseenFirst(shuffleArray([...(base.length ? base : fetchedVideos)])));
```

### `js/features/creator.js`

**Find**
```js
import { store } from "../store.js";
```
**Replace with**
```js
import { store } from "../store.js";
import { isFollowing, toggleFollow } from "../lib/taste.js";
```

**Find**
```js
  const paint = () => {
    const { current } = store;
```
**Replace with**
```js
  // The + badge on the avatar follows the creator
  const badge = document.querySelector("#sx-creator .sx-follow");
  const paintFollow = () => {
    if (!badge) return;
    const on = isFollowing(store.videoId);
    badge.classList.toggle("is-following", on);
    badge.setAttribute("aria-pressed", String(on));
    badge.setAttribute("aria-label", on ? "Unfollow creator" : "Follow creator");
  };
  if (badge) {
    badge.removeAttribute("aria-hidden");
    badge.setAttribute("role", "button");
    badge.setAttribute("tabindex", "0");
    const follow = (e) => {
      e.stopPropagation(); // do not open the profile
      e.preventDefault();
      toggleFollow(store.videoId);
      paintFollow();
    };
    badge.addEventListener("click", follow);
    badge.addEventListener("keydown", (e) => { if (e.key === "Enter") follow(e); });
  }

  const paint = () => {
    paintFollow();
    const { current } = store;
```

### `css/features/player.css`

**Find**
```css
.sx-follow::after { transform: translate(-50%, -50%) rotate(90deg); }
```
**Replace with**
```css
.sx-follow::after { transform: translate(-50%, -50%) rotate(90deg); }
.sx-follow { cursor: pointer; z-index: 2; }
/* Following: white badge with a red tick */
.sx-follow.is-following { background: #fff; }
.sx-follow.is-following::before { width: 6px; height: 10px; border: solid #FE2C55; border-width: 0 2.5px 2.5px 0; border-radius: 0; background: none; transform: translate(-50%, -65%) rotate(45deg); }
.sx-follow.is-following::after { display: none; }
```

### `js/lib/side-menu.js`

**Find**
```js
<span>Discover</span></a>' +
```
**Replace with**
```js
<span>Discover</span></a>' +
    '<a class="sidebar-link" href="/liked"><i class="fas fa-heart"></i><span>Liked Videos</span></a>' +
```

### `sw.js`

**Find**
```js
const CACHE = "shortxx-v35";
```
**Replace with**
```js
const CACHE = "shortxx-v36";
```

If `sw.js` is already at v36 or higher, use the next number.

## 3. Test
1. Open the side menu: **Liked Videos** is there.
2. Like a video, open Liked Videos, and tap it: it plays.
3. Tap the **+** on a creator's picture: it becomes a tick. Tap again to undo.
4. Run `localStorage.getItem("shortxx_follows")` in the console: it lists the followed creator.
5. Reload and swipe: that creator's unwatched videos show up early in the feed.
