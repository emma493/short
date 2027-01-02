# Emergency fix: make Shortxx a static site (no Worker code)

## Goal
The Cloudflare Workers daily limit is used up. Turn this project into plain static files so videos load and the site looks and behaves as before. The admin is being removed. The owner has a backup.

## Rules
- **Never push to the current repo** (`emma493/gerbon-mov`). Do step 0 first.
- Work only inside this project folder.
- Do not change the design, links, ad/smartlink/popunder code, app card, or install flow.
- If something does not match this file, stop and ask.

## 0. Disconnect the old repo
```bash
git remote remove origin
git remote -v   # must print nothing
```

## 1. `vid.js`
Load the static feed. In `getFeed()` change:
```js
feedPromise ||= fetch("/api/feed").then((r) => {
```
to:
```js
feedPromise ||= fetch("/feed.json").then((r) => {
```
Stop all server writes. Replace the whole `api()` function with this (callers stay as they are):
```js
async function api() {
  /* static site: there is no server to write to */
}
```
In `resolveCountry()`, delete only the first entry in `racers`, the async block that fetches `/api/country`. Keep the other lookups and fallbacks.

Then search all front-end JS and HTML for `/api/`, including `js/main.js` and `tracking.js`. Remove any remaining request to it without breaking the code around it (keep existing fallbacks).

Likes must still toggle and stay saved in the browser.

## 2. Remove visit and install tracking
Remove these tags from `index.html`, `404.html` and any other page:
```html
<script defer src="/visit.js"></script>
<script defer src="/install-track.js"></script>
```
Keep `tracking.js` unless nothing uses it.

## 3. `sw.js`
- Where requests containing `"/api/"` are skipped by the cache, add `url.includes("/feed.json") ||` so the video list is always fresh.
- Raise the `CACHE` version by one.
- Check that every file in the `SHELL` list still exists. Remove missing ones, or the service worker will fail to install.
- Remove the `/vidadmins` check.

## 4. Replace `wrangler.toml` with
```toml
name = "shortxx-live"
compatibility_date = "2026-10-23"
workers_dev = false
preview_urls = false

[build]
command = "npm run build"

[assets]
directory = "."
not_found_handling = "404-page"
```
There must be no `main`, `binding`, `run_worker_first`, `ratelimits`, `vars` or `triggers`.
The worker is named `shortxx-live` (renamed three times on 2027-01-01:
`gerbon-movies` → `short` → `shortxx` → `shortxx-live`); `shortxx.live` is
attached to it. Keep that name — renaming or recreating the worker means the
domain has to be re-attached by hand, and the site is down until it is.

## 5. Replace `package.json` with
```json
{
  "name": "shortxx",
  "private": true,
  "scripts": {
    "build": "node scripts/build-feed.mjs"
  }
}
```
Delete `package-lock.json`.

## 6. `.assetsignore` must contain
```
node_modules
.git
.gitignore
.assetsignore
.wrangler
wrangler.toml
package.json
scripts
videos.json
.dev.vars
*.md
```
`feed.json` must NOT be listed here. It can stay in `.gitignore`, because the build creates it.

## 7. Delete
- Folders: `admin/`, `vidadmins/`, `worker/`, `db/`, `test/`, `node_modules/`, and `sec/`, `Turso/`, `backup/`, `.localtest/` if present
- Files: `worker.js`, `visit.js`, `install-track.js`, `.dev.vars`, all `*.zip`, all `*.py`, all `*.md` (including this one, at the very end)
- In `scripts/`, everything except `build-feed.mjs`
- `files/` only if no page, script or manifest points to it

Keep `videos.json`, `app.html`, `404.html`, `_headers`, `_redirects`, images, icons, `css/`, `js/`, `manifest.json`, `sitemap.xml`, `robots.txt` and the other front-end scripts.

## 8. Google Analytics (only if the owner gives a real `G-` ID)
Skip this step otherwise. Add to the `<head>` of `index.html`:
```html
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-XXXXXXXXXX');
</script>
```
Add the same to `app.html` with `gtag('config', 'G-XXXXXXXXXX', { send_page_view: false });`, plus this before `</body>`:
```html
<script>
  document.querySelector('[data-install]')?.addEventListener('click', function () {
    gtag('event', 'download_app_click');
  }, true);
</script>
```
If `_headers` has a Content-Security-Policy, allow the Google Analytics domains.

## 9. Test
```bash
npm run build          # must create feed.json
npx wrangler dev
```
Check in the browser:
- Videos load and swiping works
- Like, share, sound, search and menus work
- `/app` and the app card between scrolls work
- No console errors and no requests to `/api/`

## 10. Commit, then STOP
This starts a clean history so the deleted files are not in the new repo.
```bash
rm -rf .git
git init -b main
git add .
git status     # no .dev.vars, keys or tokens
git commit -m "Static Shortxx site"
```
Do not push. Ask the owner for the new repo URL. After they give it:
```bash
git remote add origin <NEW_REPO_URL>
git push -u origin main
```
