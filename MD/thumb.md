# thumb.md: open thumbnails as a scoped video feed

## Goal
Tapping a thumbnail on `/profile?u=NAME` or a video card on `/discover` must play **that video**, and swiping must stay inside that creator's (or that section's) videos, like TikTok. A back button returns to the grid.

Today both link to `/`, so the visitor lands on the normal Home feed and the next swipe is random.

## Rules
- Reuse the existing player and swipe code. Do not build a second player.
- The normal Home feed (no `u` or `list` parameter) must behave exactly as before.
- Do not touch ads, tracking, `videos.json` or `worker.js`.

## URLs
- Creator: `/?u=<username>&v=<videoId>`
- Discover: `/?list=discover&v=<videoId>` (ids saved in `sessionStorage.sx_list`)

The tapped video plays first, the ones after it follow in grid order, then the ones before it.

## 1. `vid.js`: scope the pool

Add near `let feedPromise = null;`, but keep `SCOPE` at module top level. It must be read before `main.js` edits the URL.

```js
const SCOPE = (() => {
  try {
    const p = new URLSearchParams(location.search);
    const user = (p.get("u") || "").trim();
    const list = p.get("list");
    if (!user && !list) return null;
    return { user, list, videoId: p.get("v") };
  } catch (e) { return null; }
})();

let scoped = false;
export function isScoped() { return scoped; }

/* Returns the videos for this scope, tapped one first, or null. */
function scopeVideos(feed) {
  if (!SCOPE) return null;
  let out = [];
  if (SCOPE.user) {
    // Same naming rule as js/profile.js
    const names = new Map((feed.creators || []).map((c) => [c.id, c.username]));
    out = feed.videos.filter((v) => (names.get(v.creatorId) || creatorFor(v.id)) === SCOPE.user);
  } else {
    let ids = [];
    try { ids = JSON.parse(sessionStorage.getItem("sx_list")) || []; } catch (e) {}
    const byId = new Map(feed.videos.map((v) => [v.id, v]));
    out = ids.map((id) => byId.get(id)).filter(Boolean);
  }
  if (!out.length) return null;
  const i = out.findIndex((v) => v.id === SCOPE.videoId);
  return i > 0 ? [...out.slice(i), ...out.slice(0, i)] : out;
}
```

In `getFeed()`, replace the body of the `.then((feed) => { ... })` that follows `r.json()`:

```js
  }).then((feed) => {
    const own = scopeVideos(feed);
    scoped = !!own;
    if (own) {
      feed.videos = own;
      return feed;
    }
    feed.videos = unseenFirst(shuffleArray(feed.videos));
    // Resume video (set before opening /app) must be in the first page.
    try {
      const i = feed.videos.findIndex((v) => v.id === sessionStorage.getItem("shortxx_pick"));
      if (i > 0) feed.videos.unshift(...feed.videos.splice(i, 1));
    } catch (e) {}
    return feed;
  }).catch((e) => { feedPromise = null; throw e; });
```

In `fetchRawPage()`, load the whole scoped list in one page (the current cap is 48):

```js
const lim = scoped ? feed.videos.length : Math.min(Math.max(size || 1, 1), MAX_PAGE_SIZE);
```

In `loadVideosFromFirestore()`:

```js
fetchedVideos = scoped ? [...rawVideos] : applyFeedOrder(rawVideos);
```

and change `if (pick) {` in the "grid pick" block to `if (pick && !scoped) {`.

At the top of `reshuffleLivePool()`, so a full cycle keeps the same order:

```js
if (scoped) return;
```

## 2. `js/profile.js`: real links

In `tile(video)`, replace `a.href = "/";` with:

```js
a.href = "/?u=" + encodeURIComponent(wanted) + "&v=" + encodeURIComponent(video.id);
```

Delete the `click` listener that sets `shortxx_pick`, and its comment.

## 3. `js/discover-ui.js`: real links

In `showVideos`, replace `a.href = "/";` and the click listener with:

```js
a.href = "/?list=discover&v=" + encodeURIComponent(v.id);
a.addEventListener("click", () => {
  try { sessionStorage.setItem("sx_list", JSON.stringify(list.map((x) => x.id))); } catch (e) {}
});
```

**Check first:** in commit `c869b54`, nothing outside tests calls `DiscoverUI.showVideos`. Find what fills the Discover cards on the live site. If that code is not in this repo, stop and tell me. Do not invent a new recommendation system.

## 4. `js/main.js`: keep the URL and add a back button

In the `?v=` deep-link block, change the condition so scoped URLs survive a refresh:

```js
if (deepVideoId && !params.has("u") && !params.has("list")) {
```

Add after that `try/catch`:

```js
const q = new URLSearchParams(location.search);
if (q.has("u") || q.has("list")) {
  const user = q.get("u");
  const back = document.createElement("button");
  back.type = "button";
  back.textContent = user ? "‹ @" + user : "‹ Discover";
  back.style.cssText = "position:fixed;left:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:60;padding:8px 14px;border:0;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font-weight:700";
  back.addEventListener("click", () => {
    if (document.referrer.startsWith(location.origin) && history.length > 1) history.back();
    else location.href = user ? "/profile?u=" + encodeURIComponent(user) : "/discover";
  });
  document.body.appendChild(back);
}
```

## 5. `js/features/app-gate.js`: no redirect while scoped

Add `isScoped` to the import from `../../vid.js`, then add as the first line of `init()`:

```js
if (isScoped()) return;
```

## 6. `sw.js`
Bump `CACHE` from `shortxx-v35` to `shortxx-v36` so visitors get the new files.

## Test before finishing
1. `/profile?u=edgesofreality` has 6 videos. Tap the third: it plays first, and swiping shows only that creator.
2. Back returns to the grid.
3. Refresh on the player: still the same creator.
4. A Discover card plays the tapped video and stays within that section.
5. `/` still shuffles, and the app gate still works there.
6. The back button does not cover other header controls on a narrow phone screen.
