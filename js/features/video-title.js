import { store } from "../store.js";

/* js/features/video-title.js — paints the current video's title (caption)
 * into the overlay, directly above the @username line. Title lives in the
 * feed data as `caption`; the player publishes it via store.current on every
 * "sx:video-changed", so this only has to repaint on that event. */

let titleEl = null;

function paint() {
  if (!titleEl) titleEl = document.querySelector("[data-video-title]");
  if (!titleEl) return;

  const current = store.current;
  const caption =
    current && typeof current.caption === "string" ? current.caption.trim() : "";

  if (caption) {
    titleEl.textContent = caption; // textContent: never markup, no injection
    titleEl.style.display = "-webkit-box";
  } else {
    titleEl.textContent = "";
    titleEl.style.display = "none";
  }
}

export async function init() {
  paint();
  window.addEventListener("sx:video-changed", paint);
}
