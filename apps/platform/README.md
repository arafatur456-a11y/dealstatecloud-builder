# @dsb/platform

The DealState Cloud platform (Next.js): sign-up and sign-in, the onboarding wizard (category → design → brand →
contact), the dashboard, the visual builder and a private preview of each site in English and Arabic. The projects
manager (M7) and publishing (M8) come next.

## Environment

| Variable             | What it is                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | `mysql://user:password@host:3306/database`. MySQL 8 or MariaDB 10.6+ (Hostinger uses MariaDB). |
| `DSB_ENCRYPTION_KEY` | 32 random bytes in base64. Encrypts each site's ERP key in the database. Never change it once sites exist. |

Locally, copy `.env.example` to `.env.local` and fill it in. Make a key with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Each site's ERP key is made on the server, stored only encrypted, and never sent to the browser.

## Local database

With MariaDB or MySQL installed:

```bash
sudo mariadb -e "CREATE DATABASE dsb_dev; CREATE DATABASE dsb_test; CREATE USER 'dsb'@'localhost' IDENTIFIED BY 'dsb'; GRANT ALL ON dsb_dev.* TO 'dsb'@'localhost'; GRANT ALL ON dsb_test.* TO 'dsb'@'localhost';"
```

```bash
npm run db:migrate -w @dsb/platform
```

Migrations are plain SQL files in `migrations/`, applied in order and recorded in `schema_migrations`. Then, from
the repository root:

```bash
npm run platform
```

## Deploying to Vercel (testing)

1. Import the repository in Vercel and set **Root Directory** to `apps/platform` (framework: Next.js).
2. Add `DATABASE_URL` and `DSB_ENCRYPTION_KEY` as environment variables. The database must be reachable from the
   internet, for example Hostinger's remote MySQL with remote access allowed.
3. Run the migrations against that database once, from any machine: `DATABASE_URL=… npm run db:migrate -w @dsb/platform`.

On Hostinger later, the same app runs as a Node.js app with the same two variables.

## Builder

`/sites/<site-id>/edit`, opened from the dashboard with **Edit website**:

- **Sections** of each page: add (only the sections the design allows on that page), drag or move up and down,
  show or hide, duplicate (repeatable sections), delete. Clicking a section in the preview selects it.
- **Fields** of the design's manifest, every kind: text and rich text with English and Arabic side by side (a
  missing translation is marked), images and image lists, links, numbers, choices, switches, colours, lists of
  items, the projects or properties a section shows, and the lead form it uses.
- **Site settings**: brand name, tagline, logos, browser icon, colours, contact details and social links, search
  engine title and description, default language and digits.
- **Media library**: JPG, PNG, WebP, GIF and AVIF, recognised by their content (SVG and anything else is refused,
  since files are served from the platform's own address). Photos over 2400 px are scaled down in the browser
  before upload; 4 MB per file, 300 files and 200 MB per site. Files still used on the site cannot be deleted.
- **Undo / redo** (also Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y), and **autosave** 0.6 s after the last change. Only valid
  drafts are saved; fields with problems are marked. Required texts may stay empty in a draft and are enforced when
  publishing.
- **Live preview** in two frames: the new version loads in the hidden one and replaces the visible one at the same
  scroll position. English or Arabic, desktop, tablet or phone width.

Each save names the revision it started from (`PUT /api/sites/<id>/config`); if another tab saved in between, the
save is refused and the builder offers to load the latest version. The site's ERP id, design, domain and ERP status
are never taken from the browser. Builder requests must come from the platform's own origin.

## Preview

`/preview/<site-id>/` renders the site from the database on each change and serves it under that path, for its
owner only. Forms on a preview answer with success but send nothing to the ERP.
