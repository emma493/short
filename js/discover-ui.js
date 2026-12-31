/* Discover page: UI only. Search and recommendations are NOT done here.
 * The logic code listens for events and calls window.DiscoverUI. */
import { attachMenuClone } from "./lib/side-menu.js";

const $ = (id) => document.getElementById(id);
const input = $("dc-q");
const clearBtn = $("dc-clear");
let filter = "all";
let timer;
let retryHandler = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function image(src) {
  const img = el("img");
  img.alt = "";
  img.loading = "lazy";
  img.addEventListener("error", () => img.remove());
  img.src = src;
  return img;
}

// Tells the logic code what the user is searching for.
function emit() {
  clearTimeout(timer);
  document.dispatchEvent(new CustomEvent("discover:search", {
    detail: { query: input.value.trim(), filter },
  }));
}

function setQuery(value) {
  input.value = value;
  clearBtn.hidden = !value;
  emit();
}

window.DiscoverUI = {
  // [{ id, title, creator, thumbnail }]
  showVideos(list, heading = "Recommended for you") {
    $("dc-videos-title").textContent = heading;
    $("dc-videos").replaceChildren(...list.map((v) => {
      const a = el("a", "dc-tile");
      a.href = "/?list=discover&v=" + encodeURIComponent(v.id);
      if (v.thumbnail) a.append(image(v.thumbnail));
      const info = el("span");
      info.append(el("i", "", v.title || "Video"), el("small", "", v.creator ? "@" + v.creator : ""));
      a.append(info);
      a.addEventListener("click", () => {
        try { sessionStorage.setItem("sx_list", JSON.stringify(list.map((x) => x.id))); } catch (e) {}
      });
      return a;
    }));
    $("dc-videos-box").hidden = !list.length;
  },
  // [{ username, name, avatar }]
  showCreators(list) {
    $("dc-creators").replaceChildren(...list.map((c) => {
      const a = el("a", "dc-creator");
      a.href = "/profile?u=" + encodeURIComponent(c.username);
      const face = el("span", "dc-face");
      if (c.avatar) face.append(image(c.avatar));
      const info = el("span");
      info.append(el("b", "", c.name || c.username), el("small", "", "@" + c.username));
      a.append(face, info);
      return a;
    }));
    $("dc-creators-box").hidden = !list.length;
  },
  // ["#tag", ...]
  showTags(list) {
    $("dc-tags").replaceChildren(...list.map((tag) => {
      const b = el("button", "dc-chip", tag);
      b.type = "button";
      b.addEventListener("click", () => setQuery(tag));
      return b;
    }));
    $("dc-tags-box").hidden = !list.length;
  },
  showEmpty(isEmpty) {
    $("dc-empty").hidden = !isEmpty;
  },
  showLoading() {
    $("dc-videos-box").hidden = false;
    $("dc-videos").replaceChildren(...Array.from({ length: 9 }, () => el("div", "dc-tile dc-skeleton")));
  },
  // Error state: hides the section and shows the message + Try again button.
  // Retry re-runs the current search (calls onRetry when given, otherwise
  // re-dispatches the search event after bringing the skeletons back).
  showError(isError, onRetry) {
    retryHandler = typeof onRetry === "function" ? onRetry : null;
    $("dc-error").hidden = !isError;
    if (isError) $("dc-videos-box").hidden = true;
  },
};

input.addEventListener("input", () => {
  clearBtn.hidden = !input.value;
  clearTimeout(timer);
  timer = setTimeout(emit, 250);
});
$("dc-form").addEventListener("submit", (e) => {
  e.preventDefault();
  input.blur();
  emit();
});
clearBtn.addEventListener("click", () => {
  setQuery("");
  input.focus();
});
// Try again: hide the error, bring the skeletons back and re-run the search.
$("dc-retry").addEventListener("click", () => {
  $("dc-error").hidden = true;
  if (retryHandler) retryHandler();
  else {
    window.DiscoverUI.showLoading();
    emit();
  }
});

$("dc-filters").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-filter]");
  if (!chip) return;
  filter = chip.dataset.filter;
  $("dc-filters").querySelectorAll("[data-filter]").forEach((c) =>
    c.setAttribute("aria-pressed", String(c === chip)));
  emit();
});

// "More" in the bottom nav opens the same side menu as the feed.
const moreBtn = $("more-btn");
if (moreBtn) {
  let menu;
  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    menu = menu || attachMenuClone(document.body);
    menu.open();
  });
}

window.DiscoverUI.showLoading();
document.dispatchEvent(new CustomEvent("discover:ready"));
