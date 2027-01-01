import { store } from "../store.js";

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