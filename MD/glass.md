# Glass bottom navigation

Make the bottom nav see-through so the video shows behind it. Change CSS only, in `index.html`.

## 1. Add inside the `<style>` block that holds `nav.sx-nav`, after its last rule
```css
nav.sx-nav{
  background:linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.03));
  border:1px solid rgba(255,255,255,.18);
  -webkit-backdrop-filter:blur(10px) saturate(160%);
  backdrop-filter:blur(10px) saturate(160%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 8px 24px rgba(0,0,0,.25);
}
nav.sx-nav .sx-ic{background:rgba(0,0,0,.22);border-color:rgba(255,255,255,.18)}
nav.sx-nav .sx-tab[aria-current="page"] .sx-ic{background:linear-gradient(145deg,#ff7a45,#e8193c);border-color:#ff8a6a}
nav.sx-nav .sx-tab,nav.sx-nav .sx-tab>a{text-shadow:0 1px 3px rgba(0,0,0,.9)}
nav.sx-nav .sx-ic svg{filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}
nav.sx-nav .sx-live::after{border-color:rgba(0,0,0,.4)}
```

## 2. Check what is behind the bar
The video must continue underneath the nav and in the gaps around it. If a parent of the video has bottom padding, a bottom margin or a black strip equal to the nav height, remove only that. Keep the progress line, caption and side icons where they are.

## 3. `sw.js`
Raise the `CACHE` version by one.

## Rules
Do not change links, scripts, icon shapes or sizes.

## Test
- The video is visible through the bar on phone and desktop
- Labels stay readable on a very bright video
