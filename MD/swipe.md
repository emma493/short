# Swipe to the creator's profile (TikTok style)

Drag the video from right to left: the profile follows the finger. Back, or a left-to-right swipe, closes it.

## Rules
- Do not change `js/features/swipe.js`, ad scripts, tracking or the avatar tap.

## 1. New file `js/features/profile-swipe.js`
```js
import { store } from "./../lib/store.js";

export async function init() {
  const feed = document.querySelector(".snap-feed");
  if (!feed || window !== window.top) return;

  let panel = null, start = null, dx = 0, dragging = false, isOpen = false, wasPlaying = false;
  const video = document.getElementById("main-video");

  const slide = (x, animate) => {
    panel.style.transition = animate ? "transform .25s ease" : "none";
    panel.style.transform = `translateX(${x})`;
  };

  function create(name) {
    panel = document.createElement("iframe");
    panel.className = "sx-profile-panel";
    panel.title = "Creator profile";
    panel.src = "/profile?u=" + encodeURIComponent(name); // set before append
    document.body.appendChild(panel);
    slide("100%", false);
  }

  function discard() {
    const old = panel;
    panel = null;
    if (!old) return;
    old.style.transition = "transform .25s ease";
    old.style.transform = "translateX(100%)";
    setTimeout(() => old.remove(), 260);
  }

  feed.addEventListener("touchstart", (e) => {
    start = null;
    if (isOpen || e.touches.length !== 1) return;
    if (e.target.closest('button, a, input, [role="button"], [role="slider"]')) return;
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY };
    dx = 0;
    dragging = false;
  }, { passive: true });

  feed.addEventListener("touchmove", (e) => {
    if (!start) return;
    const t = e.touches[0];
    dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (!dragging) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      const name = store.current && store.current.creator;
      if (!name || dx > 0 || Math.abs(dx) < Math.abs(dy) * 1.5) { start = null; return; }
      dragging = true;
      create(name);
    }
    slide(`${Math.max(0, innerWidth + dx)}px`, false);
  }, { passive: true });

  function end(e) {
    if (!start || !dragging) { start = null; return; }
    start = null;
    if (e.type === "touchend" && -dx > innerWidth * 0.33) {
      isOpen = true;
      slide("0", true);
      wasPlaying = !!video && !video.paused;
      if (wasPlaying) video.pause();
      history.pushState({ sxProfile: true }, "");
    } else {
      discard();
    }
  }
  feed.addEventListener("touchend", end);
  feed.addEventListener("touchcancel", end);

  addEventListener("popstate", () => {
    if (!isOpen) return;
    isOpen = false;
    discard();
    if (wasPlaying) video.play().catch(() => {});
  });

  addEventListener("message", (e) => {
    if (e.origin === location.origin && e.data === "sx-close-profile" && isOpen) history.back();
  });
}
```

## 2. Register it
- `js/main.js`: add `"profile-swipe",` to the `FEATURES` array, after `"creator",`.
- `sw.js`: add `"/js/features/profile-swipe.js",` to the precache list and add 1 to the number in `CACHE`.

## 3. `css/features/menu.css`: paste at the end
```css
.snap-feed { touch-action: pan-y; }
.sx-profile-panel {
  position: fixed; inset: 0; width: 100%; height: 100%;
  border: 0; background: #000; z-index: 2147483000;
}
.sx-in-panel nav.sx-nav { display: none; }
```

## 4. `js/profile.js`: paste after the imports (or at the top)
```js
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
```
Then, inside `tile(video)`, add after the `a.href = ...` line:
```js
  if (window !== window.top) a.target = "_top"; // play in the main page, not in the panel
```

## Check on a real phone
- Swiping up and down through videos works as before.
- A right-to-left drag pulls the profile in. A short drag snaps back.
- The back arrow, phone Back and a left-to-right swipe each return to the same video.
- Tapping a video on the profile opens it full page.
- If the panel stays blank, report the browser console error.
