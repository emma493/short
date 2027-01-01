# TikTok-style follow tick

Feed avatar: `+` → red tick for 1 second → badge disappears. Apply `follow-fix.md` first, so people can unfollow from the profile.

## Rules
- Edit only `js/features/creator.js`, `css/features/player.css` and `sw.js`.
- Keep the existing `+` and tick styles.

## 1. `js/features/creator.js`
Replace the `paintFollow` function with:
```js
  let justFollowed = null; // video whose tick is still showing
  let tickTimer = 0;
  const paintFollow = () => {
    if (!badge) return;
    const on = isFollowing(store.videoId);
    badge.classList.toggle("is-following", on);
    badge.classList.toggle("is-gone", on && store.videoId !== justFollowed);
    badge.setAttribute("aria-pressed", String(on));
    badge.setAttribute("aria-label", on ? "Unfollow creator" : "Follow creator");
  };
```
Inside `follow`, replace these two lines:
```js
      toggleFollow(store.videoId);
      paintFollow();
```
with:
```js
      if (justFollowed) return; // ignore taps while the tick shows
      const id = store.videoId;
      if (!isFollowing(id)) justFollowed = id;
      toggleFollow(id);
      paintFollow();
      clearTimeout(tickTimer);
      tickTimer = setTimeout(() => { justFollowed = null; paintFollow(); }, 1000);
```

## 2. `css/features/player.css`: paste at the end
```css
.sx-follow { transition: opacity .25s ease, transform .25s ease, visibility .25s; }
.sx-follow.is-gone { opacity: 0; visibility: hidden; transform: scale(.3); pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .sx-follow { transition: none; } }
```

## 3. `sw.js`
Add 1 to the number in `CACHE`.

## Check
- Tap `+`: a red tick on white shows for about a second, then disappears.
- Swipe to another video by that creator: no badge.
- A creator you don't follow still shows `+`.
- Unfollow on the profile and return: `+` is back.
