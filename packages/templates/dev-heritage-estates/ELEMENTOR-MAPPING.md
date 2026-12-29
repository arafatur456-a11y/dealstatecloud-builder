# Heritage Estates (`dev-heritage-estates`) in WordPress and Elementor

Heritage Estates is a native developer design of the builder: Mustache templates in `sections/` and `partials/`, the
look in `styles.css`, behaviour from the shared runtime (carousel, currency, listings filter, forms). The WordPress
theme renders the **same templates**; `tests/parity.php` checks its pages are byte for byte the static site's.

The demo brand, **Heritage Estates / تراث العقارية**, is fictional, and so are its people, prices and figures.

## 1. Install and import

1. Install the theme ZIP (`npm run build:theme -- --zip`) and, optionally, the free Elementor (4.4.3 is the version CI uses).
2. **Appearance → Import a demo → Heritage Estates**, or `wp dealstate import dev-heritage-estates`. This imports
   the 10 properties, the 5 projects with their units, media, the 7 pages (each an Elementor page made of DealState
   widgets) and the brand settings. Another design's demo listings are replaced; your own are kept.
3. Pages are served at `/ar/…` and `/en/…`: `/`, `/properties/`, `/properties/<slug>/`, `/projects/`,
   `/projects/<slug>/`, `/about/`, `/contact/`. There is no resources page.

### Elementor template files

`elementor/<page>.json` holds each demo page as an Elementor template (**Templates → Saved Templates → Import**).
They need this theme with this design active, because the widgets are the theme's. Elementor downloads the pictures
while importing, so write the files again for your own address first:

```bash
php wordpress/dealstate-theme/tests/elementor-templates.php dev-heritage-estates <folder> https://www.example.com
```

The committed copies use `https://your-site.example`. After changing the demo, run it with the folder `elementor`
and no address, then Prettier. The one-click import does not use these files.

## 2. Language, direction, currency

- 🇺🇸 EN and 🇸🇦 AR in the top bar and the phone menu lead to the same page in the other language (`lang` and `dir`
  are set on `<html>`). Sliders, grids and arrows mirror in Arabic. Interface texts are in `i18n.json`.
- SAR (default), USD, EUR and MUR. Prices are stored in riyals; the fixed rates are `heRates` in `i18n.json`, the
  buttons in `partials/he-currency.mustache`. The choice is remembered in the browser.
- Prices, areas, counts, phones and emails sit in `<bdi>`, with tabular figures for numbers.

## 3. Colours and fonts

**Customizer → Colours and fonts**; each colour is the CSS variable `--c-<token>`: `primary` #C29B47 (buttons),
`accent` #D9BC7A (gold on dark), `surface` #FAFAF8 (page), `text` and `ink` #141A22 (text, footer), `navy` #1E2633
(dark bands), `cream` #F3EEE3 (light bands), `gold_deep` #7D5F1F (gold text on light, AA contrast). Headings are
Cormorant Garamond / Amiri, text is Manrope / Tajawal, all self-hosted.

## 4. Header, footer, WhatsApp

The header (flags, currency, phone, WhatsApp, menu, Get Started) and the legal line under the footer follow the site
settings. The footer itself is a widget, last on every page. The floating WhatsApp button moves out of the way
whenever it would cover a form, the slider's controls or a floating card.

## 5. Widgets and their fields

Widget name = `dsb-<section type>`. Texts are `<key>__ar` / `<key>__en`; a link is `<key>__label__ar`,
`<key>__label__en`, `<key>__href`; a ref (which properties to show) is `<key>__ids`, `__filter`, `__sort`,
`__limit`. `[]` marks a list, with its rows' fields in brackets; `*` marks a required field.

| Widget | Section | Pages | Fields |
| --- | --- | --- | --- |
| `dsb-he-hero` | Hero slider | home | `slides[]` (`image`* (image), `alt`, `eyebrow`, `title`*, `text`, `cta` (link), `property` (ref)), `rating` (number), `ratingText`, `autoplay` (number), `showSearch` (toggle) |
| `dsb-he-services` | What we offer | home, about | `eyebrow`, `title`*, `intro`, `image` (image), `alt`, `items[]` (`title`*, `text`*, `cta` (link)) |
| `dsb-he-featured` | Featured properties | home, property, about, project | `eyebrow`, `title`*, `intro`, `source` (ref), `cta` (link) |
| `dsb-he-agents` | Expert agents | home, about, contact, project, property | `eyebrow`, `title`*, `intro`, `layout` (select), `people[]` (`photo`* (image), `name`*, `role`, `languages`, `phone` (link), `email` (link)), `cta` (link) |
| `dsb-he-project-hero` | Project hero | project | `cta` (link), `cta2` (link) |
| `dsb-he-project-about` | About this development | project | `eyebrow`, `title`*, `cardTitle`, `facts[]` (`label`*, `value`*) |
| `dsb-he-availability` | Unit availability | project | `eyebrow`, `title`*, `unitsTitle`, `unitsText`, `buttonLabel` |
| `dsb-he-timeline` | Construction timeline | project | `eyebrow`, `title`*, `intro` |
| `dsb-he-location` | Project location | project | `eyebrow`, `title`*, `text` |
| `dsb-he-contact-hero` | Map hero | contact | `eyebrow`, `title`*, `text`, `pinTitle`, `mapEmbed`, `directions` (link) |
| `dsb-he-contact` | Enquiry form and office hours | contact, about | `eyebrow`, `title`*, `intro`, `form`* (form), `detailsTitle`, `hoursTitle`, `hours[]` (`days`*, `time`*) |
| `dsb-he-pillars` | What sets us apart | about, home | `eyebrow`, `title`*, `intro`, `items[]` (`icon` (select), `title`*, `text`*) |
| `dsb-he-leader` | Leadership | about | `eyebrow`, `title`*, `photo`* (image), `name`*, `role`, `quote`, `bio` |
| `dsb-he-locations` | Where we work | about, home, listings, projects | `eyebrow`, `title`*, `intro`, `items[]` (`image`* (image), `alt`, `name`*, `text`, `cta` (link)) |
| `dsb-he-footer` | Footer | home, listings, property, projects, project, about, contact | `newsletterTitle`, `newsletterText`, `form` (form), `peopleTitle`, `people[]` (`name`*, `role`, `phone` (link)), `regionsTitle`, `regions[]` (`link`* (link)) |

Shared widgets the demo uses: `dsb-page-hero`, `dsb-listings-grid`, `dsb-projects-grid`, `dsb-property-hero`,
`dsb-property-details`, `dsb-project-gallery`, `dsb-lead-form`, `dsb-about-split`, `dsb-stats`, `dsb-cta-banner`
(also available: `dsb-faq`, `dsb-rich-text`).

The availability figures and unit cards come from the project's units, the timeline from its progress updates and
the map from its location, so they are edited on the project in wp-admin.

## 6. Forms → ERP

| Form | Fields | ERP |
| --- | --- | --- |
| `enquiry` | name*, mobile*, email, type, budget, currency, message | buyer, stage `new`, tag `contact` |
| `register-interest` | name*, mobile*, email, home type, unit (filled by a unit's button) | buyer, stage `interested`, tag `website` |
| `viewing` | name*, mobile*, date | buyer, stage `hot`, tag `viewing` |
| `newsletter` | name*, email* | buyer, tag `newsletter` |

## 7. Media

Unsplash photographs, listed with their photographers in `MEDIA-CREDITS.md`; Arabic and English alt text is in
`demo/unsplash.json`. Fetch them again with `npm run media:unsplash -- fetch dev-heritage-estates` (the key comes
from `UNSPLASH_ACCESS_KEY` and is never stored in the repository).
