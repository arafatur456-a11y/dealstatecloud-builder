# @dsb/runtime

The browser script shipped with every published site (`dsb.<hash>.js`, about 14 KB, 5.5 KB gzipped, no
dependencies). Sections in a design never contain JavaScript: they declare behaviour with the data attributes
below, and `main.ts` starts each module on its own so one failing widget cannot break the others.

Pages work without it: content, links and forms are in the HTML, and CSS hides reveal effects only under
`html.js`. Reduced-motion settings (the visitor's, or the design's `motion` token) turn effects off.

| Attribute | Module | What it does |
| --- | --- | --- |
| `data-header`, `data-nav-toggle` | header | Glass header after scrolling; mobile menu toggle (Escape closes it) |
| `data-lang-switch` | language | Switches to the same page in the other language, keeps the scroll position, remembers the choice in `localStorage["dsb:lang"]` |
| `data-reveal` (`="fade"`, `="zoom"`), `data-reveal-delay="120"` | reveal | Fades content in as it scrolls into view. Below the fold only; first-screen content uses `data-intro` |
| `data-intro`, `style="--i: 2"` | CSS only | First-screen entrance that moves but never hides text, so it does not delay LCP |
| `data-tilt`, `data-tilt-max="6"` | tilt | 3D tilt and glare on cards (fine pointers only); sets `--tilt-x/y`, `--glare-x/y` |
| `data-parallax` + children `data-depth="0.3"` | parallax | Layered parallax scene, transform only |
| `data-count-to="3400"` | counter | Counts up to the value already printed in the HTML |
| `data-mortgage` | calculators | Mortgage calculator: inputs `price`, `down`, `rate`, `years`; outputs `data-out="monthly|loan|interest"` |
| `data-payment-plan='{"plans":…,"defaultPrice":…}'` | calculators | Payment plan table: selects `plan` and `price`, outputs `data-out="rows|total"`; each row gets `--share` (percent) |
| `data-masterplan`, `data-unit`, `data-status`, `data-label`, `data-mp-filter`, `data-mp-panel`, `data-mp-label`, `data-mp-action` | masterplan | Clickable, keyboard-reachable plots; legend filter; the action pre-fills the lead form with the plot |
| `data-lightbox="group"`, `data-caption` | lightbox | Native `<dialog>` gallery; arrow keys follow reading direction; click to zoom |
| `data-dsb-form`, `data-endpoint`, `data-success`, `data-download`, `data-error-for`, `data-form-status`, `<template data-form-download>` | forms | Bilingual validation, honeypot, UTM capture, posts to the site's ERP bridge; after success shows the message and, if the form has a file, the download link from the template |
| `data-prefill='{"unit":"T-01","_download":"/media/x.pdf"}'` | forms | A link or button that fills the target form's fields (`_download` picks the file the form unlocks) |
| `data-avoid="form, [data-keep-clear]"` | avoid | A floating element that steps aside (`is-avoiding`, `inert`) while it would cover anything the selector matches |

Lead payload (POST JSON to `/erp-bridge/index.php?route=lead`):

```json
{ "form": "register-interest", "lang": "ar", "page": "/ar/projects/noor-heights/",
  "fields": { "name": "…", "phone": "+9665…", "unit": "T-01" },
  "utm": { "utm_source": "…" }, "hp": "", "elapsed_ms": 8423 }
```

The bridge (M3) checks the honeypot and timing and forwards the lead to the ERP; the browser never holds the
site's ERP secret.

Commands: `npm run build -w @dsb/runtime` writes `dist/dsb.js` (the renderer bundles it itself; this is for
inspection). Tests run with the rest: `npx vitest run --project runtime`.
