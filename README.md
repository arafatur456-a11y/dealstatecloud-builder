# DealState Cloud Builder

A real estate website builder that publishes bilingual (English / Arabic RTL) sites to the customer's own hosting
(ZIP or one-click FTP/SFTP) and connects every published site to the ERP automatically.

The architecture, schemas and build plan are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Hosting the
published sites: [`docs/HOSTING.md`](docs/HOSTING.md); the platform on a VPS:
[`deploy/hostinger-vps`](deploy/hostinger-vps/README.md); security review: [`docs/SECURITY.md`](docs/SECURITY.md);
release checklist: [`docs/RELEASE-CHECKLIST.md`](docs/RELEASE-CHECKLIST.md).

## Layout

| Path                   | What                                                                   | Module   |
| ---------------------- | ---------------------------------------------------------------------- | -------- |
| `apps/platform`        | Next.js app: onboarding, dashboard, builder, listings, publish API     | M5–M8    |
| `packages/schema`      | Bilingual zod schemas + generated JSON Schema                          | M1       |
| `packages/templates`   | The 18 designs (Mustache sections, CSS, i18n)                          | M2, M9   |
| `packages/runtime`     | Browser JS shipped with every site                                     | M2       |
| `packages/bridge-php`  | `@dsb/bridge`: the PHP ERP bridge shipped in every site, and its writer | M3       |
| `packages/renderer`    | SiteConfig + template → static EN/AR files, local preview              | M2, M4   |
| `packages/publisher`   | Site export for Vercel or Apache/LiteSpeed, ZIP; FTP/SFTP/Vercel deploy | M4, M8   |
| `tools/mock-erp`       | Local stand-in for the ERP's connect and sync endpoints                | M3       |
| `wordpress/`           | WordPress theme + Elementor widgets (Phase 2, see its README)          | Phase 2  |

## Requirements

- Node.js 22 (see `.nvmrc`)
- PHP 7.4 or later, for `npm run lint:php` and the bridge tests
- MySQL or MariaDB, for the platform and its tests (Hostinger's MySQL is MariaDB)

## Commands

```bash
npm install
```

```bash
npm run check
```

`check` runs, in order: `format:check`, `lint`, `typecheck` (`tsc -b`, then the platform), `test` (Vitest, one
project per package) and `lint:php`. The platform tests need a database they may wipe, by default
`mysql://dsb:dsb@127.0.0.1:3306/dsb_test`, and the builder and ERP sync tests their own, with `_builder`, `_visual` and `_erp`
added to its name (set `DSB_TEST_DATABASE_URL` to change all three). Each can also be run on its own, for example `npm test`.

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

## The WordPress theme

`wordpress/dealstate-theme` renders the same designs inside WordPress with the livix-saas plugin.
`npm run build:theme -- --zip` builds it into `out/theme/dealstate-theme.zip`; see
[its README](wordpress/dealstate-theme/README.md) for the build, the PHP/JS parity test and the WordPress test site.

## The platform

```bash
npm run platform
```

Starts the platform (`apps/platform`) at http://localhost:3000: sign-up, the onboarding wizard, the dashboard, the
visual builder, the projects and listings manager, a preview of each site and publishing (FTP/FTPS, SFTP, Vercel or
a ZIP, then the ERP connection with no manual step). It needs a database and an
encryption key; setup and deployment are in
[`apps/platform/README.md`](apps/platform/README.md).

With the platform running, `npm run qa:platform` walks a new user from sign-up to a previewed site in Chromium, and
`npm run qa:visual-builder` edits a site in each of the 18 designs the way a person does: clicking and typing on the
page, dragging widgets and sections, look settings, undo and redo, Arabic and phone size (it needs `DATABASE_URL`;
`--design dev-skyline` runs one). `npm run qa:builder` opens every section of every page in the builder, edits each field and checks that the live
preview shows the change in English and Arabic, and `npm run qa:content` edits every part of a project and a
listing and checks each change in the preview and in the mock ERP's property store (start the mock ERP with
`npm run start -w @dsb/mock-erp`, run the platform with `DSB_ERP_URL=http://127.0.0.1:4180`, and give the script
`DATABASE_URL`, `DSB_ENCRYPTION_KEY` and `CRON_SECRET`). `npm run qa:publish` publishes a new site by FTP to a
local FTP server that PHP serves like Apache and checks that it ends Connected ✓ with the mock ERP, that an enquiry
from the published site reaches the ERP, and the ZIP's "Verify and connect" (run the platform with
`DSB_TEST_SITE_URL=http://127.0.0.1:4280`). CI runs all four in the `platform-e2e` job and keeps the screenshots.

## Designs

Each design in `packages/templates/<id>/` holds `manifest.json` (sections, fields, defaults, tokens), one
Mustache file per section in `sections/`, `styles.css`, `i18n.json` and a `demo/` site. Shared pieces live in
`packages/templates/_core/` (base and component CSS, layout, header, footer, lead form, icons, fonts, strings).
Sections never use JavaScript directly: they mark up behaviour with the data attributes listed in
[`packages/runtime/README.md`](packages/runtime/README.md).
