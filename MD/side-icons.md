# Side icons redesign

Restyle the four side icons under Download (Like, Share, Sound, Install) as glass circles.

## Rules
- Copy the code exactly. Do not change sizes, colours, paths or spacing.
- Do not change the Download button's look (`.gm-*` styles and its markup).
- Do not change popunder, ads, share links or download logic.
- Keep all `id`, `class` and `data-*` names shown here. The scripts depend on them.
- Only edit `index.html`, `css/features/player.css`, `js/features/mute.js` and `sw.js`.

## Target
Top to bottom: Download (unchanged), Like (orange to pink heart), Share (curved arrow), Sound (speaker), Install (three squares and a plus).
Circles are 41px, label 7px below, 15px between buttons, labels 11px bold.

## 1. `index.html`: replace the icon rail
Find the `<div class="ntok-chrome absolute right-2.5 flex flex-col ...">` that holds the Like, Share, Sound and Install buttons.
Replace that whole `<div>`, up to its closing `</div>`, with:

```html
<div class="ntok-chrome sx-rail absolute right-2.5 flex flex-col items-center pointer-events-auto" style="bottom: calc(var(--overlay-rail-bottom) + env(safe-area-inset-bottom, 0px));">
    <button aria-label="Like" aria-pressed="false" class="like-btn action-btn sx-side">
        <span class="sx-circle">
            <svg viewBox="0 0 123 123" aria-hidden="true"  class="like-heart">
                <defs>
                    <linearGradient id="sxHeart" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stop-color="#FF9A1F"/>
                        <stop offset="1" stop-color="#FF145F"/>
                    </linearGradient>
                </defs>
                <path fill="url(#sxHeart)" transform="translate(26.7 28.3) scale(2.9)" d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
        </span>
        <span class="sx-label like-count">0</span>
    </button>
    <button id="share-btn" type="button" aria-label="Share" class="action-btn sx-side">
        <span class="sx-circle">
            <svg viewBox="0 0 123 123" aria-hidden="true">
                <path fill="#fff" d="M66.5 33.5 L94 57 L66.5 81 V67.5 C50 67 39 72.5 31 85 C32.5 62 45 48.5 66.5 47 Z"/>
            </svg>
        </span>
        <span class="sx-label">Share</span>
    </button>
    <button id="sx-rail-mute" type="button" data-rail-mute aria-label="Unmute" aria-pressed="false" class="mute-btn action-btn sx-side">
        <span class="sx-circle">
            <svg viewBox="0 0 123 123" aria-hidden="true">
                <path fill="#fff" d="M34 50 H45 L61.5 34.5 Q66 31.5 66 37 V86 Q66 91.5 61.5 88.5 L45 74 H34 Q32 74 32 72 V52 Q32 50 34 50 Z"/>
                <g fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round">
                    <path class="sx-waves" d="M74 51 C80.5 57 80.5 67 74 73.5"/>
                    <path class="sx-waves" d="M84 40 C97.5 52 97.5 72 84 83.5"/>
                    <path class="sx-x" d="M76 52 L94 72 M94 52 L76 72"/>
                </g>
            </svg>
        </span>
        <span class="sx-label">Sound</span>
    </button>
    <button id="sx-rail-install" type="button" aria-label="Install app" class="action-btn sx-side">
        <span class="sx-circle">
            <svg viewBox="0 0 123 123" aria-hidden="true">
                <g fill="#fff">
                    <rect x="32" y="32" width="26" height="26" rx="6.5"/>
                    <rect x="66" y="32" width="26" height="26" rx="6.5"/>
                    <rect x="32" y="66" width="26" height="26" rx="6.5"/>
                </g>
                <path d="M67 79 H93 M80 66 V92" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
            </svg>
        </span>
        <span class="sx-label">Install</span>
    </button>
</div>
```

Leave the next `ntok-chrome` div (creator name and hashtags) as it is.

## 2. `css/features/player.css`: replace the old rail styles
Delete **both** copies of the block that starts with `/* Rail mute + install buttons below Share` (including the `.sx-rail-mute-icon`, `.sx-rail-install-icon` and `:focus-visible` rules). Then add this at the end of the file:

```css
/* Side icons: glass circles */
.ntok-chrome.sx-rail { gap: 15px; }
.sx-side {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  width: 44px;
  padding: 0;
  border: 0;
  background: none;
  -webkit-tap-highlight-color: transparent;
}
.sx-circle {
  position: relative;
  flex: none;
  width: 41px;
  height: 41px;
  box-sizing: border-box;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.13);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
}
/* -1px cancels the border, so the drawing covers the full 41px circle */
.sx-circle svg {
  position: absolute;
  top: -1px;
  left: -1px;
  width: 41px;
  height: 41px;
  max-width: none;
}
.sx-label {
  font: 700 11px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: #fff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.75);
}
.sx-side:focus-visible { outline: 2px solid #fff; outline-offset: 4px; border-radius: 12px; }
.like-btn[aria-pressed="true"] .sx-circle {
  border-color: #FF2B55;
  background: rgba(255, 43, 85, 0.28);
}
#sx-rail-mute .sx-x { display: none; }
#sx-rail-mute[aria-pressed="false"] .sx-waves { display: none; }
#sx-rail-mute[aria-pressed="false"] .sx-x { display: inline; }
```

## 3. `js/features/mute.js`: replace `paintRailIcons`
The CSS now swaps the speaker icon, so the function becomes:

```js
function paintRailIcons(video) {
  const muted = video.muted;
  document.querySelectorAll(".mute-btn[data-rail-mute]").forEach((btn) => {
    btn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    btn.setAttribute("aria-pressed", String(!muted));
  });
}
```

## 4. `index.html`: keep the spacing under Download
In the inline download script, change:

```js
const S = 40, GAP = 20;
```

to:

```js
const S = 40, GAP = 33;
```

## 5. `sw.js`: refresh the cache
Change `const CACHE = "shortxx-v24";` to `const CACHE = "shortxx-v25";`. If the number is already different, add 1 to it.

## Check before finishing
- [ ] Phone width (390px): the icons match the Target section and nothing overlaps.
- [ ] Like: tapping shows a pink circle and count 1. Tapping again returns it to 0.
- [ ] Sound: waves when sound is on, an X when muted.
- [ ] Share and Install still respond to taps.
- [ ] No console errors.
