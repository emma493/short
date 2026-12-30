# New bottom navigation

Restyle the bottom nav in `index.html` to match the side rail icons. Change the look only.

## Rules
- Keep every `href`, `target`, `rel`, `id` and `aria-*` attribute, including the link **inside** `#more-btn`.
- Do not touch ad, popunder or menu scripts.
- `ntok.css` is prebuilt Tailwind, so do not add new Tailwind classes. Use the CSS below.

## 1. Add this after the stylesheet links in `<head>`
```html
<style>
  nav.sx-nav{height:4.5rem;margin-bottom:calc(6px + env(safe-area-inset-bottom,0px));background:#121214;border:1px solid #2a2a2e;border-radius:26px}
  @media (max-width:1023px){nav.sx-nav{margin-left:10px;margin-right:10px}}
  .sx-tab,.sx-tab>a{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;height:100%;color:#fff;font-size:11px;font-weight:700;text-decoration:none}
  .sx-ic{position:relative;width:42px;height:42px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#232326;border:1px solid #3a3a3f}
  .sx-tab[aria-current="page"] .sx-ic{background:linear-gradient(145deg,#ff7a45,#e8193c);border-color:#ff8a6a;box-shadow:0 0 16px #ff2d4588}
  .sx-live::after{content:"";position:absolute;top:2px;right:2px;width:10px;height:10px;border-radius:50%;background:#ff1f44;border:2px solid #232326}
  #ntok-progress{bottom:calc(78px + env(safe-area-inset-bottom,0px))}
</style>
```

## 2. Edit `<nav aria-label="Main navigation">`
**Nav tag:** add the class `sx-nav`. Remove these classes: `h-[calc(3rem+env(safe-area-inset-bottom,0px))]`, `bg-black`, `border-t`, `border-white/10`, `safe-area-pb`, `lg:rounded-t-xl`, `lg:border-x`, `lg:border-white/10`. Keep the rest.

**Sliding line:** delete the empty `<div class="absolute top-0 h-[2px] bg-white ...">`.

**Each tab** (the Home, Dating and Live Cams links, and `#more-btn`): replace its `class` with `sx-tab`. Keep the two wrapper `div`s.

**Each icon:** replace the old SVG and its wrapping `span` (including `livecam-glow`) with the matching block. Keep the text labels.

Home:
```html
<span class="sx-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><path d="M12 3 3 10.5V20a1 1 0 0 0 1 1h5v-6h6v6h5a1 1 0 0 0 1-1v-9.5z"/></svg></span>
```
Dating:
```html
<span class="sx-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="#ff3b4e"><path d="M12 21S3 15.500 3 8.800C3 6 5.100 4 7.700 4c1.800 0 3.400 1 4.300 2.500C12.900 5 14.500 4 16.300 4 18.900 4 21 6 21 8.800 21 15.500 12 21 12 21z"/></svg></span>
```
Live Cams:
```html
<span class="sx-ic sx-live" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m17 10.500 5-3.500v10l-5-3.500z"/></svg></span>
```
More:
```html
<span class="sx-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h14"/></svg></span>
```
`#more-btn` is missing its closing tag. Add `</button>` right after the inner `</a>`.

## 3. Make room for the taller bar
Find where these variables are defined and change them (check media queries too, adding 30px to any other value):
```css
--overlay-info-bottom: 86px;   /* was 56px */
--overlay-rail-bottom: 150px;  /* was 120px */
```

## 4. `sw.js`
Change `shortxx-v26` to `shortxx-v27` (or raise the current number by one).

## 5. Test
- Phone width 360px and 390px, a short screen (640px high), and desktop
- The bar does not cover the caption, progress line or side icons, and the side icons do not hit the top buttons
- Dating, Live Cams and More behave exactly as before
