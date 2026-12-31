# Task: make search and recommendations work on /discover

## Problem
`/discover` shows 9 grey placeholders forever. `js/discover-ui.js` only draws the
screen: it sends `discover:ready` and `discover:search` events and waits for other
code to answer. That code does not exist yet.

## Rules
- Make only the two changes below. Do not edit `js/discover-ui.js`, `vid.js`,
  the CSS, or any ad links.
- Copy the code exactly. No new libraries.

## Step 1: create `js/discover.js`

```js
/* Discover page logic: loads /feed.json and answers the events sent by
 * discover-ui.js. Must be loaded BEFORE discover-ui.js. */
import { creatorFor } from "../vid.js";
import { unseenFirst } from "./lib/seen.js";

const MAX_VIDEOS = 60;
const MAX_TAGS = 20;

// Lower case, no accents, so "publico" also finds "Público".
const norm = (s) =>
  String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

let dataPromise = null;
let latest = 0; // ignores answers to searches the user has already replaced

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function prepare(feed) {
  const byId = new Map((feed.creators || []).map((c) => [c.id, c]));
  const creators = new Map(); // username -> creator card
  const tagCounts = new Map(); // "#tag" -> number of videos

  const videos = (feed.videos || []).filter((v) => v.direct_url).map((v) => {
    const c = byId.get(v.creatorId) || {};
    // Same naming rule as the feed and the profile page.
    const username = c.username || creatorFor(v.id);
    if (!creators.has(username)) {
      creators.set(username, {
        username, name: c.name || username, avatar: c.avatarUrl || "",
        count: 0, key: norm(username + " " + (c.name || "")),
      });
    }
    creators.get(username).count++;

    const tags = [...new Set((v.hashtags || [])
      .filter((t) => typeof t === "string")
      .map((t) => "#" + t.trim().replace(/^#+/, "").toLowerCase())
      .filter((t) => t.length > 1))];
    tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));

    return {
      id: v.id,
      title: v.caption || "",
      creator: username,
      thumbnail: v.poster_url || "",
      titleKey: norm(v.caption),
      tagKey: norm(tags.join(" ")),
    };
  });

  return {
    videos,
    recommended: unseenFirst(shuffle([...videos])),
    creators: [...creators.values()].sort((a, b) => b.count - a.count),
    tags: [...tagCounts].sort((a, b) => b[1] - a[1]).map(([t]) => t),
  };
}

function loadData() {
  dataPromise ||= fetch("/feed.json")
    .then((r) => {
      if (!r.ok) throw new Error("feed " + r.status);
      return r.json();
    })
    .then(prepare)
    .catch((e) => {
      dataPromise = null; // lets "Try again" fetch again
      throw e;
    });
  return dataPromise;
}

function search(data, query, filter) {
  const ui = window.DiscoverUI;
  const q = norm(query).trim();
  // Every word typed must match somewhere.
  const words = q.split(/\s+/).filter(Boolean);
  const has = (text) => words.every((w) => text.includes(w));
  const bare = words.map((w) => w.replace(/^#+/, "")).filter(Boolean);
  const hasTag = (text) => bare.every((w) => text.includes(w));

  let videos = [];
  let creators = [];
  let tags = [];

  if (filter === "all" || filter === "videos") {
    videos = !words.length ? data.recommended : data.videos.filter((v) =>
      q.startsWith("#")
        ? hasTag(v.tagKey)
        : has(v.titleKey + " " + norm(v.creator) + " " + v.tagKey));
  }
  if (filter === "creators" || (filter === "all" && !q.startsWith("#"))) {
    creators = data.creators.filter((c) => has(c.key));
  }
  if (filter === "hashtags" || filter === "tags" || filter === "all") {
    tags = data.tags.filter((t) => hasTag(norm(t)));
  }
  // Hashtags / Tags: once something is typed or a chip is tapped, show the videos.
  if ((filter === "hashtags" || filter === "tags") && words.length) {
    videos = data.videos.filter((v) => hasTag(v.tagKey));
  }

  ui.showCreators(creators.slice(0, filter === "creators" ? 50 : 5));
  ui.showTags(tags.slice(0, MAX_TAGS));
  ui.showVideos(videos.slice(0, MAX_VIDEOS), words.length ? "Results" : "Recommended for you");
  ui.showEmpty(!videos.length && !creators.length && !tags.length);
}

async function run(query = "", filter = "all") {
  const ticket = ++latest;
  try {
    const data = await loadData();
    if (ticket !== latest) return;
    window.DiscoverUI.showError(false);
    search(data, query, filter);
  } catch (e) {
    console.warn("[shortxx] discover failed", e);
    if (ticket !== latest) return;
    window.DiscoverUI.showCreators([]);
    window.DiscoverUI.showTags([]);
    window.DiscoverUI.showEmpty(false);
    window.DiscoverUI.showError(true);
  }
}

document.addEventListener("discover:ready", () => run());
document.addEventListener("discover:search", (e) => run(e.detail.query, e.detail.filter));
```

## Step 2: load it in `discover.html`

Find:

```html
<script type="module" src="/js/discover-ui.js"></script>
```

Replace with (the order matters, `discover.js` must come first):

```html
<script type="module" src="/js/discover.js"></script>
<script type="module" src="/js/discover-ui.js"></script>
```

## Step 3: test locally

```bash
npm run build      # creates feed.json from videos.json
npx wrangler dev   # open the printed address + /discover
```

`npm run build` also runs the SEO build, so check `git status` afterwards and
do not commit changes you did not intend.

## Done when
- [ ] Placeholders are replaced by videos, creators and popular hashtags.
- [ ] Searching a caption word, a creator name or `#hashtag` shows matches.
- [ ] Tapping a hashtag chip shows its videos.
- [ ] Nonsense text shows "No results".
- [ ] The Creators filter lists creators, and each opens its profile.
- [ ] Tapping a video opens the home page. Check that it starts on that video.
- [ ] No errors in the browser console.

## Notes
- "Tags" and "Hashtags" behave the same, because the video data only has hashtags.
- Results are capped at 60 videos.
- `Tools/testing/test-discover.py` expects the placeholders to stay on screen, so
  that check may need updating.
