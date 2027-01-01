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
