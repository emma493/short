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
