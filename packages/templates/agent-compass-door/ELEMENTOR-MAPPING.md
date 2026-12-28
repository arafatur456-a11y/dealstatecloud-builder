# Compass Door (`agent-compass-door`) in WordPress and Elementor

Compass Door is a native design of the builder. Its sections are Mustache templates, its look is `styles.css`, and
its behaviour comes from the shared runtime (`dsb.js`: door, currency, favourites, map pins, menus, carousel). The
WordPress theme (`wordpress/dealstate-theme`) renders the **same templates** with mustache.php, and
`tests/parity.php` checks that the PHP output is byte for byte what the static site gets (316 views and 64 pages
for this design). Change the design once and both formats follow.

The demo brand is **Dar Albusla / دار البوصلة**, a fictional brokerage selling in six countries. Its logo is the
design's own compass-needle monogram, which splits down the middle like a double door.

## 1. Install and import

1. Install the theme ZIP (`npm run build:theme -- --zip`) and, optionally, the free Elementor (tested with 4.4.3).
2. **Appearance → Import a demo → Compass Door**, or `wp dealstate import agent-compass-door`. This imports the 12
   listings, the 2 new developments with their units, the 6 countries, media, all 14 pages (each an Elementor page
   made of DealState widgets) and the brand settings, and sets Arabic as the main language.
3. Pages are served at `/ar/…` and `/en/…` with clean paths (no hash routing):

| Page            | Path                         | Page            | Path                       |
| --------------- | ---------------------------- | --------------- | -------------------------- |
| Home            | `/`                          | Countries       | `/countries/`              |
| Properties      | `/properties/`               | A country       | `/countries/<slug>/`       |
| A property      | `/properties/<slug>/`        | About us        | `/about/`                  |
| Projects        | `/projects/`                 | Knowledge base  | `/knowledge-base/`         |
| A project       | `/projects/<slug>/`          | Reviews         | `/reviews/`                |
| Off-market      | `/off-market/`               | Contact         | `/contact/`                |
| Services        | `/services/`                 | My account      | `/account/`                |

## 2. Language, direction, currency

- The flag menu in the top bar (🇸🇦 / 🇺🇸) links to the same page in the other language. Arabic pages carry
  `lang="ar" dir="rtl"`. The choice is remembered (`localStorage` `dsb:lang` and the cookie `NEXT_LOCALE`), and
  `/` sends a returning visitor to it. Every text of the design is in `i18n.json` in both languages.
- Directional pieces mirror in Arabic: arrows, the mega-menu and service cards, the door's panels, the switch
  knob and the map's labels. The map itself keeps its geography; only the callouts change side.
- **SAR / USD / EUR**: prices are stored in riyals. The switch shows `≈ $…` or `≈ €…` with the fixed rates in the
  header's `data-rates` attribute (`{"USD":0.2666,"EUR":0.2460}`), remembered in `localStorage` `dsb:currency`.
  Choosing SAR restores the exact text. Figures use tabular numbers and sit in `<bdi>`.

## 3. Global colours (`:root` variables)

Edited under **Customizer → Colours and fonts** (setting `dealstate_brand[color__agent-compass-door__<token>]`).

| Token         | Default   | CSS variable      | Used for                                                 |
| ------------- | --------- | ----------------- | -------------------------------------------------------- |
| `primary`     | `#D4955E` | `--c-primary`     | Copper-gold: buttons, pins, the door's monogram          |
| `accent`      | `#E2AC78` | `--c-accent`      | Light copper on dark: links, routes, prices on photos     |
| `surface`     | `#F6F2EB` | `--c-surface`     | Page background (sand)                                    |
| `text`        | `#0E0F10` | `--c-text`        | Body text                                                 |
| `ink`         | `#0E0F10` | `--c-ink`         | Charcoal bands: header, markets, door, footer             |
| `ink_soft`    | `#17181A` | `--c-ink_soft`    | Menus on dark                                             |
| `sand`        | `#F6F2EB` | `--c-sand`        | Text on dark, the mega-menu                               |
| `sand_deep`   | `#EBE3D6` | `--c-sand_deep`   | The services board                                        |
| `copper_deep` | `#8A5226` | `--c-copper_deep` | Copper text on sand (eyebrows, links), AA contrast        |

## 4. Fonts

| Language | Headings | Body                 |
| -------- | -------- | -------------------- |
| Arabic   | Cairo    | IBM Plex Sans Arabic |
| English  | Fraunces | DM Sans              |

Self-hosted WOFF2 (no Google Fonts request), chosen under **Customizer → Colours and fonts**.

## 5. Header and footer

The header (top bar with phone, email, About us, Knowledge base, the currency switch and the flags; the sticky bar
with logo, Properties, Projects, Off-market, Services, Contact, the favourites heart with its count and My account)
and the footer are the design's `partials/header.mustache` and `partials/footer.mustache`. They are not widgets:
they follow the site settings (logo, contact details, licences, social links) and the enabled pages.

The **Services mega-menu** lists the design's eight services (labels from `i18n.json`, `svcBrokerage` … `svcInternational`) in two columns
with icons, each linking to its card on the Services page (`/services/#brokerage` … `#international`), plus "All
services". To change the wording of the services themselves, edit the **Services board** widget (below); the menu
labels are design strings, changed in `i18n.json`.

## 6. Widgets and their fields

Widget name = `dsb-<section type>`. Text in both languages is `<key>__ar` / `<key>__en`; a link is
`<key>__label__ar`, `<key>__label__en` and `<key>__href`; a listing picker is `<key>__ids`, `__filter`, `__sort`,
`__limit`; images, numbers, selects, toggles and forms are `<key>`; lists repeat the same names in each item.
`*` = required.

| Widget                | Pages                                         | Fields (keys)                                                                                                                                 |
| --------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `dsb-cd-hero`         | home                                          | `eyebrow`, `title`*, `intro`, `image`, `imageAlt`, `waterfrontLabel`, `waterfrontFeature` (select: sea_view, pool, garden, city_view). The search's Location, Type, Rooms, Floor area and Price options come from the listings |
| `dsb-cd-offmarket`    | home, off-market, services, about             | `eyebrow`, `title`*, `text`, `cta` (link, e.g. `#callback`), `image`, `imageAlt`, `listedLabel`, `listedShare`, `listedText`, `offLabel`, `offShare`, `offText` |
| `dsb-cd-markets`      | home, countries, about, services              | `eyebrow`, `title`, `intro`, `cta`, `map` (image: the dotted world map), `spotlightLabel`. Pins and the spotlight cards are the **Countries** (below) |
| `dsb-cd-featured`     | home, off-market, countries, about, reviews, services | `eyebrow`, `title`, `intro`, `cta`, `items` (listings: ids, filter, sort, limit)                                                  |
| `dsb-cd-services`     | home, services, about, off-market             | `eyebrow`, `title`, `intro`, `items[]` → `key` (anchor id, e.g. `brokerage`), `icon` (select of 8 icons), `title`, `text`, `link` ("Ask about this") |
| `dsb-cd-developments` | home, projects, countries, about              | `eyebrow`, `title`, `intro`, `cta`, `items` (projects: ids, filter, sort, limit)                                                              |
| `dsb-cd-reviews`      | home, reviews, about, services, off-market    | `eyebrow`, `title`, `intro`, `score` (text, e.g. 5.0), `rating` (number, stars), `source` (e.g. "Google · 214 reviews"), `cta`, `items[]` → `quote`, `name`, `role`, `rating` |
| `dsb-cd-door`         | home, about, services, off-market, countries, reviews | `title`*, `text`, `cta`, `image` (the view behind the door), `imageAlt`, `logo` (image on the panels; empty = the compass monogram), `speed` (0.6–2), `height` (scroll length in vh, 200–240), `editorOpen` (toggle) |
| `dsb-cd-country`      | country                                       | `back`, `citiesTitle`, `projectsTitle`, `listingsTitle`, `empty`                                                                              |
| `dsb-cd-account`      | account                                       | `title`*, `intro`, `cta`, `note`, `savedTitle`, `empty`, `source` (listings the saved hearts are matched against)                            |

Shared widgets used by the demo: `dsb-page-hero`, `dsb-listings-grid` (with this design's area and waterfront
filters), `dsb-property-hero`, `dsb-property-details`, `dsb-mortgage`, `dsb-projects-grid`, `dsb-project-hero`,
`dsb-project-overview`, `dsb-project-gallery`, `dsb-unit-types`, `dsb-payment-plan`, `dsb-about-split`,
`dsb-stats`, `dsb-faq`, `dsb-rich-text`, `dsb-cta-banner`, `dsb-contact-details` and `dsb-lead-form`.

### The door in the editor

The door opens as the visitor scrolls through a tall band (`height` vh) with a sticky stage: the two panels split
the monogram and slide outward (to the left and right in English, mirrored in Arabic), the view behind zooms back,
and from 75% the words and the button appear. With reduced motion the band is short and the door is open at once.
Inside the Elementor editor the door stays open while **Open while editing** (`editorOpen`) is on, so the text and
button can be edited; turn it off to preview the closed door. `speed` scales how fast it opens.

## 7. Countries

**Countries** in the WordPress admin menu (post type `dsb_country`) holds the markets: name and tagline (both languages), summary,
picture, the cities it covers and the map pin (latitude, longitude). A country's page lists the projects and
listings whose city is one of its cities (matched on the English city name). The map places pins with
`x = (lng + 180) / 360`, `y = (80 − lat) / 140` over the 360 × 140 dotted map; routes are drawn from the first
country to the others.

## 8. Forms → ERP

All forms post to the theme's lead endpoint, which writes the contact and deal through the ERP plugin (on a static
site: the PHP ERP bridge). The ERP secret is never sent to the browser.

| Form                | Purpose             | Fields                                         | ERP                                              |
| ------------------- | ------------------- | ---------------------------------------------- | ------------------------------------------------ |
| `callback`          | `contact`           | name*, phone*, where (city), what you look for | category `buyer`, stage `hot`, tag `callback`    |
| `viewing`           | `viewing`           | name*, phone*, preferred day (property page)   | category `buyer`, stage `hot`, tag `viewing`     |
| `register-interest` | `register-interest` | name*, phone*, email, home type, consent (project page) | category `buyer`, stage `interested`, tag `website` |
| `valuation`         | `valuation`         | name*, phone*, property type, city, message    | category `owner`, stage `new`, tag `valuation`   |
| `contact`           | `contact`           | name*, phone*, email, message                  | category `buyer`, stage `new`, tag `contact`     |

## 9. Favourites and My account

The heart on a card saves the listing on the visitor's device (`localStorage` `dsb:favourites`); the header shows
the count, and **My account** lists the saved homes. Nothing is sent to the server until the visitor asks for a
callback. There is no login.

## 10. Media

Photographs are from Unsplash (see `MEDIA-CREDITS.md`), downloaded into `demo/media` with
`npm run media:unsplash -- fetch agent-compass-door`. The dotted world map is drawn by `demo/make-map.mjs` from
Natural Earth land polygons (public domain). Logos, favicon, monogram and floor plans are drawn by
`demo/make-demo.mjs`.
