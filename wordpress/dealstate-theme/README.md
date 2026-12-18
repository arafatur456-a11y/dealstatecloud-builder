# DealState WordPress theme (Format B)

The WordPress form of a DealState site: the same ten designs as the static sites, in English and Arabic,
rendered from **the same Mustache templates** (with [mustache.php](https://github.com/bobthecow/mustache.php))
and styled by the same CSS. It needs the **livix-saas** plugin, which connects the site to the ERP: properties,
projects and leads reach the ERP through it. The plan is in [docs/ARCHITECTURE.md §7](../../docs/ARCHITECTURE.md).

Status: **W4** (Elementor widgets). `inc/Render` builds a page from a site's config and content (the same
shapes as the static sites, @dsb/schema) and renders it with the design's templates; `inc/Content` keeps listings
and projects in WordPress and sends them to the ERP through livix-saas; `inc/Site` gives the site its addresses,
settings, SEO tags and editable pages; `inc/Editor` makes each section an Elementor widget. Forms, the demo
importer and search follow in W5–W8.

## Pages and settings

The site lives under `/en/` and `/ar/`, with the same page addresses as the static sites (`/en/projects/<slug>/`,
`/ar/properties/<slug>/`, `/en/about/` …). The front page redirects to the main language; any other unknown
address shows the design's 404 page (status 404, `noindex`). WordPress's own posts and pages still work at their
usual addresses, in a plain text layout. The theme sets pretty permalinks (`/%postname%/`) when it is activated
and none are set; the `/en` and `/ar` addresses need them.

**Appearance → Customize → DealState** holds the design, the main language and whether both languages are shown,
the digits (Latin or Arabic-Indic), and the brand: name and tagline in both languages, logos and favicon, FAL and
CR numbers, colours (per design), fonts per language, phone, WhatsApp, email, address, hours, map link, social
links, the agent profile (agent designs) and the SEO title, description and share image. A field left empty uses
the design's demo value, so a fresh install looks like the demo.

Every page has its title, description, canonical address, `hreflang` alternates (`en`, `ar`, `x-default`), Open
Graph and Twitter tags and the design's JSON-LD. The WordPress sitemap (`/wp-sitemap.xml`) lists every page in
both languages in place of the listing and project post types. On the site's pages the theme drops WordPress's
block styles and emoji script, which the designs don't use.

Until later modules: lead forms are not yet wired to the plugin (W5); drafts have no preview on the site.

## Editing pages in Elementor

**Appearance → Site pages** lists the chosen design's pages (home, projects, about, contact …, and the project
and property pages, which every project and listing uses). A page shows the design's demo until **Make
editable** gives it a site page post (`dsb_page`) made from the demo; **Edit with Elementor** then opens it.
**Back to the demo** moves the post to the trash.

In the free Elementor (no Pro features), each section of the page is a widget in the "DealState" category, one
widget per section type of the design, with the section's fields from the design's manifest as its controls:
every text in English and Arabic (Arabic typed right to left), lists as repeaters, images and galleries from the
media library, links, numbers, choices, switches, colours, chosen listings or projects (or a filter, order and
count), and forms. A field longer than the design allows is cut when the page is saved; short fields say their
limit. Each widget also has the section's id (its `#` anchor) and whether it shows on the site. The panel offers
only the sections that page can have. The preview draws each section with the theme's own renderer, so it
looks as the site will; **Page settings → DealState → Preview language** switches it between English and Arabic.

When Elementor saves a published page, its DealState widgets become the page's sections, kept in the post's
`_dsb_sections` (the static sites' shape). The site renders those sections itself, so pages look the same with
Elementor switched off; Elementor's stylesheets and script files stay off them (it adds only its generator tag and
a small inline script). Other Elementor widgets placed on a site page are not shown on the site. Pages belong to their design: choosing another design shows that design's pages.

## Content and the ERP

| What | Stored as |
| --- | --- |
| Listing | a `property` post (the plugin's post type). Numbers under the Houzez meta keys the plugin reads (`fave_property_price`, `fave_property_bedrooms`, `fave_property_size`, …); city, district, type, purpose (`for-sale`/`for-rent`) and features as the terms `property_city`, `property_area`, `property_type`, `property_status`, `property_feature`; texts in both languages, status, gallery and plans in `_dsb_*` meta |
| Project | a `dsb_project` post with its fields (unit types, payment plans, progress, brochures, masterplan, amenities) in `_dsb_*` meta |
| Unit | a `property` post of its own, linked to its project (`_dsb_unit_of`), so the ERP receives every unit as a property, as it does from a static site. Units are edited in the project's units table and are not listed under Properties |

Each term keeps its English and Arabic names (term meta `dsb_name_en`, `dsb_name_ar`). Media are library
attachments (`wp:<id>`), files of the design's demo (`media/…`) or https links. The post title holds the site's
main language (Arabic unless the theme mod `dealstate_language` is `en`; W3 makes it a setting).

**Editing.** *Properties* and *Projects* in wp-admin have English and Arabic side by side. A save is checked
with the schema's rules (`inc/Content/Validate.php`); content the site could not show is kept as a draft and the
editor lists what to fix.

**ERP.** The plugin, unmodified, queues every saved, trashed or deleted `property` post and sends it to the ERP.
Through its filter `livix_saas_erp_property_record` the theme gives it the same records as the platform sends
for a static site (`apps/platform/lib/erp-records.ts`): texts in both languages ("Riyadh · الرياض"), and for
units the project's name, stage, place and amenities. Publishing, unpublishing, trashing or deleting a project
does the same to its units; removing a unit from the table deletes its post, which the ERP receives as a
deletion.

## Requirements

- WordPress 6.2 or later, PHP 8.0 or later (the plugin's own floor)
- The livix-saas plugin, activated and linked to the ERP from its "Link this site" screen
- To edit pages: the free Elementor plugin (tested with 4.4.3); the site works without it

## Install

Upload `dealstate-theme.zip` in **Appearance → Themes → Add New → Upload Theme**, then activate it. The ZIP
holds everything the theme needs; nothing is downloaded at run time and no fonts or scripts come from other sites.

## Build

`dist/` (templates, CSS, fonts, runtime) and `vendor/` (mustache.php) are generated, not edited:

```bash
composer install --no-dev --working-dir=wordpress/dealstate-theme
```

```bash
npm run build:theme -- --zip
```

This writes `dist/` (including each design's demo site and media), the parity fixtures in `out/theme-fixtures/`
and the release ZIP `out/theme/dealstate-theme.zip`.

## Tests

The theme must give the same HTML as the static sites. `tests/parity.php` checks, byte for byte:

1. **templates**: every view the Node renderer gave mustache.js, rendered with mustache.php (1,186 views);
2. **pages**: every page of every demo site, both languages and the 404s, built by the PHP view models from the
   site's config and content (264 pages; `dev-skyline` and `agent-noir` also with Arabic-Indic digits);
3. **formats**: numbers, prices, months, quarters and plural forms in English and in Arabic with both digit
   styles, against Node's Intl (528 values).

The pages only exercise what the demo content contains; formatting is covered more widely by (3).

```bash
php wordpress/dealstate-theme/tests/parity.php
```

A throwaway WordPress (core from its GitHub mirror, WP-CLI, PHP's built-in server; needs a MariaDB/MySQL user
`dsb`/`dsb` that may create the database `dsb_wp`), and a browser check of every page type of a design (home,
lists, a project, a property, about, contact, 404) in both languages; the check chooses the design and imports
its demo content first:

```bash
scripts/wordpress-test.sh 8090
```

```bash
node scripts/qa-theme.mjs --design agent-noir --shots qa-shots/theme
```

Content tests on the same WordPress (each deletes all listings and projects first):

- `tests/content-roundtrip.php`: each demo's listings and projects saved through the store and read back must be
  the same content; `scripts/wp-content-check.ts` checks what was read back against the schema and the theme's
  ERP records against the platform's own records for that content.
- `scripts/wp-erp-test.ts <plugin folder>`: imports content, runs the plugin's queue into the mock ERP, then edits
  it (a unit sold, a unit removed, a project renamed, a listing trashed, a price changed) and checks that the
  ERP holds exactly the theme's records each time. Locally, run it with the real livix-saas folder; CI uses
  `tests/livix-standin`, a stand-in written from the plugin's push contract (the plugin is not public).
- `scripts/qa-wp-admin.mjs`: the editors in a browser (start WordPress with `WP_ADMIN_PASS` set).

```bash
.tmp/wordpress/wp eval-file wordpress/dealstate-theme/tests/content-roundtrip.php dev-skyline out/wp-content/dev-skyline.json
```

```bash
npx tsx scripts/wp-content-check.ts out/wp-content/dev-skyline.json
```

```bash
npx tsx scripts/wp-erp-test.ts ../livix-crm-frontend/wordpress/livix-saas
```

```bash
node scripts/qa-wp-admin.mjs --password "$WP_ADMIN_PASS"
```

Site pages and Elementor:

- `tests/editor-fields.php` (no WordPress needed): every section of the ten demos (and every section's defaults)
  turned into Elementor settings and back gives the same data and the same HTML in both languages; with every
  field emptied, no default shows through; every setting has a control.
- `tests/site-pages.php <design>` (`wp eval-file`, no Elementor needed): making every page editable changes no
  page, nor does reading the sections back from the Elementor layout as a save does; an edited text, a hidden
  section and a section id reach the page, and "back to the demo" restores it.
- `scripts/qa-elementor.mjs --design <id>`: in the Elementor editor, every control of every widget on every page
  gets a new value through Elementor's own commands; the preview shows the new texts (and works in both
  languages), calculators the editor redraws work again, and after **Publish** the site shows every text in
  English and Arabic and the page's stored sections hold every value. Start WordPress with `WP_ELEMENTOR` (an
  Elementor version from wordpress.org) and `WP_ADMIN_PASS`.

```bash
php wordpress/dealstate-theme/tests/editor-fields.php
```

```bash
.tmp/wordpress/wp eval-file wordpress/dealstate-theme/tests/site-pages.php dev-skyline
```

```bash
WP_ELEMENTOR=4.4.3 WP_ADMIN_PASS=admin-test-pass scripts/wordpress-test.sh 8090
```

```bash
node scripts/qa-elementor.mjs --design dev-skyline --password admin-test-pass --shots qa-shots/elementor
```

Lighthouse on a mobile profile (home and a detail page, EN and AR; fails below 90 in any category). PHP's
built-in server sends no compression or cache headers, so the script puts a small gzip proxy in front of it, as
Apache or LiteSpeed would. It uses `npx lighthouse@12` unless `LIGHTHOUSE_BIN` names a Lighthouse binary:

```bash
node scripts/lighthouse-theme.mjs --design dev-skyline --out lighthouse
```

PHP's built-in server does not hand `.xml` addresses to WordPress, so `/wp-sitemap.xml` answers 404 there (it works
on Apache, LiteSpeed and nginx).

CI runs all of this on PHP 8.0 and 8.3 for the ten designs (job `wordpress`), with Elementor 4.4.3 active; the
Elementor editor test runs for `dev-skyline` and `agent-noir`, and Lighthouse on PHP 8.3 for the same two.

## How the PHP renderer matches the Node renderer

`inc/Render` is a line-by-line port of `packages/renderer/src` (`strings.ts` → `Locale`, `content-vm.ts` →
`ContentViews`, `forms-vm.ts` → `FormView`, `section-vm.ts` → `SectionView`, `render.ts` → `Site`). A change
to one needs the same change to the other; the parity test fails until they agree.

- **Formatting** is plain PHP, so the theme does not need the intl extension: grouping, decimal rounding,
  Arabic-Indic digits and separators, the riyal sign and direction marks, month names and CLDR plural rules as
  Node's ICU gives them. Floats print in their shortest form whatever the host's `serialize_precision`.
- **Views** go through JSON on their way to mustache.php, as the fixtures do, so lists, empty objects and
  missing values behave as in JavaScript.

- **Escaping**: the same five characters (`& < > " '`), so URLs keep `/` and `=` as in the static pages.
- **Lists**: a non-empty list is a `ViewList` with a `length` (the templates use `{{#items.length}}`); an empty
  one stays an empty array, so `{{^items}}` works.
- **"0"**: true in JavaScript, false in PHP; it is wrapped so `{{#value}}` behaves the same.
- **Whitespace**: mustache.js drops a line holding only tags even when it holds several, and indents an inline
  partial by the text before it. The build gives the PHP copy one tag per line and pre-indented partial copies
  (`packages/publisher/src/theme.ts`), so the output matches byte for byte.
