# Follow state updates everywhere

The feed saves follows, but the profile never reads them. Its `+` (`.pf-plus`) is only decoration, so it always looks unfollowed.

## Rules
- Edit only `js/lib/taste.js`, `js/features/creator.js`, `js/profile.js`, `profile.html` and `sw.js`.
- Keep the `shortxx_follows` key so existing follows stay.

## 1. `js/lib/taste.js`: one source and one signal
Replace `isFollowing` and `toggleFollow` with:
```js
export const isFollowingCreator = (id) => !!read(FOLLOWS)[id];
export const isFollowing = (videoId) => isFollowingCreator(creators.get(videoId));

export function toggleCreator(id) {
  if (!id) return false;
  const follows = read(FOLLOWS);
  if (follows[id]) delete follows[id];
  else follows[id] = true;
  try { localStorage.setItem(FOLLOWS, JSON.stringify(follows)); } catch (e) {}
  window.dispatchEvent(new Event("sx:follow-changed"));
  return !!follows[id];
}
export const toggleFollow = (videoId) => toggleCreator(creators.get(videoId));

// Runs fn after a change in this page, in the profile panel or in another tab
export function onFollowChange(fn) {
  addEventListener("sx:follow-changed", fn);
  addEventListener("storage", (e) => { if (e.key === FOLLOWS) fn(); });
  addEventListener("pageshow", fn); // returning with Back
}
```

## 2. `js/features/creator.js`: repaint the feed badge
Change the import to:
```js
import { isFollowing, toggleFollow, onFollowChange } from "../lib/taste.js";
```
Add directly after the `paintFollow` function:
```js
  onFollowChange(paintFollow);
```

## 3. `profile.html`: add the button
Delete `<span class="pf-plus" aria-hidden="true"></span>`.

Add directly after `<p class="pf-user" id="pf-user">&nbsp;</p>`:
```html
  <button class="pf-follow" id="pf-follow" type="button" aria-pressed="false" hidden>Follow</button>
```
Add just before `</head>`:
```html
<style>
  .pf-follow{display:block;margin:12px auto;min-width:140px;padding:10px 24px;border-radius:30px;
    border:1px solid #ff8a6a;background:linear-gradient(145deg,#ff7a45,#e8193c);color:#fff;font-weight:700;cursor:pointer}
  .pf-follow[aria-pressed="true"]{background:#232326;border-color:#3a3a3f}
  .pf-follow[hidden]{display:none}
</style>
```

## 4. `js/profile.js`: connect the button
Add to the imports:
```js
import { isFollowingCreator, toggleCreator, onFollowChange } from "./lib/taste.js";
```
Add below `const wanted = ...`:
```js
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
```
Inside `init()`, add just before `$("pf-grid").append(...)`:
```js
  const owned = videos.find((v) => creators.has(v.creatorId));
  creatorId = owned ? owned.creatorId : null;
  paintFollow();
```

## 5. `sw.js`
Add 1 to the number in `CACHE`.

## Check
- Follow in the feed, swipe to the profile: it says **Following**.
- Tap it to unfollow, swipe back: the badge shows unfollowed.
- Repeat from the full profile page and return with Back.
- Another video by the same creator shows the same state.
