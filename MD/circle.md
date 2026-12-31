# Creator circle and always-visible Download

Add a 52px creator photo circle with a glowing border above the Download button,
and make the Download button always visible, like the other side icons.

## Rules
- Copy the code exactly.
- Do not change how the Download button looks or what it does when tapped.
- Do not change the other side icons, ads or links.
- Only edit `index.html`, `css/features/player.css`, `js/features/creator.js` and `sw.js`.
- Do not use the class name `creator-profile`. The script hides it.

## 1. `index.html`
Find `<div class="ntok-chrome sx-rail ...">`. Paste this as its **first child**, right before the Like button:

```html
<div id="sx-creator" role="img" aria-label="Creator">
    <svg viewBox="0 0 46 46" aria-hidden="true">
        <circle cx="23" cy="23" r="23" fill="#2a2a2e"/>
        <circle cx="23" cy="17.5" r="8.3" fill="#fff"/>
        <ellipse cx="23" cy="44.2" rx="15.6" ry="15.6" fill="#fff"/>
    </svg>
    <img id="sx-creator-img" alt="" hidden>
</div>
```

## 2. `index.html`: move the Download button into the rail
Near the bottom of `<body>`, find `<button class="gm-dl" id="gmDl" ...>`.
**Cut** the whole button, up to its closing `</button>`, and paste it right **after** `<div id="sx-creator">...</div>`
(before the Like button). Then delete `style="display:none"` from its opening tag.

There must be only one `id="gmDl"` on the page. Leave the `<svg>` with `gmTop` and both `<style>` and `<script>` blocks where they are.

## 3. `css/features/player.css`
Add at the end of the file:

```css
/* Creator circle above Download */
#sx-creator {
  position: relative;
  flex: none;
  width: 52px;
  height: 52px;
  box-sizing: border-box;
  border-radius: 50%;
  background: linear-gradient(135deg, #FF9A1F, #FF145F);
  box-shadow: 0 0 4px 1px rgba(255, 60, 90, 0.9), 0 0 16px 4px rgba(255, 60, 90, 0.65);
  /* keeps the rail 44px wide */
  margin: 0 -4px;
}
#sx-creator svg,
#sx-creator img {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 48px;
  height: 48px;
  max-width: none;
  box-sizing: border-box;
  border: 1px solid #0b0b10;
  border-radius: 50%;
}
#sx-creator img { object-fit: cover; background: #2a2a2e; }
#sx-creator img[hidden] { display: none; }

/* Download sits in the rail and is always visible */
.sx-rail #gmDl {
  display: flex !important;
  position: relative;
  flex: none;
  transform: none;
}
```

## 4. `js/features/creator.js`
Inside `init()`, add this just above `const paint = () => {`:

```js
  const avatarImg = document.getElementById("sx-creator-img");
  if (avatarImg) {
    avatarImg.addEventListener("load", () => { avatarImg.hidden = false; });
    avatarImg.addEventListener("error", () => { avatarImg.hidden = true; });
  }
```

Then add this inside `paint`, right after `const { current } = store;`:

```js
    if (avatarImg) {
      const src = (current && typeof current.avatarUrl === "string" && current.avatarUrl.trim()) || "";
      if (avatarImg.getAttribute("src") !== src) {
        avatarImg.hidden = true;
        if (src) avatarImg.src = src;
        else avatarImg.removeAttribute("src");
      }
    }
```

## 5. `sw.js`
Add 1 to the number in the `CACHE` name.

## Check before finishing
- [ ] Order from top: creator circle, Download, Like, Share, Sound, Install.
- [ ] Download shows as soon as the page opens and stays when you swipe.
- [ ] Nothing overlaps on a 390px wide screen, also when the Install button is hidden.
- [ ] A creator with a photo shows it filling the circle, not stretched.
- [ ] A creator without a photo shows the placeholder.
- [ ] No console errors.
