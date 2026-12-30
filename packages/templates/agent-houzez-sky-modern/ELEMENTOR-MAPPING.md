# Sky Modern (`agent-houzez-sky-modern`) in WordPress and Elementor

Coastal brokerage. Rounded cards and pills, a tabbed search, a photo with a floating figure and a counter bar. The WordPress theme renders the same Mustache templates as the static site; `tests/parity.php` checks that
the pages are byte for byte the same.

The demo brand, **Marsa Homes / منازل المرسى**, is fictional, and so are its people, prices, reviews and figures.

## 1. Import

Either way gives the same site: 10 listings, 2 projects with 33 units, 4 agents, 9 pages in English
and Arabic, the forms, the pictures in the media library, and the brand settings.

- **Appearance → Import a demo** (the theme's own screen, no plugin needed), or `wp dealstate import agent-houzez-sky-modern`.
- **Appearance → Import Demo Data** with the plugin *One Click Demo Import*. The theme registers the demo in
  `demo-import.php` with its picture and filter categories.

### Package files (`demo-import/`)

| File | Holds |
| --- | --- |
| `content.xml` | WordPress export (WXR): pages with their Elementor layout, listings, projects, units, agents and terms |
| `customizer.dat` | Design, languages, digits and brand for the customizer import |
| `media.json` | Every picture: type, size, alternative text and photographer |
| `demo.json` | The pages with their widgets, and the forms with their fields |

`elementor/<page>.json` holds each page as an Elementor template (**Templates → Saved Templates → Import**), with
every widget's settings. The theme has no classic widget areas, so there is no separate widgets file: header, footer
and page parts are all sections. Written by `tests/demo-package.php` and `tests/elementor-templates.php`; run both, then
Prettier, after changing the demo. CI runs them with `--check`.

## 2. Language and currency

EN and عربي lead to the same page in the other language; layouts, sliders and arrows mirror. Prices are stored in
riyals and shown in SAR or USD at the fixed rate `bkRates` (`_core/i18n.json`, or override it in this design's
`i18n.json`).

## 3. Colours and fonts

**Customizer → Colours and fonts.** Colours: `primary` #006E9C, `surface` #FFFFFF, `text` #0A192F, `accent` #00A4E4, `navy` #0E243A, `cyan` #00B4D8. Fonts: en: heading: DM Sans, body: DM Sans, ar: heading: Tajawal, body: Tajawal.
`accent` is for fills, with dark text on it; `primary` is the deeper shade that stays readable as text on a light ground.

## 4. Widgets and their fields

Widget name = `dsb-<section type>`. Texts are `<key>__en` / `<key>__ar`; a link is `<key>__label__en`,
`<key>__label__ar`, `<key>__href`; a ref (which properties to show) is `<key>__ids`, `__filter`, `__sort`, `__limit`.
`[]` marks a list, `*` a required field.

| Widget | Section | Pages in the demo | Fields |
| --- | --- | --- | --- |
| `dsb-sm-hero` | Coastal hero | home | `eyebrow`, `title`*, `highlight`, `intro`, `image`* (image), `imageAlt`, `search` (toggle), `searchTabs` (toggle), `searchKeyword` (toggle), `searchType` (toggle), `searchCity` (toggle), `searchBeds` (toggle), `searchBaths` (toggle), `searchPrice` (toggle) |
| `dsb-sm-about` | About with a figure card | home, about | `eyebrow`, `title`*, `text`, `points[]` (`text`*), `cta` (link), `image`* (image), `imageAlt`, `figure` (number), `figureSuffix`, `figureLabel` |
| `dsb-broker-footer` | Footer columns | home, listings, property, projects, project, agent, contact, about, agents | `text`, `firstTitle`, `first[]` (`link`* (link)), `secondTitle`, `second[]` (`link`* (link)), `showContact` (toggle), `newsTitle`, `newsText`, `form` (form) |
| `dsb-agents-grid` | Team cards | agents | `eyebrow`, `title`, `intro`, `cta` (link), `layout`* (select), `people[]` (`photo`* (image), `name`*, `role`, `text`, `verified` (toggle), `phone` (link), `whatsapp` (link), `email` (link), `profile` (link)) |
| `dsb-agent-profile` | Agent profile | agent | `form` (form), `listingsTitle` |
| `dsb-feature-cards` | Icon features | home, about | `eyebrow`, `title`, `intro`, `layout`* (select), `columns`* (select), `cta` (link), `items[]` (`icon`* (select), `title`*, `text`, `link` (link)) |
| `dsb-form-band` | Form with text | contact, agents | `eyebrow`, `title`, `intro`, `points[]` (`text`*), `form`* (form) |
| `dsb-photo-tiles` | Photo tiles | home | `eyebrow`, `title`, `intro`, `cta` (link), `layout`* (select), `items[]` (`image`* (image), `title`*, `text`, `link` (link)) |
| `dsb-review-cards` | Client reviews | home, about, agents | `eyebrow`, `title`, `intro`, `layout`* (select), `items[]` (`quote`*, `name`*, `role`, `rating` (number), `photo` (image)) |
| `dsb-listings-slider` | Property slider | home | `eyebrow`, `title`, `intro`, `source` (ref), `cta` (link) |

Other shared widgets of this design: `dsb-page-hero`, `dsb-listings-grid`, `dsb-property-hero`, `dsb-property-details`, `dsb-mortgage`, `dsb-projects-grid`, `dsb-project-hero`, `dsb-project-overview`, `dsb-project-gallery`, `dsb-unit-types`, `dsb-payment-plan`, `dsb-lead-form`, `dsb-contact-details`, `dsb-cta-banner`, `dsb-stats`, `dsb-faq`, `dsb-about-split`.

The header, the legal line and the WhatsApp button follow the site settings and are not widgets.

## 5. Forms → ERP

| Form | Fields | Lead |
| --- | --- | --- |
| `enquiry` | name*, phone*, email, message | contact |
| `valuation` | name*, phone*, type, city, district, goal | valuation |
| `viewing` | name*, phone*, date | viewing |
| `contact` | name*, phone*, email, topic, message | contact |
| `newsletter` | name*, email* | contact |
| `register-interest` | name*, phone*, unit_type | register-interest |
