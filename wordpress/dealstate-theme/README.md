# DealState WordPress theme (Format B)

The WordPress form of a DealState site: the same eighteen designs as the static sites, in English and Arabic,
rendered from **the same Mustache templates** (with [mustache.php](https://github.com/bobthecow/mustache.php))
and styled by the same CSS. It needs the **livix-saas** plugin, which connects the site to the ERP: properties,
projects and leads reach the ERP through it. The plan is in [docs/ARCHITECTURE.md §7](../../docs/ARCHITECTURE.md).

Status: **W8, release 1.0.0** (hardening and release). `inc/Render` builds a page from a site's config and content (the same
shapes as the static sites, @dsb/schema) and renders it with the design's templates; `inc/Content` keeps listings
and projects in WordPress and sends them to the ERP through livix-saas; `inc/Site` gives the site its addresses,
settings, SEO tags and editable pages; `inc/Editor` makes each section an Elementor widget; `inc/Leads` takes the
site's lead forms into livix-saas; `Site\Importer` turns a fresh site into any of the ten demos;
`Render\Search` and `Site\Profiles` give the listing search and the agent and developer profiles. W8 reviewed
security and accessibility and packaged the release: see "Release" below and docs/RELEASE-CHECKLIST.md.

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

Until later modules: drafts have no preview on the site.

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
| Agent | a `dsb_agent` post (**Agents** in wp-admin) for a design with an `agent` page (Copper): name, role, region, languages and bio in both languages, portrait, FAL licence, phone, WhatsApp, email, figures and neighbourhoods, one `_dsb_agent_*` meta key each. Served at `/<lang>/agents/<slug>/` with the listings whose `_dsb_agent_slug` names it. Not sent to the ERP; a lead from the agent's page carries the agent in its notes |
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

## Forms and leads

Every lead form of a design (register interest, brochure, contact, viewing, valuation …, as the site config
defines them) posts to the theme's route `POST /wp-json/dealstate/v1/lead`. The route applies the same rules as
a static site's ERP bridge (`packages/bridge-php`):

- only pages of this site may post (the browser's `Origin`; more hosts through the filter `dealstate_lead_origins`);
- at most 8 requests per visitor in ten minutes and 300 for the whole site in an hour (429 after that; filter
  `dealstate_lead_limits`). The visitor is `REMOTE_ADDR`; behind a proxy or CDN, give the real address with the
  filter `dealstate_lead_client_ip`;
- a body of at most 32 KB;
- bots (the hidden `website` field filled, or the form sent in under 1.5 seconds) get the same answer as people,
  and nothing is stored; the count is in the option `dealstate_lead_spam`;
- each field is checked as the bridge checks it (`inc/Leads/Lead.php`: required fields, consent, Saudi and
  international phone numbers in E.164, email, the select's options, dates, lengths); errors come back per field
  and the page shows them at the field, in the page's language.

An accepted lead becomes a **contact** in livix-saas (`source` "website", the form's ERP category, the visitor's
name, phone and email, tags `website,<purpose>,<form>,<ERP tag>,<project>`, and notes in the site's main
language with the form, page, language, project, unit, the other answers and the campaign), written through the
plugin's own `livix_saas_contact_input()`. A form with an ERP stage also makes a **deal** at that stage, linked to
the contact. The plugin's audit queues both, and the plugin sends them to the ERP like contacts and deals entered
in WordPress; the theme never talks to the ERP and never holds its key. New contacts and deals belong to the
plugin's "registration owner" user. A phone number the plugin does not accept for contacts (not a Saudi mobile)
goes into the notes. Without the plugin, the route answers 503 and the visitor sees the form's error message, so
no lead is lost without anyone knowing.

**WhatsApp.** The WhatsApp button, footer and contact links use the number in the Customizer
(`https://wa.me/<number>`); on a property page the message names the property in the page's language.

## Search

The listings page's filters (purpose, type, city, bedrooms, price, words, sort) live in its address, as on the
static sites: `/en/properties/?city=Riyadh&beds=3&sort=price_asc`. The home page's search form opens that address.
In WordPress the **server applies them too** (`inc/Render/Search.php`, a port of the browser script's
`matches()` and `compare()`): the page arrives with the matching listings in order, the others hidden, the form
filled in and the count and empty message right. Search engines and visitors without JavaScript see the results,
and the browser script, which still filters as the visitor changes the form, changes nothing on load. Values a
filter does not offer are ignored, as a browser ignores them. Every listing is still on the page, so changing a
filter needs no reload. WordPress's own search (`/?s=villa`, a search widget) opens the listings search.

The static sites render the same templates: the new marks (`selected`, `hidden`, the search box's value) are left
out when no filter is asked for, so the static pages are byte for byte as before.

## Agent and developer profiles

(Content agents, the `dsb_agent` posts above, are a design's own pages. Their address goes first: an account
profile with the same address is not shown.)

A site can show its agents, agencies and developers. They are WordPress accounts with the website account roles
that livix-saas maps to ERP contact categories: **agent** profiles for `houzez_agent`, `houzez_agency` and
`houzez_marketer`, **developer** profiles for `houzez_developer` and `houzez_development` (filter
`dealstate_profile_kind` for other roles). The theme adds these roles when no theme or plugin has (livix-saas
gives accounts these roles but does not create them; without the role WordPress would drop it). They can only
read.

- **Users → Profile** (or the account's edit screen) has a **Public profile** section: show a public profile (off
  until ticked), name, title and "about" in English and Arabic, a photo (for those who may upload; otherwise an
  administrator adds it), phone, WhatsApp, whether to show the email address and, for agents, the FAL licence.
  Phone, WhatsApp and the licence use the meta keys livix-saas reads (`phone`, `whatsapp`, `val_number`), so the
  ERP contact gets them too.
- The listing and project editors have an **Agent and developer** box. A project's units follow the project.
- The profile is at `/en/agents/<name>/` or `/en/developers/<name>/` (and `/ar/…`), only while the account has
  chosen a public profile and is not waiting for approval in livix-saas (`livix_pending_approval`). Anything else
  is the 404 page, and nothing links to it.
- The page is made of the design's own sections, so it matches the rest of the site: the page heading
  (`page-hero`: the name as the page's `h1`), then `agent-bio` (agent designs: photo, title, about, the number of
  listings and projects, call and WhatsApp buttons, the FAL licence) or `about-split` (developer designs), then
  the person's listings (`listings-grid`) and projects (`projects-grid`) where the design has them. Its title,
  description, social image and JSON-LD (`RealEstateAgent` or `Organization`) are the person's. A profile without
  a photo shows a neutral silhouette (`assets/profile.svg`), never the site owner's portrait.
- A **listing** with an agent shows "Your agent" (photo, name linked to the profile, title) in its enquiry card,
  and its call and WhatsApp buttons reach that agent (the site's own numbers when the agent has none). A
  **project** lists its developer and agent in its key facts. Leads from the forms still go to the site's
  livix-saas as before.
- Public profiles are in the theme's sitemap, in each language.

## Importing a demo

**Appearance → Import a demo** shows the eighteen designs. **Import** (after a confirmation) makes the site that
design's demo, the same site as its static demo (Format A), in English and Arabic:

- **media**: every image and brochure the demo uses is copied from the theme into the media library (SVG
  included: the importer adds the files itself, so WordPress's upload filter does not refuse them; size from the
  `viewBox`). The pages, listings and settings then point to the library (`wp:<id>`), so each image can be
  replaced there;
- **projects, units and listings** of the demo, in the demo's order;
- **pages**: every page of the design as a site page, with its sections as Elementor widgets (editable at once in
  Elementor, Appearance → Site pages). A page already made for the design is replaced by the demo's;
- **settings**: the design, languages and digits, the brand (name, logo, contacts, social links, as the demo's),
  the site title and tagline; the design's own colour and font changes are cleared.

The import runs in short steps in the browser (20 images per step), so it finishes on shared hosting with short
time limits; it shows its progress and a link to the site when it is done. Importing again first removes the
earlier demo's listings, projects and units (only those the importer made, marked `_dsb_demo`) and reuses the
images already in the library, so nothing is duplicated. Listings and projects you made yourself are kept.

**Remove the demo listings and projects** (same screen) deletes what the importer made, so the demo never
reaches a linked ERP for long: the livix-saas plugin sends every published listing to the ERP, and the screen says
so when the plugin is active. Import the demo before linking the site, or remove it before going live.

**Menus** need no import: the header menu follows the design's pages (home, projects, listings, about, contact)
as on the static sites, so it matches the demo without a WordPress menu.

From the command line (for example on a new server):

```bash
wp dealstate import dev-skyline
```

`--map=<file>` writes the media that were imported (`{"media/…": {"id": …, "url": …}}`). The hook
`dealstate_demo_imported` (design, media map) runs at the end. Importing needs `edit_theme_options`,
`publish_pages` and `upload_files`.

On the theme's pages, the theme switches off Elementor's "optimized image loading" output buffer, which would
add a second `loading` attribute to images the templates already mark; Elementor's own pages keep it.

### With the One Click Demo Import plugin

The four broker designs (`agent-houzez-crm-blue`, `-olive-editorial`, `-sky-modern`, `-amber-pro`) are also offered in
that plugin's panel, **Appearance → Import Demo Data**, with a picture and filter categories. `demo-import.php` lists
them; `inc/Site/DemoPackages.php` registers them with `ocdi/import_files`. The plugin reads the package's `content.xml`
(WXR) and `customizer.dat`, then the theme's importer completes the same posts: pictures go to the media library, and
pages, listings and brand point at them. Long imports continue over several requests. The result is the same as the
theme's own import, a second import adds nothing twice, and the site's own listings are kept.

    php wordpress/dealstate-theme/tests/demo-package.php <design> packages/templates/<design>/demo-import [--check]
    npx tsx scripts/wp-ocdi-test.ts --password <admin password> [design...]

The first writes (or checks) a package; the second imports through the plugin's panel in a browser.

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

Leads:

- `tests/lead-parity.php` (no WordPress needed, after `npm run build:theme`): the theme's lead checks against the
  static sites' ERP bridge: each demo's forms equal the bridge's `forms.json`, phone numbers normalise the same,
  and for every form of every demo a valid submission and broken ones (empty, too long, wrong kinds, bad phone,
  email, date or option, control characters, invalid UTF-8, no consent, unknown form) give the same errors, or
  the same lead, notes, tags and deal title (about 2,500 checks).
- `scripts/wp-lead-test.ts <plugin folder>`: in a browser, every lead form on the pages of `dev-skyline` and
  `agent-noir` is filled and sent, plus one in Arabic with Arabic-Indic digits; each must be a contact (and a deal
  at the form's stage) in the plugin and reach the mock ERP through the plugin's push. Then: a filled honeypot
  and a too-fast form are answered but not stored, a phone the server refuses shows at its field, another
  site's origin gets 403, the 9th request in ten minutes 429, and without the plugin the visitor sees an error
  (503). It also checks the WhatsApp links. Run it with the real livix-saas folder locally; CI uses the stand-in.

```bash
php wordpress/dealstate-theme/tests/lead-parity.php
```

```bash
npx tsx scripts/wp-lead-test.ts ../livix-crm-frontend/wordpress/livix-saas --shots qa-shots/leads
```

Demo import:

- `scripts/wp-import-test.ts --password <admin password> [design …]`: for each design, WordPress is reinstalled
  (database reset), the demo imported with `wp dealstate import`, and then: every media file is in the library,
  every page is a site page with Elementor data, the projects and listings are the demo's, the settings name the
  design and the library's logo, and **every page of the demo (EN/AR, and the 404) is compared with the static
  demo's**: the body byte for byte and the head's title, description, social tags, canonical/alternate links
  and JSON-LD (after mapping the media addresses, the site address and the year; on a property page the
  WhatsApp message names the post ID, the static site the demo's number). Importing again must add nothing.
  Then, on a fresh site with a listing of its own, the admin screen imports `agent-noir` and then `dev-oasis` in a
  browser, and "Remove the demo listings and projects" must leave only the own listing. It reinstalls WordPress,
  so run it last.

Search and profiles:

- `scripts/wp-search-test.ts --password <admin password>`: on `agent-noir`, `agent-coast` and `agent-metro`, about
  150 searches each, in English and Arabic: every option of every filter, words from the listings (also in capitals
  and with spaces), unknown and broken values (including markup, which must come back escaped) and two dozen mixed
  filters. For each, the page WordPress sends must show what the browser script shows (same listings in the same
  order, the others hidden, same count, empty state, chosen options and words), the script must keep the order,
  and the results must be those of the runtime's own `matches()` and `compare()`. Also: a page without
  JavaScript shows only the results, the home page's search form opens the filtered listings, and `?s=` goes to
  the search. Then profiles: on `agent-noir`, the profile fields filled on an account screen and the agent chosen
  in the listing editor (in a browser); the profile in both languages (heading, title, FAL licence, call and
  WhatsApp, its listings, JSON-LD), the listing's link to it with the agent's phone, and that a profile that is
  not public, waits for approval, is asked for under the other kind or does not exist is not found and not
  linked; the sitemap lists public profiles only. On `dev-oasis`, a developer's profile with its projects and the
  projects' links to it.

```bash
npx tsx scripts/wp-search-test.ts --password admin-test-pass --shots qa-shots/search
```

```bash
npx tsx scripts/wp-import-test.ts --password admin-test-pass --shots qa-shots/import
```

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

CI runs all of this on PHP 8.0, 8.1, 8.2 and 8.3 for the eighteen designs (job `wordpress`), with Elementor 4.4.3
active; the Elementor editor test runs for `dev-skyline` and `agent-noir`, and Lighthouse on PHP 8.3 for the same
two.

## Release

`npm run build:theme -- --zip` writes `out/theme/dealstate-theme.zip` (version in `style.css`, `functions.php`
and `readme.txt`; changelog and credits in `readme.txt`). Before a release:

- **Accessibility**: `qa-theme.mjs` runs axe-core (WCAG 2.1 A and AA) on every page type of the design in both
  languages, and `qa-wp-admin.mjs` on the theme's admin markup (listing and project editor boxes, "Site pages",
  "Import a demo", an agent's profile fields) with the admin in English and in Arabic. No violations allowed.
- **Coding standards and security**: `tools/phpcs` (WordPress Coding Standards security, database and i18n
  sniffs, PHP 8.0+ compatibility); CI job `theme-standards`. The review of every entry point is in
  docs/SECURITY.md.

  ```bash
  cd tools/phpcs && composer install && vendor/bin/phpcs
  ```

- **Theme Check**: `scripts/theme-check.sh` runs the WordPress.org review plugin on the unpacked ZIP and fails
  on any REQUIRED result except the accepted ones: the theme registers its own content types, taxonomies and
  the agent and developer roles (it is set up by DealState, not offered in the WordPress.org directory), and
  sets `serialize_precision` for one `json_encode` call so numbers match the JavaScript runtime.
- **The ZIP itself**: `scripts/wp-zip-test.sh` unpacks it into a theme folder of its own on the test WordPress
  (never the `dealstate-theme` folder, which links to the source), activates it with no settings, imports a demo
  with WP-CLI and fetches its pages, stylesheet, fonts and runtime. It also checks that the ZIP holds `readme.txt`,
  the screenshot and Composer's autoloader, and no tests or Composer files.

```bash
npm run build:theme -- --zip
scripts/theme-check.sh
scripts/wp-zip-test.sh
```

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
