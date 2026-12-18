# DealState WordPress theme (Format B)

The WordPress form of a DealState site: the same ten designs as the static sites, in English and Arabic,
rendered from **the same Mustache templates** (with [mustache.php](https://github.com/bobthecow/mustache.php))
and styled by the same CSS. It needs the **livix-saas** plugin, which connects the site to the ERP: properties,
projects and leads reach the ERP through it. The plan is in [docs/ARCHITECTURE.md §7](../../docs/ARCHITECTURE.md).

Status: **W0** (scaffold). The front page shows the chosen design's demo home page; the theme's own pages,
content model, Elementor widgets, forms and demo importer follow in W1–W8.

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

This writes `dist/`, the parity fixtures in `out/theme-fixtures/` and the release ZIP `out/theme/dealstate-theme.zip`.

## Tests

The templates must give the same HTML in PHP as in Node. This renders every view of every demo site with
mustache.php and compares it with what mustache.js gave (1,186 views):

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

## How the PHP renderer matches mustache.js

- **Escaping**: the same five characters (`& < > " '`), so URLs keep `/` and `=` as in the static pages.
- **Lists**: a non-empty list is a `ViewList` with a `length` (the templates use `{{#items.length}}`); an empty
  one stays an empty array, so `{{^items}}` works.
- **"0"**: true in JavaScript, false in PHP; it is wrapped so `{{#value}}` behaves the same.
- **Whitespace**: mustache.js drops a line holding only tags even when it holds several, and indents an inline
  partial by the text before it. The build gives the PHP copy one tag per line and pre-indented partial copies
  (`packages/publisher/src/theme.ts`), so the output matches byte for byte.
