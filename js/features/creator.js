import { formatCount } from "../../vid.js";
import { store } from "../store.js";
import { isFollowing, toggleFollow, onFollowChange } from "../lib/taste.js";

/* Live Cams destination opened by the "Join my Livestream" pill beside the
 * @username — same URL as the Live Cams nav icon. Single constant so
 * rotating the link later is a one-line change. */
const LIVE_CAMS_URL = "https://apiguinee.org/4/f903f6acc164d82089a658ba7dd8c3df";

/* js/features/creator.js — guest mode: no profiles, no follow, no captions.
 * Paints like-count + hashtags only. @name is a plain non-clickable span. */

export async function init() {
  const profileBlock = document.querySelector(".creator-profile");
  if (profileBlock) profileBlock.style.display = "none";
  const userNameElement = document.querySelector(".dynamic-username");
  const likeCountEl = document.querySelector(".like-count");
  const hashtagsEl = document.querySelector("[data-hashtags]");

  // Livestream pill: opens Live Cams in a new tab. stopPropagation keeps
  // player tap gestures (pause/like) out.
  const seeMoreBtn = document.getElementById("sx-see-more");
  if (seeMoreBtn && !seeMoreBtn.dataset.wired) {
    seeMoreBtn.dataset.wired = "1";
    seeMoreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      try {
        window.open(LIVE_CAMS_URL, "_blank", "noopener");
      } catch (err) {}
    });
  }

  const avatarImg = document.getElementById("sx-creator-img");
  if (avatarImg) {
    avatarImg.addEventListener("load", () => { avatarImg.hidden = false; });
    avatarImg.addEventListener("error", () => { avatarImg.hidden = true; });
  }

  const circle = document.getElementById("sx-creator");
  if (circle && !circle.dataset.wired) {
    circle.dataset.wired = "1";
    circle.setAttribute("role", "link");
    circle.setAttribute("tabindex", "0");
    circle.setAttribute("aria-label", "Open creator profile");
    circle.style.cursor = "pointer";
    const open = (e) => {
      e.stopPropagation();
      const name = (store.current && store.current.creator) || "";
      if (name) location.href = "/profile?u=" + encodeURIComponent(name);
    };
    circle.addEventListener("click", open);
    circle.addEventListener("keydown", (e) => { if (e.key === "Enter") open(e); });
  }

  // The + badge on the avatar follows the creator
  const badge = document.querySelector("#sx-creator .sx-follow");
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
  onFollowChange(paintFollow);
  if (badge) {
    badge.removeAttribute("aria-hidden");
    badge.setAttribute("role", "button");
    badge.setAttribute("tabindex", "0");
    const follow = (e) => {
      e.stopPropagation(); // do not open the profile
      e.preventDefault();
      if (justFollowed) return; // ignore taps while the tick shows
      const id = store.videoId;
      if (!isFollowing(id)) justFollowed = id;
      toggleFollow(id);
      paintFollow();
      clearTimeout(tickTimer);
      tickTimer = setTimeout(() => { justFollowed = null; paintFollow(); }, 1000);
    };
    badge.addEventListener("click", follow);
    badge.addEventListener("keydown", (e) => { if (e.key === "Enter") follow(e); });
  }

  const paint = () => {
    paintFollow();
    const { current } = store;
    if (avatarImg) {
      const src = (current && typeof current.avatarUrl === "string" && current.avatarUrl.trim()) || "";
      if (avatarImg.getAttribute("src") !== src) {
        avatarImg.hidden = true;
        if (src) avatarImg.src = src;
        else avatarImg.removeAttribute("src");
      }
    }
    if (userNameElement) {
      const name =
        (current && typeof current.creator === "string" && current.creator.trim()) ||
        (typeof store.creator === "string" && store.creator.trim()) ||
        "Shortxx";
      userNameElement.textContent = name;
    }
    const tags =
      current && Array.isArray(current.hashtags)
        ? current.hashtags.filter((t) => typeof t === "string" && t.trim())
        : [];
    if (hashtagsEl) {
      if (tags.length) {
        hashtagsEl.textContent = tags
          .map((t) => (t.trim().startsWith("#") ? t.trim() : "#" + t.trim()))
          .join(" ");
        hashtagsEl.style.display = "-webkit-box";
      } else {
        hashtagsEl.textContent = "";
        hashtagsEl.style.display = "none";
      }
    }
    if (likeCountEl) likeCountEl.textContent = formatCount(current ? current.likes : 0);
  };

  paint();
  window.addEventListener("sx:video-changed", paint);
}
