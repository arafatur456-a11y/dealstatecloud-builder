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
| `packages/bridge-php`  | PHP bridge between a published site and the ERP                        | M3       |
| `packages/renderer`    | SiteConfig + template → static EN/AR files                             | M4       |
| `packages/publisher`   | ZIP export, FTP/SFTP deploy                                            | M4, M8   |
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

Workspace packages are consumed as TypeScript source (`"exports": "./src/index.ts"`); there is no package build
step yet. The browser bundle for `runtime` is added in M2.
