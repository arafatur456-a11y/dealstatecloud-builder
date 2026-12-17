# DealState Cloud Builder

A real estate website builder that publishes bilingual (English / Arabic RTL) sites to the customer's own hosting
(ZIP or one-click FTP/SFTP) and connects every published site to the ERP automatically.

The architecture, schemas and build plan are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Layout

| Path                   | What                                                                   | Module   |
| ---------------------- | ---------------------------------------------------------------------- | -------- |
| `apps/platform`        | Next.js app: onboarding, dashboard, visual builder, publish API        | M5–M8    |
| `packages/schema`      | Bilingual zod schemas + generated JSON Schema                          | M1       |
| `packages/templates`   | The 10 designs (Mustache sections, CSS, i18n)                          | M2, M9   |
| `packages/runtime`     | Browser JS shipped with every site                                     | M2       |
| `packages/bridge-php`  | `@dsb/bridge`: the PHP ERP bridge shipped in every site, and its writer | M3       |
| `packages/renderer`    | SiteConfig + template → static EN/AR files, local preview              | M2, M4   |
| `packages/publisher`   | Site export for Vercel or Apache/LiteSpeed, ZIP; deploys later         | M4, M8   |
| `tools/mock-erp`       | Local stand-in for the ERP's connect and sync endpoints                | M3       |
| `wordpress/`           | WordPress theme + Elementor widgets (Phase 2)                          | Phase 2  |

## Requirements

- Node.js 22 (see `.nvmrc`)
- PHP 7.4 or later, for `npm run lint:php` and the bridge tests

## Commands

```bash
npm install
```

```bash
npm run check
```

`check` runs, in order: `format:check`, `lint`, `typecheck` (`tsc -b`), `test` (Vitest, one project per package)
and `lint:php`. Each can also be run on its own, for example `npm test`.

Workspace packages are consumed as TypeScript source (`"exports": "./src/index.ts"`). The only build output is
the browser bundle of `runtime`, which the renderer builds with esbuild while it renders a site.

## Previewing a design

```bash
npm run preview -- dev-skyline
```

This renders the design's demo site (`packages/templates/<design>/demo/site.json`) in English and Arabic to
`out/<design>/` and serves it at http://localhost:4173/. The server answers the lead endpoint with
`{"success":true}`, so forms can be tried without PHP. `--port 5000` changes the port and `--no-serve` only
renders.

With `--bridge` (needs `php`), the real ERP bridge is written next to the pages and served by PHP, a mock ERP is
started, and the site is connected to it. A form sent on the page then reaches the mock's push endpoint; the
printed `/__mock/state` address shows what arrived. See [`packages/bridge-php/README.md`](packages/bridge-php/README.md).

With the preview running, in a second terminal:

```bash
npm run qa:site
```

`qa:site` opens every page in both languages at 390 px and 1440 px in Chromium and fails on console errors,
failed requests, broken links or images, text pushed off screen, sideways scrolling, or wrong `lang`/`dir`. It
then drives the widgets: masterplan, payment plan, lead and brochure forms, language switch and lightbox. CI runs
the same checks in the `site-qa` job and keeps the screenshots as an artifact.

## Exporting a site

```bash
npm run export -- dev-skyline --domain https://aurum-demo.vercel.app --erp https://erp.example.com
```

This writes the site with its ERP bridge to `out/export/<site>-vercel/` and a ZIP of the same files. Add
`--host apache` for Hostinger / cPanel. While the project is being tested, sites are deployed to Vercel first.
Deploying and connecting to the ERP (`npm run connect -- <site>`) are described in
[`packages/publisher/README.md`](packages/publisher/README.md).

## Designs

Each design in `packages/templates/<id>/` holds `manifest.json` (sections, fields, defaults, tokens), one
Mustache file per section in `sections/`, `styles.css`, `i18n.json` and a `demo/` site. Shared pieces live in
`packages/templates/_core/` (base and component CSS, layout, header, footer, lead form, icons, fonts, strings).
Sections never use JavaScript directly: they mark up behaviour with the data attributes listed in
[`packages/runtime/README.md`](packages/runtime/README.md).
