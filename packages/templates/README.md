# @dsb/templates

Eighteen designs (`dev-*` for developers, `agent-*` for agents) plus `_core`, which holds what they share. Each section is
written once as a `.mustache` partial and used by both the static export (Format A) and the Elementor widgets
(Format B). Layout is documented in `docs/ARCHITECTURE.md` §1.3, §3.2 and §4.

## Layout of a design

```
<id>/
  manifest.json      tokens (colours, fonts, radius), pages, `use` (shared sections) and the design's own sections
  sections/<type>.mustache   markup of the design's own sections (and any shared section it overrides)
  styles.css         the design: overrides of the shared variables and classes, plus its own sections' styles
  i18n.json          UI strings merged over _core/i18n.json
  demo/make-demo.mjs generates demo/site.json and demo/media (original SVG art, fictional brands); deterministic
```

## Shared section library (`_core/sections`)

Each shared type has `<type>.json` (its definition, with every page it can sit on), `<type>.mustache` and
`<type>.css`; `_shared.css` holds rules they have in common. A design lists the types it offers in its manifest's
`use`: `loadTemplate` adds their definitions (limited to the design's pages) before the design's own sections, takes
markup from the design's `sections/` first, and orders CSS as base → components → `_shared.css` → each used
`<type>.css` → the design's `styles.css`. A design's own section of the same type wins.

Shared sections read these variables, which every design sets in `:root`: `--surface-alt`, `--card-bg`,
`--card-line`, `--card-radius`, `--card-shadow`, `--panel-bg`, `--panel-line`, `--panel-shadow`, `--media-radius`,
`--veil`, `--hero-ink`, `--tag-bg`, `--tag-fg`, `--ok`, `--warn`, `--closed`. Shared classes start with `c-`; each
design's own sections use its own prefix (`sk-`, `oa-`, `md-`, `vx-`, `lu-`, `nr-`, `co-`, `at-`, `mt-`, `hr-`).

### Broker sections

`agents-grid`, `agent-profile`, `feature-cards`, `form-band`, `photo-tiles`, `posts-grid`, `post-article`,
`review-cards`, `partners`, `newsletter`, `listings-slider` and `broker-footer` were added for the four broker designs
(`agent-houzez-*`), with the `bk-*` partials (header parts, search, cards, prices). Their classes start with `bk-`;
`broker-footer.css` holds what they share, so a design that lists `broker-footer` in `use` gets the whole set. It
sets `--bk-dark`, `--bk-tint`, `--bk-btn`, `--bk-btn-ink` and `--header-h`. The designs' own prefixes are `cb-`, `oe-`,
`sm-` and `ap-`. Demos use `scripts/broker-kit.mjs`.

UI string keys used inside templates must not contain dots (Mustache reads `a.b` as a nested lookup): use camelCase.

## Adding a design

1. Copy the closest design, give it a new id and write `manifest.json` with `use` and at least two own sections.
2. Write `demo/make-demo.mjs` with the helpers in `scripts/demo-kit.mjs` (`developerProjects`, `agentListings`,
   `agentPages`, `siteConfig`, …) and run it.
3. `npm run preview -- <id>`, then `node scripts/qa-site.mjs` (and `qa-agent-interactions.mjs` for agents), Lighthouse
   mobile ≥ 90, and a visual check in English and Arabic. Add the id to the `site-qa` matrix in CI.
4. For the One Click Demo Import plugin: write `demo-import/` and `elementor/` with the theme's
   `tests/demo-package.php` and `tests/elementor-templates.php`, and add the design to the theme's `demo-import.php`.
