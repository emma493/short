# Side icons: lower position and better spacing

Move the side icon column down, just above the bottom nav, with wider, even gaps (like TikTok).

## Rules
- Copy the code exactly.
- Do not change the icons, the bottom nav, the creator name or any script logic.
- Only edit `css/features/player.css` and `sw.js`.

## 1. `css/features/player.css`
Add at the **end** of the file, after all other side icon and creator circle rules:

```css
/* Side column: sits just above the bottom nav, evenly spaced */
.ntok-chrome.sx-rail {
  gap: 18px !important;
  /* !important overrides the inline "bottom" style on the rail */
  bottom: calc(92px + env(safe-area-inset-bottom, 0px)) !important;
}
/* room for the + badge, so the gap under the circle matches the others */
.sx-rail #sx-creator { margin-bottom: 12px !important; }
```

## 2. `sw.js`
Add 1 to the number in the `CACHE` name.

## Check before finishing
- [ ] The Download button (`#gmDl`) is inside the `.sx-rail` column. If it is not, stop and say so.
- [ ] Install sits just above the bottom nav and does not overlap it.
- [ ] The gaps from the creator circle down to Install look even.
- [ ] On a 390 x 640 screen, the creator circle does not overlap the search icon.
