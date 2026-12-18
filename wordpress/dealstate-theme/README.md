# DealState WordPress theme (Format B)

The WordPress form of a DealState site: the same ten designs as the static sites, in English and Arabic,
rendered from **the same Mustache templates** (with [mustache.php](https://github.com/bobthecow/mustache.php))
and styled by the same CSS. It needs the **livix-saas** plugin, which connects the site to the ERP: properties,
projects and leads reach the ERP through it. The plan is in [docs/ARCHITECTURE.md §7](../../docs/ARCHITECTURE.md).

Status: **W1** (PHP renderer). `inc/Render` builds a page from a site's config and content (the same shapes
as the static sites, @dsb/schema) and renders it with the design's templates. The front page shows the chosen
design's demo home page this way; the theme's own pages, content model, Elementor widgets, forms and demo
importer follow in W2–W8.

## Requirements

- WordPress 6.2 or later, PHP 8.0 or later (the plugin's own floor)
- The livix-saas plugin, activated and linked to the ERP from its "Link this site" screen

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
`dsb`/`dsb` that may create the database `dsb_wp`) and a browser check of the front page in both languages:

```bash
scripts/wordpress-test.sh 8090
```

```bash
.tmp/wordpress/wp theme mod set dealstate_design agent-noir
```

```bash
node scripts/qa-theme.mjs --design agent-noir --shots qa-shots/theme
```

CI runs all of this on PHP 8.0 and 8.3 for the ten designs (job `wordpress`).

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
