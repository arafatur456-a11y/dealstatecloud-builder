# Copper (`agent-copper`) in WordPress and Elementor

Copper is a native design of the builder: its sections are Mustache templates, its look is `styles.css`, and its
behaviour comes from the shared runtime (`dsb.js`). The WordPress theme (`wordpress/dealstate-theme`) renders
the **same templates** with mustache.php. `tests/parity.php` checks that the PHP output is byte for byte what
the static site gets (186 views and 30 pages for this design). Nothing here is a copy that can drift: change
the design once and both formats follow.

This file maps each part of the design onto what an editor sees in WordPress.

## 1. Install and import

1. Install the theme ZIP (`npm run build:theme -- --zip`) and, optionally, the free Elementor (tested with 4.4.3).
2. **Appearance → Import a demo → Copper**, or `wp dealstate import agent-copper`. This imports the ten listings,
   media, all five pages (each one an Elementor page made of DealState widgets) and the brand settings, and sets
   Arabic as the main language.
3. Pages are served at `/ar/…` and `/en/…`. The flag menu in the header links to the same page in the other
   language. The choice is remembered (`localStorage` `dsb:lang` and the cookie `NEXT_LOCALE`), and `/` sends a
   returning visitor to it.

## 2. Global colours (`:root` variables)

The design's tokens become CSS custom properties on `:root`. In WordPress they are edited under
**Customizer → Colours and fonts** (setting `dealstate_brand[color__agent-copper__<token>]`). The same
variables are used on every page and inside the Elementor preview.

| Token         | Default   | CSS variable      | Used for                                                      |
| ------------- | --------- | ----------------- | ------------------------------------------------------------- |
| `primary`     | `#D4955E` | `--c-primary`     | Copper: buttons, accents, the gold figure card                |
| `accent`      | `#E0A36D` | `--c-accent`      | Light copper: hover states, prices on dark, gradients         |
| `surface`     | `#F5F2EC` | `--c-surface`     | Page background (warm cream)                                  |
| `paper`       | `#FBF9F5` | `--c-paper`       | Cards and panels (with a `rgba(0,0,0,.06)` hairline)          |
| `text`        | `#0E0F10` | `--c-text`        | Body text on light                                            |
| `ink`         | `#0E0F10` | `--c-ink`         | Dark bands: header, hero, figures, valuation, footer          |
| `ink_soft`    | `#141517` | `--c-ink_soft`    | Cards on dark bands, the language menu                        |
| `copper_deep` | `#9A5A2B` | `--c-copper_deep` | Copper text on cream (eyebrows, links, /01 numbers): 4.85:1 (AA) |

`styles.css` reads them through its own aliases (`--cp-ink`, `--cp-copper`, …), so every rule follows a
Customizer change. To give Elementor's own widgets the same palette, add these values as **Site Settings →
Global Colors** (Primary = `primary`, Secondary = `ink`, Text = `text`, Accent = `accent`). This is optional: the
site's pages are made only of DealState widgets, and other Elementor widgets are not rendered on them
(`Editor\Document::sections`).

## 3. Fonts

| Language | Headings | Body                 | Customizer                        |
| -------- | -------- | -------------------- | --------------------------------- |
| Arabic   | Cairo    | IBM Plex Sans Arabic | Colours and fonts → Arabic headings / text font   |
| English  | Fraunces | DM Sans              | Colours and fonts → English headings / text font |

Fonts are self-hosted WOFF2 files (no Google Fonts request). Any family in `_core/fonts.json` can be chosen, for
example Tajawal or Almarai for Arabic. Variables: `--font-heading`, `--font-body`; `:root:lang(ar)` switches
them. Figures use `font-variant-numeric: tabular-nums`. Prices and numbers are wrapped in `<bdi>`, and ر.س / SAR
comes from the language's number format.

## 4. Layout and containers

An imported page is one full-width Elementor section with one column, holding one DealState widget per page
section, in page order. The theme also reads widgets placed in **Flexbox Containers** (it walks containers,
sections and columns), so an editor can rebuild a page with containers and drag the same widgets in. Each
widget draws its whole band, including its own `.container` (max 1240 px, gutter `clamp(1.25rem, 4vw, 2.5rem)`).
Leave the Elementor container at full width with no padding and no gap, so bands meet edge to edge.

Header and footer are not widgets. They come from the design's `partials/header.mustache` and
`partials/footer.mustache` and are filled from the Customizer (logo, contact, social links, licences):

- Header nav: Buy / Rent (listings page `?purpose=sale|rent`), Sell (contact page `#valuation`), and
  Neighbourhoods / Agents / Journal (`#districts`, `#team`, `#journal` on the home page). Keep those section
  ids (the widget's **Section id** field) if you rebuild the home page.
- Footer: brand, Explore (the pages), Services, Company, Contact and hours, then the brand name as the large
  wordmark, then copyright and FAL / CR numbers.

## 5. Widgets and their fields

Widget name = `dsb-<section type>`. Setting names follow `Editor\Fields`: text in both languages is
`<key>__ar` and `<key>__en`; a link is `<key>__label__ar`, `<key>__label__en` and `<key>__href`; a listing picker
is `<key>__ids`, `__filter`, `__sort` and `__limit`; images, numbers, selects, toggles and forms are `<key>`;
lists repeat the same names inside each item.

| Widget            | Pages                                  | Fields (keys)                                                                                                      |
| ----------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `dsb-cp-hero`       | home                                   | `eyebrow`, `wordmark`, `title`*, `intro`, `primary` (link), `secondary` (link), `image`, `featured` (1 listing), `featuredLabel` |
| `dsb-cp-search`     | home, about, listings                  | `eyebrow`, `title`, `intro`, `tags[]` → `link` (e.g. `/properties?type=villa`, `/properties?q=sea_view`)          |
| `dsb-cp-stats`      | home, about                            | `eyebrow`, `title`*, `intro`, `items[]` (max 4) → `prefix`, `value`* (number, decimals count up), `suffix`, `unit`, `label`* |
| `dsb-listings-grid` | home, listings, property, about        | shared: `eyebrow`, `title`, `intro`, `source` (listings), `filters`, `layout`, `cta`. Copper's own card: photo with price and title over it |
| `dsb-cp-districts`  | home, about, listings                  | `eyebrow`, `title`*, `intro`, `cta`, `items[]` (max 9) → `name`*, `city`, `note`, `image`, `link`                   |
| `dsb-cp-services`   | home, about, contact                   | `eyebrow`, `title`*, `intro`, `items[]` (max 4, numbered /01…) → `title`*, `text`, `link`                         |
| `dsb-cp-team`       | home, about, agents                    | `eyebrow`, `title`*, `text`, `cta`, `image`, `members[]` (max 6) → `name`*, `role`, `photo`, `agent` (an agent's address, e.g. `faisal-al-otaibi`: the row links to `/agents/<agent>/`) |
| `dsb-cp-agent-profile`  | agent                              | `eyebrow`, `back` (link), `stats` (toggle). Name, portrait, role, region, FAL licence, languages, bio, phone, WhatsApp, email and the four figures come from the agent (§7b) |
| `dsb-cp-agent-listings` | agent                              | `eyebrow`, `title`*, `intro`, `cta`, `empty`. The cards are the agent's available and reserved listings                     |
| `dsb-cp-agent-areas`    | agent                              | `eyebrow`, `title`*, `intro`. The cards are the agent's `areas`, each linking to `/properties?q=<district>`         |
| `dsb-cp-agent-contact`  | agent                              | `eyebrow`, `title`*, `intro`, `form`* (default `agent`). The lead carries the agent's address as `agent`            |
| `dsb-testimonials`  | home, about, listings, contact         | shared fields `eyebrow`, `title`, `items[]` → `quote`, `name`, `role`, `rating`. Copper draws them as a carousel  |
| `dsb-cp-journal`    | home, about                            | `eyebrow`, `title`*, `intro`, `cta`, `items[]` (max 6) → `topic`, `date`, `title`*, `summary`, `image`, `link`      |
| `dsb-cp-valuation`  | all but the hero's | `eyebrow`, `title`*, `text`, `points[]` → `text`, `areas[]` (max 40) → `city`*, `district`*, `sale`* (SAR/m²), `rent` (SAR/m²/year), `spread` (%), `note`, `form`* (default `valuation`), `image` |
| `dsb-cp-mortgage`   | all but the hero's | `eyebrow`, `title`*, `intro`, `note`, `price`* (SAR), `down`* (%), `downNote`, `rate`* (% a year), `years`* (5–30), `areas[]` (max 20) → `name`*, `slug`*, `price`* (SAR), `presets[]` (max 4) → `label`*, `price`*, `down`*, `years`*, `form` (the demo uses `financing`) |
| `dsb-cp-newsletter` | home, about, contact, listings, property | `title`*, `text`, `form`* (default `newsletter`)                                                               |

Sections other than the hero can also go on the four menu pages: `sell`, `neighbourhoods`, `agents` and `journal`.

\* required. Shared sections (page hero, property hero and details, mortgage, contact details, lead form, FAQ, rich
text, CTA banner, agent bio, sold portfolio, viewing CTA, about split, stats) keep their usual fields and take
Copper's colours.

**Pages and menu.** Copper has nine pages, each at its own address under `/ar/` and `/en/`: home, properties
(`/properties/`, with Buy = `?purpose=sale` and Rent = `?purpose=rent`), property pages, about, contact, `/sell/`,
`/neighbourhoods/`, `/agents/` and `/journal/`. In WordPress each is a page under *Site pages* with "Edit with
Elementor". The header and footer link to whichever of them the site has (`site.links.<page>.url`) and mark the open
one with `aria-current="page"`; Buy and Rent are marked from the listings filter. The language flag opens the same
page in the other language and keeps its filter and the place on the page. "Book a valuation" goes to `/contact/#valuation`.

**Valuation calculator.** With districts in `areas[]`, the valuation section is a live estimate: city (built from the
districts), district (filtered by city), type, area, finish and purpose. It shows a SAR range in `<bdi>` with tabular
figures, the price per m² and a confidence note. Estimate = district rate × type (villa 1, apartment 0.92, duplex
0.96, penthouse 1.22, land 0.55 per plot m²) × finish (shell and core 0.8, standard 1, luxury 1.2; none for land) ×
area, ± `spread` (×1.6 for sizes outside what the type usually trades). Name and mobile are asked only to send the
estimate. The choices and the range go in the form's `details` field, which the calculator fills and hides, so the
ERP lead (owner, `valuation`) carries them in its notes. With no districts, or without JavaScript, the section shows
the form alone.

**Home finance calculator.** `dsb-cp-mortgage` (on the Neighbourhoods page in the demo) is one compact workspace:
a header row (title at the start, intro and the financing note at the end), then a card split in two. On the start
side, the controls: the quick budgets (`presets[]`) as one segmented pill and the neighbourhood select, then a 2 × 2
grid of price (SAR), down payment (% with its SAR amount), term (5–30 years) and profit rate (%), each a number typed
in place with a thin copper slider under it, and the `downNote` as one caption. On the end side, the dark live panel
with `Summary | Year by year` tabs: the monthly instalment, a principal/profit bar (it fills from the start of the
line: left in English, right in Arabic), and loan, profit and total in one row; the other tab is a scrolling table
of principal, profit and balance for each year. Below 1024 px the panel follows the controls; below 480 px the three
figures become rows. Figures are in `<bdi>` with tabular numbers and ease to their new value over 0.35 s (at once
with reduced motion); prices are typed left to right in both languages. A neighbourhood from `areas[]` sets its
typical price, and a link with `?area=<slug>` opens the calculator on it (the neighbourhood cards link to
`/neighbourhoods?area=hittin#mortgage` and so on). The instalment is a standard monthly annuity: loan × r / (1 − (1 +
r)^−n), with r the yearly profit rate / 12 and n = years × 12. On a property page it starts from that property's sale
price. With a `form`, "Talk to a financing adviser" (the form's title) opens the form in a dialog over the page, with
a recap of the estimate; the calculator writes the neighbourhood, price, down payment, term, rate, instalment and
totals into the form's `details` field and hides it, so the ERP lead (buyer, `financing`) carries them in its notes.
Without scripts the form shows under the calculator.

In Elementor the whole band is the one `dsb-cp-mortgage` widget: put it in a full-width Flexbox Container with no
padding of its own (the section brings its own). Its inner layout is the design's CSS, not nested containers, so
it stays the same in the theme, the builder and a static export.

Link fields take a site path with a query or anchor: `/properties?q=hittin` becomes `/ar/properties/?q=hittin`
on Arabic pages. Each listing card carries its slug and feature keys (`sea_view`, `garden`, `furnished`, …) as
hidden search words, so these links filter the same way in both languages, in the browser and in the theme's
server-side search.

## 6. Forms → ERP

Both forms post to the theme's lead endpoint, which writes the contact and deal through the ERP plugin (on a
static site: the PHP ERP bridge). The ERP secret is never sent to the browser.

| Form         | Purpose     | Fields                                     | ERP                                       |
| ------------ | ----------- | ------------------------------------------ | ----------------------------------------- |
| `valuation`  | `valuation` | name*, phone*, property type, city, message | category `owner`, stage `new`, tag `valuation` |
| `financing`  | `contact`   | name*, phone*, budget (filled by the calculator) | category `buyer`, stage `new`, tag `financing` |
| `newsletter` | `contact`   | name*, email*                              | category `buyer`, stage `new`, tag `newsletter` |
| `viewing`    | `viewing`   | name*, phone*, preferred day (property page) | category `buyer`, stage `hot`, tag `viewing` |
| `agent`      | `viewing`   | name*, phone*, email, question (agent page) | category `buyer`, stage `new`, tag `agent-profile`; the deal notes name the agent |

Forms are part of the site config: edited in the builder, and brought into WordPress with the design's import.
The widget's `form` field picks which one a band shows.

## 7. Listing fields (and ACF)

The theme stores listings in its own post type and meta, read and written by `Content\Store`. **It does not need
ACF.** The keys match the ERP plugin's, so listings pushed by the ERP appear without mapping. If a site also uses
ACF Free (for example to show listings in other templates), create a field group on the `property` post type with
these **field names**. ACF then reads and writes the same meta.

| Data              | Meta key / taxonomy                                       | ACF Free field (name → type)                  |
| ----------------- | --------------------------------------------------------- | --------------------------------------------- |
| Price (SAR)       | `fave_property_price`                                     | `fave_property_price` → Number                |
| Bedrooms          | `fave_property_bedrooms`                                  | `fave_property_bedrooms` → Number             |
| Bathrooms         | `fave_property_bathrooms`                                 | `fave_property_bathrooms` → Number            |
| Area m²           | `fave_property_size`                                      | `fave_property_size` → Number                 |
| Land m²           | `fave_property_land`                                      | `fave_property_land` → Number                 |
| Garage            | `fave_property_garage`                                    | `fave_property_garage` → Number               |
| Featured          | `fave_featured`                                           | `fave_featured` → True / False                |
| Video             | `fave_video_url`                                          | `fave_video_url` → URL                        |
| Map               | `fave_property_location` (`lat,lng`)                      | `fave_property_location` → Text               |
| Title / text AR+EN | `_dsb_title`, `_dsb_description` (both languages)        | keep the theme's editor: the fields are bilingual JSON |
| Status, rent period | `_dsb_status`, `_dsb_rent_period`                       | `_dsb_status` → Select (available, reserved, sold, rented) |
| Gallery, plans    | `_dsb_gallery`, `_dsb_floorplans` (attachment ids)        | read-only in ACF (Gallery is ACF Pro)         |
| City / district   | taxonomies `property_city`, `property_area` (`dsb_name_en`, `dsb_name_ar` on the term) | Taxonomy field |
| Type / purpose    | taxonomies `property_type`, `property_status`             | Taxonomy field                                |
| Features          | taxonomy `property_feature` (keys such as `pool`, `sea_view`) | Taxonomy field (checkbox)                 |

The `_dsb_*` fields hold bilingual or structured values. Keep editing them in the theme's listing editor.

## 7b. Agent profiles (and ACF)

Each agent has a page at `/en/agents/<slug>/` and `/ar/agents/<slug>/` (the design's `agent` page, its sections as
in §5). In WordPress an agent is a post of the `dsb_agent` type (**Agents** in the admin menu), edited in both
languages in the theme's agent editor and imported with the demo. A listing names its agent in the listing
editor (**Agent (profile page)**), stored as the agent's slug. The agent's page lists those listings.

Agents with a WordPress account (Houzez roles, `/agents/<user>/`) keep their account profile. If an agent post
and an account have the same address, the agent post's page is shown.

| Data                 | Meta key (on `dsb_agent`)       | ACF Free field (name → type)                         |
| -------------------- | ------------------------------- | ---------------------------------------------------- |
| Name, role, region, languages, bio (AR+EN) | `_dsb_agent_name`, `_dsb_agent_role`, `_dsb_agent_region`, `_dsb_agent_languages`, `_dsb_agent_bio` | keep the theme's editor: the fields are bilingual JSON `{en, ar}` |
| Portrait             | `_dsb_agent_photo` (`wp:<id>`) and the featured image | Image (the featured image)                    |
| FAL licence (REGA)   | `_dsb_agent_fal` (10 digits)    | `_dsb_agent_fal` → Text                              |
| Phone, WhatsApp      | `_dsb_agent_phone`, `_dsb_agent_whatsapp` (`+9665…`) | `_dsb_agent_phone` → Text, `_dsb_agent_whatsapp` → Text |
| Email                | `_dsb_agent_email`              | `_dsb_agent_email` → Email                           |
| Years in the market  | `_dsb_agent_years`              | `_dsb_agent_years` → Number                          |
| Closed volume (SAR)  | `_dsb_agent_closed`             | `_dsb_agent_closed` → Number                         |
| Usual reply (minutes)| `_dsb_agent_response`           | `_dsb_agent_response` → Number                       |
| Neighbourhoods       | `_dsb_agent_areas` (list of `{name, city, image}`) | read-only in ACF (Repeater is ACF Pro)    |
| Listing → agent      | `_dsb_agent_slug` (on `property`) | `_dsb_agent_slug` → Text (the agent's slug)        |

`_dsb_agent` on a listing stays the account agent's user id (§ Profiles in the theme README). It is a separate key.

## 8. Photographs

Every photo sits in a frame with a soft vignette and a 1 px light hairline at the edge (`--cp-vignette`,
`--cp-frame-line` in `styles.css`). Uploaded photography looks finished without editing. Recommended sizes:
hero 2000 × 1250, listings and journal 1600 × 1000 (16:10), neighbourhoods and the team image 1200 × 1500 (4:5),
team members 800 × 1000. JPEG or WebP at 70–80% quality.

The demo's photographs are real architecture, interiors, Saudi cityscapes and portraits from Unsplash (35 photos
in 36 files, about 4.9 MB), listed with their photographers in `MEDIA-CREDITS.md`. They are chosen in
`demo/unsplash.json` (photo, size, crop and English/Arabic description for each file) and downloaded by
`npm run media:unsplash -- fetch agent-copper`, which crops each to the size above, compresses it (progressive JPEG,
mozjpeg, about 72%) and records the download with Unsplash as its API guidelines ask. The key goes in `.env` (see
`.env.example`); built sites never call Unsplash. Every frame is `object-fit: cover`, so other sizes crop cleanly.

Alt text: a photo inside a card that names it (a listing, a neighbourhood, a journal story, an adviser) keeps
`alt=""`, so screen readers do not hear the name twice. The hero photo and the team photo carry their own
description from the `imageAlt` field (English and Arabic), editable in the builder and Elementor.

Replace the demo photos with the agency's own in the builder's Media, or in the WordPress media library after
import. The portraits show real people, not the demo's fictional advisers: replace them with the team's own.

## 9. Motion and scripts

`dsb.js` is loaded on every page (≈25 KB gzipped budget, tested). Inside Elementor's preview the theme calls
`window.dsb.refresh(element)` each time a widget is drawn again, which restarts the carousel and magnetic buttons
in it.

| Effect                          | Markup                                          | Module                 |
| ------------------------------- | ----------------------------------------------- | ---------------------- |
| Hero depth (photo and wordmark) | `[data-parallax]` with `[data-depth]` layers    | `parallax.ts`          |
| 3D tilt with soft glare (3–4°)  | `[data-tilt]` (cards, hero card, districts)     | `tilt.ts`              |
| Staggered fade-up reveal        | `[data-reveal]`, `[data-intro] style="--i:n"`   | `reveal.ts`, CSS       |
| Count-up (decimals too)         | `[data-count-to="3.2"]`                         | `counter.ts`           |
| Magnetic buttons                | `[data-magnetic]`                               | `magnetic.ts`          |
| Finance and valuation calculators | `[data-finance]`, `[data-valuator]`     | `calculators.ts`       |
| Reviews carousel                | `[data-carousel]`, `[data-carousel-track]`, `[data-slide]` | `carousel.ts` |
| Flag language menu              | `[data-menu]`, `[data-menu-trigger]`            | `menu.ts`, `language.ts` |

**Reveal choreography.** Every section heading, figure card, listing, neighbourhood, service, team member,
review, journal item, form and footer column carries `data-reveal`. It fades up from 24 px over 0.8 s on
`cubic-bezier(0.22, 1, 0.36, 1)`. Siblings that enter the screen together follow each other 100 ms apart. The
stagger is set in `styles.css` with `--reveal-stagger: 100ms` (the runtime reads it), so no per-item delay has
to be typed in Elementor. An explicit `data-reveal-delay` still wins. The delay is cleared once an element is
shown, so hover effects respond at once. The first screen uses `data-intro` (movement only, no fade), so the
hero text is painted straight away for LCP.

**Calm depth.** Parallax moves at 40% on touch screens. Tilt is limited to 3–4° with a faint glare, settles over
0.9 s, and is off on touch. Magnetic buttons pull by 4–5 px.

With `prefers-reduced-motion`, or the design's motion setting at reduced or none, there is no parallax, tilt,
magnetism, count-up or autoplay, and reveals show at once. Tilt and magnetism run only with a precise pointer,
never on touch. The carousel autoplays only while it is on screen and the tab is visible. It pauses on hover and
focus, stops when touched, and has a pause button. It scrolls natively, so it also works without JS.
