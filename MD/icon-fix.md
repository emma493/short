# Fix the Share and Download icons

## Rules
- Edit only `js/features/share.js`, the download script in `index.html`, and `sw.js`.
- Do not change Live Cams, other ad links, tracking or the icon design.

## 1. `js/features/share.js`: replace the whole file
```js
/* Share button: shares a link to the current video (/?v=<id>). */
export async function init(ctx) {
  const shareBtn = document.getElementById("share-btn");
  if (!shareBtn) return;

  shareBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const id = ctx.store.videoId;
    if (!id) return ctx.toast("Video is still loading");
    const url = location.origin + "/?v=" + encodeURIComponent(id);

    try {
      if (navigator.share) {
        await navigator.share({ title: "Shortxx", url });
        return;
      }
    } catch (err) {
      if (err.name === "AbortError") return; // user closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(url);
      ctx.toast("Link copied");
    } catch (err) {
      ctx.toast("Couldn't share this video");
    }
  });
}
```

## 2. `index.html`: the `VIDEO DOWNLOAD LOGIC` script
Delete everything from `function hideDownloadButton(){` down to the end of the `root.addEventListener('click', ...)` block. Also delete the `videoThreshold`, `buttonShown` and `videoId` variables above it. Keep `getVideoUrl()` and everything after the click block.

Paste this where the deleted code was:
```js
      // Always visible
      root.style.display = "";

      function say(msg){
        const list = document.querySelector('[role="region"][aria-label^="Notifications"] ol');
        if(!list) return;
        const li = document.createElement("li");
        li.className = "sx-toast";
        li.textContent = msg;
        list.appendChild(li);
        setTimeout(() => li.remove(), 2500);
      }

      let busy = false;
      root.addEventListener("click", async (e) => {
        e.stopPropagation();
        if(busy) return;
        const url = getVideoUrl();
        if(!url || url.includes(".m3u8")) return say("This video can't be downloaded");

        busy = true;
        say("Downloading…");
        try {
          const response = await fetch(url, { mode: "cors" });
          if(!response.ok) throw new Error(response.status);
          const blobUrl = URL.createObjectURL(await response.blob());
          const a = document.createElement("a");
          a.href = blobUrl;
          a.download = `shortxx-video-${Date.now()}.mp4`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
        } catch (err) {
          say("Download failed. Try again.");
        } finally {
          busy = false;
        }
      });
```

## 3. `sw.js`: refresh the cache
Add 1 to the number in `const CACHE = "shortxx-v..."`.

## Check
- Share opens the share sheet on a phone, or shows "Link copied".
- Open the copied link in a private window: the same video plays. Try an older video too.
- The download icon shows as soon as the page opens and stays after swiping.
- Tapping it saves an MP4. If it always fails, the video host is blocking the request: report that instead of changing anything else.
