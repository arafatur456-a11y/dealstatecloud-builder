# Emarat Floors (`dev-emarat-floors`) in WordPress and Elementor

Emarat Floors is a native developer design of the builder. Its sections are Mustache templates, its look is
`styles.css`, and its behaviour comes from the shared runtime (`dsb.js`: scroll stage, drifting strips, tabs,
currency, menus, the callback drawer). The WordPress theme (`wordpress/dealstate-theme`) renders the **same
templates** with mustache.php, and `tests/parity.php` checks that the PHP output is byte for byte what the static
site gets. Change the design once and both formats follow.

The demo brand is **Dar Altawabiq / دار الطوابق** ("house of floors"), a fictional Saudi developer with four
projects known by their codes: C2 Residences and C5 Tower in Riyadh, E4 Lagoon Villas on the Red Sea coast and
EA 04 Highland Chalets in the Asir highlands. Its logo is the design's own stepped "four floors" mark. Figures are
illustrative.

## 1. Install and import

1. Install the theme ZIP (`npm run build:theme -- --zip`) and, optionally, the free Elementor (tested with 4.4.3).
2. **Appearance → Import a demo → Emarat Floors**, or `wp dealstate import dev-emarat-floors`. This imports the 4
   projects with their units floor by floor, the 2 destinations, the 4 articles, media, all 11 pages (each an
   Elementor page made of DealState widgets) and the brand settings, and sets Arabic as the main language.
3. Pages are served at `/ar/…` and `/en/…` with clean paths (no hash routing):

| Page              | Path                     | Page          | Path                     |
| ----------------- | ------------------------ | ------------- | ------------------------ |
| Home              | `/`                      | A destination | `/destinations/<slug>/`  |
| Corporate         | `/corporate/`            | Careers       | `/careers/`              |
| Projects          | `/projects/`             | Media centre  | `/media/`                |
| A project         | `/projects/<slug>/`      | An article    | `/insights/<slug>/`      |
| Upcoming projects | `/upcoming-projects/`    | Contact       | `/contact/`              |
| Enquire           | `/enquire/`              |               |                          |

## 2. Language, direction, currency

- The flag menu in the header (🇸🇦 / 🇺🇸) links to the same page in the other language. Arabic pages carry
  `lang="ar" dir="rtl"`. Every text of the design is in `i18n.json` in both languages.
- Sideways motion mirrors in Arabic through one variable, `--ef-dir` (1 in English, −1 in Arabic): the floor
  entry's pan, the two drifting strips, arrows and the callback drawer. Numbers sit in `<bdi>` with tabular
  figures, so prices, areas and dates read left to right inside Arabic sentences.
- **SAR / USD / AED / EUR**: prices are stored in riyals. The header menu (and, on phones, the switch inside the
  menu) shows `≈ $…`, `≈ AED …` or `≈ €…` with the fixed rates in its `data-rates` attribute
  (`{"USD":0.2666,"AED":0.9793,"EUR":0.2460}`), remembered in `localStorage` `dsb:currency`. Choosing SAR
  restores the exact text.

## 3. Global colours (`:root` variables)

Edited under **Customizer → Colours and fonts** (setting `dealstate_brand[color__dev-emarat-floors__<token>]`).

| Token         | Default   | CSS variable      | Used for                                                     |
| ------------- | --------- | ----------------- | ------------------------------------------------------------ |
| `primary`     | `#C8A25A` | `--c-primary`     | Gold: buttons, the Enquire pill, active tabs' labels          |
| `accent`      | `#D4AF37` | `--c-accent`      | Bright gold on forest: the scene lines, links                 |
| `surface`     | `#F5F1E8` | `--c-surface`     | Page background (ivory)                                       |
| `text`        | `#0B281F` | `--c-text`        | Body text                                                     |
| `forest`      | `#0B281F` | `--c-forest`      | Header, strips, footer, the article band                      |
| `forest_deep` | `#071D16` | `--c-forest_deep` | Veils over photographs, the rail                              |
| `ivory`       | `#F5F1E8` | `--c-ivory`       | Text on forest                                                |
| `ivory_deep`  | `#EAE3D2` | `--c-ivory_deep`  | The destinations band                                         |
| `gold`        | `#C8A25A` | `--c-gold`        | Rules, badges, the stage's step marks                         |
| `gold_bright` | `#D4AF37` | `--c-gold_bright` | Hover states on forest                                        |
| `gold_deep`   | `#7A5A1E` | `--c-gold_deep`   | Gold text on ivory (eyebrows, table heads), AA contrast       |

## 4. Fonts

| Language | Headings           | Body                 |
| -------- | ------------------ | -------------------- |
| Arabic   | Amiri              | IBM Plex Sans Arabic |
| English  | Cormorant Garamond | Manrope              |

Self-hosted WOFF2 (no Google Fonts request), chosen under **Customizer → Colours and fonts**.

## 5. Header, footer and the contact rail

The header (logo; Home, Corporate, Projects, Upcoming Projects, Careers, Media, Contact; the currency menu, the
flag menu and the **Enquire Now** pill) and the footer (brand, Company, Homes, Visit us and Follow us columns,
licences and the currency note) are the design's `partials/header.mustache` and `partials/footer.mustache`.
They are not widgets: they follow the site settings (logo, contact details, licences, social links) and the
enabled pages. The header is transparent over a photograph at the top of the page and turns solid forest once the
page scrolls; below 1080 px the links fold into a menu.

The **contact rail** (`partials/ef-rail.mustache`) holds WhatsApp, Call and the site's social links. On wide
screens it sits at the screen's inline end (right in English, left in Arabic) and content is kept clear of it; on
phones it becomes a bottom bar and the page reserves room for it, so it never covers a form or its button. **Call**
opens a drawer (`<dialog>`) with the phone number, WhatsApp, opening hours and a link to the Request a Callback
form on the Enquire page (`/enquire/#callback`). The shared floating WhatsApp button is hidden in this design.

## 6. Widgets and their fields

Widget name = `dsb-<section type>`. Text in both languages is `<key>__ar` / `<key>__en`; a link is
`<key>__label__ar`, `<key>__label__en` and `<key>__href`; a project picker is `<key>__ids`, `__filter`, `__sort`,
`__limit`; images, selects, toggles and forms are `<key>`; lists repeat the same names in each item.
`*` = required.

| Widget               | Pages                                                         | Fields (keys)                                                                                                                                         |
| -------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dsb-ef-floor-entry` | home                                                          | `eyebrow`, `title`*, `cue`, `facadeTitle`, `facadeText`, `interiorTitle`, `interiorText`, `cta`, `exterior`*, `exteriorAlt`, `facade`*, `facadeAlt`, `interior`*, `interiorAlt`, `length` (select: short, medium, long), `preview` (select: play, exterior, facade, interior) |
| `dsb-ef-luxury`      | home, projects, corporate, project (repeatable)               | `eyebrow`, `title`, `intro`, `cta`, `items[]` → `image`*, `alt`, `title`*, `caption`                                                                  |
| `dsb-ef-customize`   | home, project, corporate                                      | `eyebrow`, `title`, `intro`, `cta`, `upper[]` and `lower[]` → `image`*, `alt`, `label`                                                                |
| `dsb-ef-residences`  | home, projects, upcoming, destination                         | `eyebrow`, `title`, `intro`, `items` (projects: ids, filter, sort, limit; up to 8 tabs), `viewLabel`, `enquire` (link)                                |
| `dsb-ef-destinations`| home, projects, upcoming, destination, corporate              | `eyebrow`, `title`, `intro`, `linkLabel`. The cards are the **Destinations** (below)                                                                 |
| `dsb-ef-destination` | destination                                                   | `eyebrow`, `galleryTitle`, `projectsTitle`, `cta`                                                                                                     |
| `dsb-ef-location`    | home, projects, corporate, contact, project, upcoming         | `eyebrow`, `title`, `intro`, `image`, `imageAlt`, `pillars[]` (up to 3) → `figure`*, `title`*, `text`; `cta`                                          |
| `dsb-ef-insights`    | home, media, insight, corporate                               | `eyebrow`, `title`, `intro`, `cta`, `count` (select: three, six, all). The cards are the **Insights** (below); on an article page, the others         |
| `dsb-ef-insight`     | insight                                                       | `backLabel`, `ctaTitle`, `cta`                                                                                                                        |
| `dsb-ef-callback`    | every page (repeatable)                                       | `eyebrow`, `title`, `intro`, `form`*, `image`, `imageAlt`, `showContact` (toggle), `note`                                                             |
| `dsb-ef-careers`     | careers                                                       | `eyebrow`, `title`, `intro`, `openings[]` → `title`*, `department`, `location`, `type` (select: full_time, part_time, contract, internship), `summary`; `note` (under the list; it also stands alone when nothing is open), `applyLabel`, `formTitle`, `form` |
| `dsb-ef-milestones`  | corporate, home                                               | `eyebrow`, `title`, `intro`, `items[]` → `year`* (one value for both languages), `title`*, `text`                                                     |

Shared widgets used by the demo: `dsb-page-hero`, `dsb-about-split`, `dsb-stats`, `dsb-project-hero`,
`dsb-project-overview`, `dsb-project-gallery`, `dsb-unit-types`, `dsb-payment-plan`, `dsb-construction-progress`,
`dsb-contact-details`, `dsb-faq` and `dsb-cta-banner` (also available: `dsb-projects-grid`, `dsb-brochures`,
`dsb-lead-form`, `dsb-rich-text`).

### The floor entry in the editor

The home page opens with a tall band (`length`: short 260vh, medium 290vh, long 320vh) holding a 100vh sticky
stage, moved only with `transform`, `clip-path` and `opacity` so it stays at 60 fps:

1. **0–30%**: the exterior, with the title and the scroll cue.
2. **30–65%**: the camera pans sideways (the other way in Arabic) and zooms into the facade; "Designed With
   Quality That Lasts" gives way to "Creating Value For Years To Come".
3. **65–100%**: a window opens from the middle of the facade into the sunlit interior, with its title, text and
   button.

With reduced motion (or no JavaScript) the three scenes stand one after another at normal height. Inside the
Elementor editor the stage holds the scene chosen in **preview** (`exterior`, `facade` or `interior`), so each
scene's text can be edited in place; `play` previews the scroll.

The two strips (**Luxury Redefined** and **Customize Your Interior**) drift sideways as the page scrolls, the
customize rows in opposite directions; on phones and with reduced motion they become rows that scroll by touch.

## 7. Destinations and insights

**Destinations** in the WordPress admin menu (post type `dsb_destination`) holds the holiday-home places: name,
category (e.g. Mountain, Beach & lake), tagline, summary, picture, gallery, the cities it covers and its map pin.
A destination's page lists the projects whose city is one of its cities (matched on the English city name).

**Insights** (post type `dsb_insight`) holds the articles: title, category, date, excerpt, body (a blank line
starts a paragraph), picture and author. The reading time is worked out from the body.

## 8. Forms → ERP

All forms post to the theme's lead endpoint, which writes the contact and deal through the ERP plugin (on a static
site: the PHP ERP bridge). The ERP secret is never sent to the browser.

| Form                | Purpose             | Fields                                                    | ERP                                                 |
| ------------------- | ------------------- | --------------------------------------------------------- | --------------------------------------------------- |
| `callback`          | `contact`           | name*, mobile*, project, best time to call*, consent      | category `buyer`, stage `new`, tag `callback`       |
| `register-interest` | `register-interest` | name*, mobile*, email, home type, consent (project page)  | category `buyer`, stage `interested`, tag `website` |
| `brochure`          | `brochure`          | name*, mobile*, email                                      | category `buyer`, stage `new`, tag `brochure`       |
| `contact`           | `contact`           | name*, mobile*, email, project, message                   | category `buyer`, stage `new`, tag `contact`        |
| `careers`           | `contact`           | name*, mobile*, email*, role*, about you                  | category `employee`, tag `careers`                  |

## 9. Media

Photographs are from Unsplash (see `MEDIA-CREDITS.md`, which lists every photo with its photographer and its
English and Arabic alt text in `demo/unsplash.json`), downloaded into `demo/media` with
`npm run media:unsplash -- fetch dev-emarat-floors` (the key comes from `UNSPLASH_ACCESS_KEY` in the environment
and is never stored in the repository). Logos, favicon and floor plans are drawn by `demo/make-demo.mjs`.
