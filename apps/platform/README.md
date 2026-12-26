# @dsb/platform

The DealState Cloud platform (Next.js): sign-up and sign-in, the onboarding wizard (category → design → brand →
contact), the dashboard, the visual builder, the projects and listings manager with its sync to the ERP property
store, a private preview of each site in English and Arabic, and publishing with the automatic ERP connection.

## Environment

| Variable                  | What it is                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`            | `mysql://user:password@host:3306/database`. MySQL 8 or MariaDB 10.6+ (Hostinger uses MariaDB).                                                                                     |
| `DSB_ENCRYPTION_KEY`      | 32 random bytes in base64. Encrypts each site's ERP key in the database. Never change it once sites exist.                                                                         |
| `DSB_ERP_URL`             | The ERP's base address, e.g. `https://erp.example.com`. Listings and units are sent to its property store. Without it, changes wait in the outbox.                                 |
| `CRON_SECRET`             | 16+ random characters. Protects the scheduled job `/api/cron/erp-sync` (Vercel Cron sends it as `Authorization: Bearer …`).                                                        |
| `DSB_TEST_SITE_URL`       | Tests only, never in production: the local address published sites answer at (`http://127.0.0.1:4280` in `qa-publish.mjs`). The ERP is pointed there instead of the site's domain. |
| `DSB_ALLOW_PRIVATE_HOSTS` | Tests only: `1` lets FTP/SFTP servers be on private addresses (127.0.0.1 in the tests). Production refuses them, so the platform cannot be pointed at its own network.             |

Locally, copy `.env.example` to `.env.local` and fill it in. Make a key with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Each site's ERP key is made on the server, stored only encrypted, and never sent to the browser. FTP and SFTP
passwords, private keys and Vercel tokens are stored the same way and never sent back either.

## Public pages and the catalog

| Route                           | What it is                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| `/`                             | The platform's home: hero, products, how it works, featured templates, plans             |
| `/products`, `/products/<slug>` | Products hub with filters (`?filter=erp\|web\|soon`) and a page per product              |
| `/templates`, `/templates/<id>` | Gallery of every design (`?filter=developer\|agent\|bilingual\|luxury`), live preview    |
| `/templates/<id>/demo/…`        | The design's demo site, public, for the preview frame (forms are answered, sent nowhere) |
| `/pricing`                      | Plans                                                                                    |

Everything these pages list is in [`lib/catalog.ts`](lib/catalog.ts), English and Arabic side by side:

- **A product:** one entry in `products`. Its card, its page at `/products/<slug>` and its filter tab follow.
  `status: 'soon'` puts it under "Coming soon". The button goes to the ERP (`DSB_ERP_URL`), sign-up or any page.
- **A plan:** one entry in `plans`. `priceMonthly: null` shows "Price coming soon"; set a price, and the billing
  provider's price id in `billingPriceId`, once billing is connected.
- **A header link:** one entry in `navLinks` (`enabled: false` hides it, as for Docs today).
- **A template:** add the design to `packages/templates`, list it in `templateCatalog` (order, tags, featured), and
  make its card picture with `node scripts/template-thumbnails.mjs http://localhost:3000` (a running platform). The
  catalog test fails if a design is missing from the catalog or has no picture.

**Use this template** goes to `/sign-up?template=<id>` (or `/onboarding?template=<id>` when signed in). Sign-up and
sign-in keep the choice; the wizard opens at the brand step with that design, and creating the site opens the builder.
`scripts/qa-templates.mjs` checks the whole path in a browser.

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
2. Add `DATABASE_URL`, `DSB_ENCRYPTION_KEY`, `CRON_SECRET` and, once known, `DSB_ERP_URL` as environment
   variables. The database must be reachable from the internet, for example Hostinger's remote MySQL with remote
   access allowed.
3. Create the tables. Any one of these is enough, and each is safe to repeat:
   - nothing: every server start applies missing migrations itself (`instrumentation.ts`), so a fresh database
     works on the first request. Set `DSB_AUTO_MIGRATE=0` to turn that off;
   - from any machine: `DATABASE_URL='mysql://…' npm run db:migrate -w @dsb/platform`;
   - in a SQL editor (TiDB Cloud's SQL Editor, phpMyAdmin): select the database (`USE test;`) and run
     [`schema.sql`](schema.sql). It creates the same tables as `migrations/` and records them, so later migrations
     still apply on top.

   TiDB Cloud needs TLS: `mysql://USER:PASSWORD@HOST:4000/test?ssl={"rejectUnauthorized":true}`.

`vercel.json` runs the scheduled job once a day (the most the Hobby plan allows). Changes are normally sent right after
each save; the job only retries what failed, finishes publishes that ran out of time, and checks the health
of every published site. On a Pro plan, `*/10 * * * *` retries every 10 minutes.

On Hostinger later, the same app runs as a Node.js app with the same variables; any scheduler (cPanel cron with
`curl -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/erp-sync`) can run the job.

## Publishing

`/sites/<id>/publish` puts a site online and connects it to the ERP with no manual step.

1. **Where:** FTP/FTPS (Hostinger, cPanel), SFTP, Vercel (a token and a project name) or a ZIP. Save and test
   signs in and writes a test file in the folder; SFTP pins the server's host key on first use.
2. **Publish** runs a job: build the export (pages, media, the ERP bridge; `.htaccess` for FTP/SFTP and the ZIP,
   `vercel.json` with `DSB_BRIDGE_SECRET` in the project's environment for Vercel), upload only the files whose
   hash changed (`site_deploy.manifest`), then call the ERP's `POST /api/sites/connect` itself. The ERP calls the
   bridge's handshake back with the key; the platform reads the bridge's health, and the page and the dashboard
   show **Connected ✓**. Listings waiting in the outbox are sent right after.
3. Jobs run after the response (`after()`, up to 300 s). A long first upload stops at 240 s, keeps what is on the
   server, and resumes from the page (or the scheduled job) where it stopped.
4. **ZIP:** download, unpack in the site's folder on the hosting, then **Verify and connect** does step 2's
   connection. The ZIP holds the site's key in `erp-bridge/config.php`; it is never served.
5. **Check now** and the daily job read each site's health: connected, not answering, no bridge at the address,
   or waiting for the ERP address. **Connect again** repeats the connection; **Give the site a new ERP key** (with
   a publish) rotates it, and the new key replaces the old one once the ERP has it.

PHP may cache the old `config.php` for a few seconds after an upload (opcache `revalidate_freq`), so the
connection retries a refused key for up to 12 seconds.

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

## Projects and listings

`/sites/<site-id>/content`, opened from the dashboard with **Projects & listings**:

- **Projects**: name, address on the site (renaming it updates the builder's sections and the listings that point
  to it), summary, description, stage, location and map point, handover, starting price, cover and gallery,
  amenities and **unit types**.
- **Units**: a table with filters (code, type, status) and pages of 50, edited in place; one at a time or **many
  at once** (prefix, first number, count, type, floor, area, price; codes in use are skipped); select several to
  change their status or delete them. Up to 2000 per project.
- **Payment plans** with a running total (it must reach 100%), **construction updates** (month or quarter, percent,
  caption, photos), **brochures** (English and Arabic PDF, optionally behind a name-and-phone form), and the
  **masterplan**: click the corners of a unit on the image to draw its zone; zones take the unit's status colour.
- **Listings**: title, address, description, sale or rent (with a yearly or monthly period), price, type, status,
  city and district, areas, rooms, parking, driver's room, near a park, features, featured, the project it belongs
  to, photos, floor plans, video and map point.

Items are saved with **Save** (or Ctrl+S); the whole site is checked again on the server, and problems are shown
on the fields (and on the tabs that have some). Each save names the version it started from, so two tabs can edit
different items, and a save over an item changed elsewhere is refused. The preview shows the item's page in English
or Arabic. The media library accepts PDF brochures (by their content; they are served as downloads only).

### ERP property store

Every listing and every unit is a record of the ERP's property store (`POST {DSB_ERP_URL}/api/sync/wordpress`,
`type: "property"`, signed with the site's own key exactly as its bridge signs leads). Each gets a `property_id`
from the platform that never changes (units keep theirs while they keep their code). Texts carry both languages
(`Riyadh · الرياض`) and types and statuses the words the ERP matches client requests with (`Villa · فيلا`,
`For sale · للبيع · Off plan · على الخارطة · Available · متاح`).

Changes go through an outbox in the database (one row per record; a newer change replaces one not yet sent) and are
sent right after the save. A site not yet connected to the ERP keeps them until it is (401 → tried again every 10
minutes); ERP errors and network problems are retried after 1, 5, 15, 60 minutes, then 3 and 6 hours; records the
ERP refuses are marked and shown. The bar at the top of the manager shows the state, with **Send now** and **Send
all again** (every record, e.g. after the ERP's copy was lost).

## Preview

`/preview/<site-id>/` renders the site from the database on each change and serves it under that path, for its
owner only. Forms on a preview answer with success but send nothing to the ERP.
