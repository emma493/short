# Profile swipe hint

After the swipe-up tutorial closes, the current video drags a little from right to left, then returns. It plays once per visitor. Apply `swipe.md` first.

## Rules
- Do not change the swipe-up tutorial's design or timing, ads or tracking.

## 1. `js/features/guide.js`: announce when the tutorial closes
Inside `dismiss`, add after `markSeen();`:
```js
    window.dispatchEvent(new Event("sx:tutorial-done"));
```

## 2. New file `js/features/swipe-hint.js`
```js
const FLAG = "sxSeenProfileHint";
const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };

export async function init() {
  const video = document.getElementById("main-video");
  if (!video || !video.animate || window !== window.top || read(FLAG)) return;

  let scheduled = false;

  function play() {
    if (read(FLAG) || document.hidden) return;
    try { localStorage.setItem(FLAG, "true"); } catch (e) {}

    const label = document.createElement("div");
    label.className = "sx-swipe-hint";
    label.textContent = "← Swipe for profile";
    document.body.appendChild(label);

    let anim = null;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      anim = video.animate(
        [
          { transform: "translateX(0)" },
          { transform: "translateX(-22%)", offset: 0.4 },
          { transform: "translateX(-22%)", offset: 0.6 },
          { transform: "translateX(0)" },
        ],
        { duration: 1400, easing: "ease-in-out", iterations: 2 }
      );
    }

    const stop = () => {
      anim?.cancel();
      label.remove();
      removeEventListener("touchstart", stop);
      removeEventListener("pointerdown", stop);
    };
    addEventListener("touchstart", stop, { passive: true });
    addEventListener("pointerdown", stop);
    setTimeout(stop, 2900);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(play, 1500); // let the first swipe-up finish
  }

  // New visitors: after the tutorial. Returning visitors: once the feed is ready.
  addEventListener("sx:tutorial-done", schedule);
  addEventListener("sx:videos-ready", () => {
    if (read("hasSeenSwipeTutorial")) schedule();
  });
}
```

## 3. Register it
- `js/main.js`: add `"swipe-hint",` to `FEATURES`, right after `"guide",`.
- `sw.js`: add `"/js/features/swipe-hint.js",` to the precache list and add 1 to the number in `CACHE`.

## 4. `css/features/guide.css`: paste at the end
```css
.sx-swipe-hint {
  position: fixed; top: 50%; right: 16px; transform: translateY(-50%);
  padding: 10px 16px; border-radius: 30px; z-index: 1000; pointer-events: none;
  background: linear-gradient(145deg, #ff7a45, #e8193c);
  color: #fff; font-weight: 700; font-size: 14px;
}
```

## Check
- Clear site data, reload, and let the swipe-up tutorial close: the video nudges left twice and returns.
- Touching the screen stops the hint at once.
- Reload: the hint does not show again.
