/* js/features/social-bar.js — Social bar persistent injection.
 *
 * Ensures a social bar script is always present on the page:
 *  - Injected on initial load
 *  - Re-injected on every scroll (old one removed first)
 *  - Re-injected on any click (covers social bar interaction)
 *  - Re-injected every REFRESH_MS (old removed first = fresh impression)
 *  - Refresh skipped while the tab is hidden; catches up on visibility return
 *  - Never allows duplicates — old script is removed before new one added
 *
 * URL matches the static tag in index.html.
 */

const SOCIAL_BAR_SRC = "https://carwheelcn.com/14/c241dcbbb0bcef0e5803d5e38badf525";
const REFRESH_MS = 30000; // timed swap: remove old script, inject new one

let currentSocialBar = null;
let scrollTicking = false;
let lastInjectAt = 0;

function removeSocialBar() {
  // Remove the tracked social bar element
  if (currentSocialBar && currentSocialBar.parentNode) {
    try { currentSocialBar.parentNode.removeChild(currentSocialBar); } catch (e) {}
  }
  currentSocialBar = null;
  // Remove any lingering social bar scripts to prevent duplicates
  document.querySelectorAll('script[src*="carwheelcn.com"]').forEach((s) => {
    try { s.remove(); } catch (e) {}
  });
}

function injectSocialBar() {
  removeSocialBar();
  const s = document.createElement("script");
  s.src = SOCIAL_BAR_SRC + "?t=" + Date.now();
  s.setAttribute("data-cfasync", "false");
  s.async = true;
  s.onerror = () => {
    // Retry after 1 second if load failed
    setTimeout(() => {
      if (!document.querySelector('script[src*="carwheelcn.com"]')) {
        injectSocialBar();
      }
    }, 1000);
  };
  document.head.appendChild(s);
  currentSocialBar = s;
  lastInjectAt = Date.now();
  return s;
}

// On every scroll: remove old social bar (if not clicked) and inject new one
window.addEventListener("scroll", () => {
  if (!scrollTicking) {
    window.requestAnimationFrame(() => {
      injectSocialBar();
      scrollTicking = false;
    });
    scrollTicking = true;
  }
}, { passive: true });

// On any click: inject a new social bar (covers social bar interaction)
document.addEventListener("click", () => {
  injectSocialBar();
}, { passive: true });

// Timed refresh: swap the bar for a fresh one every REFRESH_MS — the endpoint
// sends no-cache, so each swap is a real network request (new impression).
// Skipped while the tab is hidden: invisible refreshes earn nothing.
setInterval(() => {
  if (document.hidden) return;
  injectSocialBar();
}, REFRESH_MS);

// Tab became visible again: if the bar went stale while hidden, swap it now.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (Date.now() - lastInjectAt >= REFRESH_MS) injectSocialBar();
});

// Initial load
injectSocialBar();

export async function init(ctx) {
  // Self-starting on module load; nothing else to wire.
  return;
}
