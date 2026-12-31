# New side menu

Restyle the slide-out drawer to match the bottom nav. Change the look only.

## Rules
- Edit only `css/features/menu.css`, `js/lib/side-menu.js` and `sw.js`.
- Keep every `href`, `target`, `rel`, `data-*`, `aria-*` and class name, including the Live Cams link.
- Do not touch `js/features/menu.js`, ads or tracking.
- Do not add Tailwind classes.

## 1. `css/features/menu.css`: paste at the END of the file
```css
/* Floating drawer, matches nav.sx-nav */
.sx-sidebar {
  top: 10px; bottom: 10px; right: 10px;
  height: auto; width: min(288px, calc(100vw - 20px));
  box-sizing: border-box; padding: 18px 12px;
  background: #121214; border: 1px solid #2a2a2e; border-radius: 26px;
  transform: translateX(calc(100% + 12px));
  overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none;
}
.sx-sidebar::-webkit-scrollbar { display: none; }
.sx-sidebar nav, .sx-sidebar-header { flex-shrink: 0; }
.sx-sidebar-header { margin-bottom: 16px; padding: 0 6px; }
.sx-sidebar-title { font-size: 22px; }

.sx-sidebar .sx-close-btn,
.sx-sidebar .sidebar-link i {
  width: 42px; height: 42px; flex: none; box-sizing: border-box;
  display: flex; align-items: center; justify-content: center;
  border-radius: 50%; background: #232326; border: 1px solid #3a3a3f; color: #fff;
}
.sx-sidebar .sidebar-link {
  box-sizing: border-box; padding: 6px; margin-bottom: 4px;
  border-radius: 30px; color: #fff; font-weight: 700;
}
.sx-sidebar .sidebar-link:hover,
.sx-sidebar .sidebar-link.active-link { background: #1e1e21; }
.sx-sidebar .sidebar-link.active-link i {
  color: #fff; border-color: #ff8a6a;
  background: linear-gradient(145deg, #ff7a45, #e8193c);
  box-shadow: 0 0 16px #ff2d4588;
}
.sx-sidebar .sidebar-link:focus-visible,
.sx-sidebar .sx-close-btn:focus-visible { outline: 2px solid #ff8a6a; outline-offset: 2px; }

/* Live Cams pinned to the bottom with a red dot */
.sx-sidebar nav:last-of-type { margin-top: auto; }
.sx-sidebar nav:last-of-type .sidebar-link { background: #1a1a1d; border: 1px solid #3a3a3f; margin-bottom: 0; }
.sx-sidebar nav:last-of-type .sidebar-link::after {
  content: ""; width: 10px; height: 10px; margin: 0 10px 0 auto;
  border-radius: 50%; background: #ff1f44; box-shadow: 0 0 10px #ff1f44;
}

@media (prefers-reduced-motion: reduce) { .sx-sidebar { transition: none; } }
```

## 2. `js/lib/side-menu.js`: highlight the current page
Inside `wireMenu`, add this after the `const close = ...` statement:
```js
  const path = location.pathname.replace(/\.html$/, "").replace(/\/index$/, "/") || "/";
  const current = {
    "/": '[data-go="home"]',
    "/discover": 'a[href="/discover"]',
    "/liked": 'a[href="/liked"]',
  }[path];
  const link = current && root.querySelector(current);
  if (link) {
    link.classList.add("active-link");
    link.setAttribute("aria-current", "page");
  }
```

## 3. `sw.js`: refresh the cache
Change `const CACHE = "shortxx-v37";` to `"shortxx-v38"`. If it is already higher, add 1.

## Check
- Open the menu on Home and Discover: the matching icon glows orange-red.
- Live Cams sits at the bottom and still opens in a new tab.
- No scrollbar shows, and a short screen can still scroll the menu.
- Close button, backdrop tap and Install app still work.
