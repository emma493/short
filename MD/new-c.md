# Creator circle: flowing water ring and + badge

This updates the creator circle that is already on the page. It removes the glow,
adds a moving multi-colour water ring and a TikTok-style **+** badge.

## Rules
- Copy the code exactly.
- The **+** is look only: no click action, no backend, no database.
- Do not change the Download button, the other side icons, `creator.js`, ads or links.
- Only edit `index.html`, `css/features/player.css` and `sw.js`.
- Replace the old code. Do not add a second copy.

## 1. `index.html`
Replace the whole `<div id="sx-creator" ...> ... </div>` with:

```html
<div id="sx-creator" role="img" aria-label="Creator">
    <span class="sx-water" aria-hidden="true"></span>
    <svg viewBox="0 0 46 46" aria-hidden="true">
        <circle cx="23" cy="23" r="23" fill="#2a2a2e"/>
        <circle cx="23" cy="17.5" r="8.3" fill="#fff"/>
        <ellipse cx="23" cy="44.2" rx="15.6" ry="15.6" fill="#fff"/>
    </svg>
    <img id="sx-creator-img" alt="" hidden>
    <span class="sx-follow" aria-hidden="true"></span>
</div>
```

## 2. `css/features/player.css`
Find the comment `/* Creator circle above Download */`. Replace everything from that comment
up to, but not including, the comment `/* Download sits in the rail and is always visible */`
with the code below.

```css
/* Creator circle above Download */
#sx-creator {
  position: relative;
  flex: none;
  width: 52px;
  height: 52px;
  /* 44px rail width; the extra space below is for the + badge */
  margin: 0 -4px 8px;
}
/* Flowing water ring: two soft-cornered layers turning against each other */
.sx-water { position: absolute; inset: 0; }
.sx-water::before,
.sx-water::after {
  content: "";
  position: absolute;
  inset: 0;
  will-change: transform;
}
.sx-water::before {
  border-radius: 46% 54% 50% 50% / 52% 48% 52% 48%;
  background: conic-gradient(#FEDA75, #FA7E1E, #D62976, #962FBF, #4F5BD5, #D62976, #FEDA75);
  animation: sx-flow 3s linear infinite;
}
.sx-water::after {
  border-radius: 52% 48% 46% 54% / 47% 53% 47% 53%;
  background: conic-gradient(#4F5BD5, transparent 18%, #FA7E1E 35%, transparent 52%, #D62976 70%, transparent 85%, #4F5BD5);
  opacity: 0.85;
  animation: sx-flow 2s linear infinite reverse;
}
@keyframes sx-flow { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .sx-water::before,
  .sx-water::after { animation: none; }
}

#sx-creator svg,
#sx-creator img {
  position: absolute;
  top: 2.5px;
  left: 2.5px;
  width: 47px;
  height: 47px;
  max-width: none;
  box-sizing: border-box;
  border: 2.5px solid #0b0b10;
  border-radius: 50%;
}
#sx-creator img { object-fit: cover; background: #2a2a2e; }
#sx-creator img[hidden] { display: none; }

/* Follow badge (look only) */
.sx-follow {
  position: absolute;
  left: 50%;
  bottom: -12px;
  width: 24px;
  height: 24px;
  margin-left: -12px;
  box-sizing: border-box;
  border: 2px solid #0b0b10;
  border-radius: 50%;
  background: #FE2C55;
}
.sx-follow::before,
.sx-follow::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: 10px;
  height: 2.5px;
  border-radius: 2px;
  background: #fff;
  transform: translate(-50%, -50%);
}
.sx-follow::after { transform: translate(-50%, -50%) rotate(90deg); }
```

## 3. `sw.js`
Add 1 to the number in the `CACHE` name.

## Check before finishing
- [ ] The ring colours flow around the circle without stopping, with a soft ripple and no glow.
- [ ] The photo and the + badge stay still.
- [ ] A red + badge sits on the bottom edge of the circle and does not cover the Download icon.
- [ ] A creator photo still fills the circle.
- [ ] There is only one `id="sx-creator"` on the page.
