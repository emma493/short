// js/lib/taste.js
// Silent profile, kept only in this browser. Likes and follows decide which
// creators get more space in the feed. No server, no database.
import { isSeen } from "./seen.js";

const LIKES = "shortxx_liked"; // { videoId: true }, already written by likes.js
const FOLLOWS = "shortxx_follows"; // { creatorId: true }

const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; }
};

let creators = new Map(); // videoId -> creatorId
export function learn(videos) {
  creators = new Map(videos.map((v) => [v.id, v.creatorId]));
}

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

// Which of every 10 slots go to favourite creators
const FOLLOW_SLOTS = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0]; // 6 of 10
const LIKE_SLOTS = [1, 0, 0, 1, 0, 1, 0, 0, 1, 0]; // 4 of 10

// One video per creator in turn, so one favourite does not fill every slot
function takeTurns(list) {
  const groups = new Map();
  for (const v of list) {
    const id = creators.get(v.id);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(v);
  }
  const out = [];
  for (let i = 0; out.length < list.length; i++) {
    for (const g of groups.values()) if (g[i]) out.push(g[i]);
  }
  return out;
}

/** Reorders an already shuffled list. Same videos, nothing added or removed. */
export function arrange(list) {
  const follows = read(FOLLOWS);
  const liked = new Set(Object.keys(read(LIKES)).map((id) => creators.get(id)).filter(Boolean));
  const followed = [], likedOnly = [], others = [];
  for (const v of list) {
    const id = creators.get(v.id);
    if (!isSeen(v.id) && follows[id]) followed.push(v);
    else if (!isSeen(v.id) && liked.has(id)) likedOnly.push(v);
    else others.push(v);
  }
  if (!followed.length && !likedOnly.length) return list;

  const a = takeTurns(followed), b = takeTurns(likedOnly);
  const out = [];
  let i = 0, j = 0, k = 0;
  while (out.length < list.length) {
    const slots = i < a.length ? FOLLOW_SLOTS : LIKE_SLOTS;
    const favourite = slots[out.length % 10] && (i < a.length || j < b.length);
    if (favourite) out.push(i < a.length ? a[i++] : b[j++]);
    else if (k < others.length) out.push(others[k++]);
    else out.push(i < a.length ? a[i++] : b[j++]); // only favourites are left
  }
  return out;
}
