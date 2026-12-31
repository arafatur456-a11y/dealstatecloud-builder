# DealState Cloud Builder: Architecture Proposal (Phase 1)

Status: **accepted 2026-12-17** with the recommended option for every decision in §6. Decision 5 is still open.

This proposal is based on the code in `livix-crm-frontend` (the ERP), not just the route names. The ERP findings that shape the design are in §2.1.

---

## 1. Tech stack and folder structure

### 1.1 What runs where

| Piece | Runs on | Stack |
|---|---|---|
| **Platform** (marketing site, sign-up and onboarding, dashboard, visual builder, publish API) | Hostinger **VPS** (recommended) or a Hostinger Business/Cloud plan that supports Node.js apps | Next.js 16 (App Router) + React 19 + Tailwind 4 + zod: the same stack as the ERP, so validation code and team skills carry over. MySQL (included with Hostinger) through Drizzle ORM. |
| **Published sites** (Format A) | The customer's own shared hosting (Hostinger, any cPanel) | Static HTML/CSS + vanilla JS (no framework, about 20 KB gzipped) + a small **PHP 7.4+ ERP bridge**. It needs no Node, no database server and no build step on the customer's host. |
| **WordPress sites** (Format B, Phase 2) | The customer's WordPress | Our theme + Elementor + the existing `livix-saas` plugin |

Why a VPS for the platform: one-click FTP/SFTP deploy means the platform server opens outbound connections on ports 21 and 22 to customers' hosts. Shared and Node-app plans often block or throttle these. A VPS also gives us a real cron for retries and health checks.

### 1.2 One source of markup for both formats (20 builds, 10 designs)

The main risk with "10 designs × 2 formats" is that the two copies drift apart. To prevent that, each section of each design is written **once** as a logic-less **Mustache** partial plus one shared CSS file:

- **Format A:** the Node renderer runs the partials at export time and produces static HTML.
- **Format B:** each section becomes an **Elementor widget** whose PHP `render()` runs the *same* `.mustache` file with mustache.php, and the theme loads the *same* CSS.

So a design change happens in one place and shows up in both formats. Elementor users still get native controls, because the widget controls map onto the same fields the builder edits.

### 1.3 Repository layout (npm workspaces monorepo)

```
dealstatecloud-builder/
├─ apps/
│  └─ platform/                 # Next.js: onboarding, dashboard, builder UI, publish/connect APIs
│     ├─ app/(marketing)/       # public landing and pricing pages
│     ├─ app/(auth)/            # sign-up / sign-in / OTP
│     ├─ app/(onboarding)/      # category → template → branding wizard
│     ├─ app/(dashboard)/       # sites, listings, projects, leads, publish
│     ├─ app/builder/[siteId]/  # visual editor (side panel + live iframe preview)
│     ├─ app/api/               # sites, media, publish, erp-connect, preview
│     └─ lib/                   # db (Drizzle), crypto (secret encryption), erp-client
├─ packages/
│  ├─ schema/                   # zod schemas: SiteConfig, TemplateManifest, Property, Project
│  │                            #   + generated JSON Schema files (used by builder forms and PHP validation)
│  ├─ templates/
│  │  ├─ _core/                 # shared tokens, reset, RTL utilities, common partials (header, footer, forms)
│  │  ├─ dev-skyline/           # one folder per design:
│  │  │  ├─ manifest.json       #   sections, fields, defaults, presets (bilingual)
│  │  │  ├─ sections/*.mustache #   the single markup source (Format A + Elementor)
│  │  │  ├─ styles.css          #   design-specific CSS (logical properties, no left/right)
│  │  │  ├─ i18n.json           #   template UI strings, en + ar
│  │  │  └─ preview/            #   thumbnails for the template picker
│  │  └─ … (18 designs)
│  ├─ runtime/                  # vanilla JS shipped in every site: language switch, 3D tilt, parallax,
│  │                            #   scroll reveal, search/filters, calculators, masterplan, floor plans, lead forms
│  ├─ renderer/                 # SiteConfig + template → static files for /en and /ar (used by preview and export)
│  ├─ bridge-php/               # the ERP bridge included in every export (handshake, leads, signed push, queue)
│  │                            #   php/ is shipped as erp-bridge/; src/ writes it into an export (@dsb/bridge)
│  └─ publisher/                # ZIP build (fflate), FTP (basic-ftp), SFTP (ssh2-sftp-client), incremental upload
├─ wordpress/                   # Phase 2
│  └─ dealstate-theme/          # theme + Elementor widgets + demo importer (requires livix-saas)
├─ tools/mock-erp/              # local stand-in for /api/sync/wordpress and handshake calls, for tests
└─ docs/
```

### 1.4 Shape of an exported site (ZIP or FTP)

```
public_html/
├─ index.html                   # default language (setting: en or ar)
├─ en/ …  ar/ …                 # both languages prerendered: index, listings, property/<slug>, projects/<slug>
├─ assets/ (css, js, fonts, img)
├─ data/properties.json         # listings for client-side search and filters
├─ erp-bridge/                  # written by @dsb/bridge from packages/bridge-php/php
│  ├─ index.php                 # router: handshake, lead, sync pulls, flush, health
│  ├─ lib/ (http, store, lead, push, version)
│  ├─ storage/  (.htaccess: deny all)   # SQLite queue (falls back to a JSON file)
│  ├─ forms.json                # the site's lead forms, for server-side validation
│  ├─ .htaccess                 # only index.php is reachable
│  └─ config.php                # site_id + secret; never served (.htaccess deny + PHP guard)
├─ 404.html, en/404.html, ar/404.html, robots.txt, sitemap.xml
└─ .htaccess                    # pretty URLs, caching, and the wp-json rewrite (§2.2)
```

The **Vercel** export (used while testing; see decision 7) has the same pages and `erp-bridge/`, plus
`api/erp-bridge.php` (the bridge as a `vercel-php` function) and `vercel.json` in place of the `.htaccess` files.
The ERP key is the `DSB_BRIDGE_SECRET` environment variable there, not a file
(`packages/publisher/README.md`, `packages/bridge-php/README.md`).

---

## 2. Auto ERP connection

### 2.1 What the ERP actually does today (from its code)

1. **`POST /api/sites/connect`** takes `{ id, name, url, secret }`. `id` matches `^[a-z0-9][a-z0-9-]{0,31}$` and `secret` is at least 24 characters. The ERP then **calls the site back**: `POST {url}/wp-json/livix-saas/v1/site/handshake` with the `X-Internal-Secret` header. It expects `{ site_uid, erp_site_id, name, plugin_version }` back, and it does not follow redirects (`lib/site-registry.ts`).
2. **`POST /api/sync/wordpress`** is the inbound channel for site data. Each request is signed with HMAC-SHA256 of `${timestamp}.${body}` using the same secret. The headers are `X-Livix-Site`, `X-Livix-Timestamp` (unix seconds, within 5 minutes) and `X-Livix-Signature: sha256=<hex>`, and each signature is accepted only once. The body is `{ plugin_version, events: [{ type: contact|deal|property, id, action: upsert|delete, change?, record? }] }`, with at most 200 events (`lib/wordpress-push.ts`).
3. **`/api/contacts`** needs an ERP user session, so it is **not** usable from a public lead form. Public leads have to arrive through the signed sync channel.
4. **`/api/properties`** forwards to the connected WordPress site's `livix-saas/v1/properties`. The ERP's own property store (`lib/property-store.ts`) is filled only by `property` push events with the record shape `{ property_id, property_title, price_sar, city, district, type, status, bedrooms, bathrooms, area_sqm, … , url }`.

### 2.2 How a Format A (static) site joins the ERP with no ERP changes

The bridge implements the **same contract as `livix-saas`**, so to the ERP a published static site looks like a connected WordPress site:

- The site's `.htaccess` rewrites `^wp-json/livix-saas/v1/(.*)$` to `erp-bridge/index.php?route=$1`. Hostinger runs LiteSpeed, which honours `.htaccess`.
- `site/handshake` answers exactly as `site-link.php` does: it checks `X-Internal-Secret` with `hash_equals`, rate-limits, and returns `site_uid` (generated at first export), `erp_site_id`, `name`, `url` and `plugin_version` (a `livix-saas`-compatible version; see decision 6).
- Leads, viewing requests and listings are sent as **signed events to `/api/sync/wordpress`**, using the same HMAC scheme as `erp-push.php`.

**The secret never reaches the browser.** "Embedding the token" means writing it into `erp-bridge/config.php` on the server, never into HTML or JS.

### 2.3 End-to-end flows

**A. Provisioning (automatic)**
1. When a site is created, the platform generates `site_id` (from the brand name, made unique, and checked against the ERP's pattern) and a 48-byte random `secret`. It stores both encrypted (AES-256-GCM) in MySQL.
2. Every export writes both into `erp-bridge/config.php`.
3. **FTP/SFTP deploy:** after upload, the platform calls the ERP's `POST /api/sites/connect` itself. The ERP handshakes the bridge, and the dashboard shows **Connected ✓**. Nothing is left for the user to do.
4. **ZIP download:** after the user uploads the files and enters their domain, they click **Verify and connect**, which makes the same call. The dashboard keeps polling the bridge's `health` route until it is reachable.
5. **Reconnect or rotate the key:** the platform generates a new secret, re-deploys `config.php` and calls `sites/connect` again (the ERP supports reconnecting).

**B. Leads** (Register Interest, Contact, Schedule a Viewing, brochure download)
```
browser form ──POST (same origin)──▶ erp-bridge/index.php?route=lead
   honeypot + time trap + per-IP rate limit (+ optional Cloudflare Turnstile)
   validate → save in the local SQLite queue (gives a local integer id) → reply "received" at once
   ──signed POST──▶ ERP /api/sync/wordpress  {type:"contact", id, action:"upsert", change:"create", record:{…}}
   on 5xx / 429: retry with backoff (a hosting cron hits ?route=flush; without cron, the queue is flushed on later visits)
   on 4xx: mark the item failed and show it in the platform's "lead delivery" log
```
The `record` follows the contact REST shape that `livix-saas/includes/rest-contacts.php` returns, so the ERP stores it like a WordPress lead. It also carries source fields: form, page, project or unit, language, and UTM parameters. Because a lead is queued before the ERP call, **no lead is lost when the ERP is down.**

**C. Listings and projects**
- Phase 1 source of truth: the **platform** (listings, projects, units, payment plans are edited in the dashboard).
- On publish, the platform renders the pages, uploads `data/properties.json` and sends each listing to the ERP as a `property` upsert or delete event. Property URLs point to the live site's pages, so ERP client-request matching links back to them.
- See decision 2 in §6 if you want listings managed **in the ERP** instead.

**D. The WordPress path (Phase 2) reuses `livix-saas` as-is**
- The theme **requires** `livix-saas` (it shows an admin notice with an install link) and does **not** copy any of its sync, REST, security or WhatsApp code.
- The theme registers the `property` post type, which is the `property_post_type` default in `livix-saas/settings.php`. It uses the meta keys that `rest-contact-extras.php` reads, so the plugin's existing property push and `/properties` REST work with no changes.
- Theme lead forms submit to the plugin's existing contact flow, so `erp-push.php` delivers them.
- Connecting a site uses the plugin's existing "Link this site" screen and `sites/connect`.

### 2.4 Other endpoints
- `auth/login`, `auth/register`, `auth/otp/*`: optional "link my ERP account" in the platform (decision 3).
- `whatsapp/*`: published sites use `wa.me` deep links built from config; the ERP inbox integration is unchanged.
- `visits/schedule`: Phase 1 sends viewing requests as contact events with a `viewing_request` block. Direct `visits/schedule` use comes later and needs a signed, site-authenticated variant of that route, because today it relies on a user session.
- `media`, `files`: not used by published sites; media are stored by the platform and deployed with the site.

---

## 3. Bilingual (EN / AR-RTL) JSON schema

Implemented in `packages/schema` (M1). The examples below are a summary: the zod schemas in `packages/schema/src`, the generated files in `packages/schema/json-schema/` and the complete samples in `packages/schema/samples/` are the reference.

### 3.1 Rules
- Every string a visitor sees has the type `LocalizedText = { "en": string, "ar": string }`. Builder forms show both languages side by side and flag empty translations.
- Numbers, prices, dates and phone numbers are stored **raw** and formatted at render time with `Intl` (`en-US` / `ar-SA`, with a setting for Latin or Arabic-Indic digits).
- Layout direction is never stored in the data. CSS uses **logical properties only** (`margin-inline-start`, `inset-inline-end`, `text-align: start`). `<html lang dir>` drives everything else, and arrows or chevrons are flipped with `[dir=rtl]`.
- Fonts are a pair per language and self-hosted in the export (for example Playfair Display + Inter for EN, Noto Kufi Arabic + IBM Plex Sans Arabic for AR).
- **Language switch:** both languages are prerendered (`/en/…`, `/ar/…`, with `hreflang` tags for SEO). The toggle moves to the matching page using cross-document View Transitions and keeps the scroll position, so the switch looks instant with no reload flash. Things built at run time (search results, calculators, form messages) use the `i18n.json` dictionary. The choice is remembered in `localStorage`.

### 3.2 Template manifest (`packages/templates/<id>/manifest.json`)

```jsonc
{
  "$schema": "../../schema/json-schema/template-manifest.schema.json",
  "id": "dev-skyline",
  "version": "1.0.0",
  "category": "developer",                       // "developer" | "agent"
  "name": { "en": "Skyline", "ar": "سكاي لاين" },
  "description": { "en": "Dark glass, gold accents, layered parallax hero", "ar": "…" },
  "tokens": {                                     // defaults the user can override
    "colors": { "primary": "#C8A24A", "surface": "#0E1116", "text": "#F4F1EA", "accent": "#5B8DEF" },
    "fonts":  { "en": { "heading": "Playfair Display", "body": "Inter" },
                "ar": { "heading": "Noto Kufi Arabic", "body": "IBM Plex Sans Arabic" } },
    "radius": "lg", "motion": "full"              // motion: full | reduced | none
  },
  "pages": ["home", "projects", "project", "contact"],
  "sections": [
    {
      "type": "hero-parallax",
      "label": { "en": "Hero", "ar": "الواجهة" },
      "pages": ["home"],
      "fields": {
        "headline":    { "kind": "text",  "localized": true, "max": 80 },
        "subheadline": { "kind": "text",  "localized": true, "max": 160 },
        "layers":      { "kind": "images", "min": 1, "max": 3 },
        "cta":         { "kind": "link",  "localized": true }
      },
      "defaults": { "headline": { "en": "Where the skyline begins", "ar": "حيث يبدأ الأفق" } }
    }
  ]
}
```

Field `kind`s: `text`, `richtext`, `image`, `images`, `link`, `number`, `select`, `toggle`, `color`, `list` (repeatable sub-fields, one level deep), `ref` (points to listings or projects, by id or by filter), `form` (names one of the site's lead forms).

### 3.3 Site config (`SiteConfig`, one per customer site, stored in MySQL as JSON)

```jsonc
{
  "$schema": "https://schemas.dealstate.cloud/site-config/1.json",
  "schemaVersion": 1,
  "site": {
    "id": "al-noor-dev",                          // = ERP site id
    "category": "developer",
    "template": { "id": "dev-skyline", "version": "1.0.0" },
    "languages": { "default": "ar", "enabled": ["ar", "en"], "digits": "latn" },
    "domain": "https://alnoor-dev.sa"
  },
  "brand": {
    "name": { "en": "Al Noor Development", "ar": "النور للتطوير" },
    "logo": { "light": "media/logo-light.svg", "dark": "media/logo-dark.svg" },
    "colors": { "primary": "#0F5C4D" },           // only the overrides
    "fonts": null,                                // null = template default
    "contact": {
      "phone": "+966500000000", "whatsapp": "+966500000000", "email": "sales@alnoor-dev.sa",
      "address": { "en": "King Fahd Rd, Riyadh", "ar": "طريق الملك فهد، الرياض" },
      "social": { "instagram": "…", "x": "…", "linkedin": "…" }
    }
  },
  "seo": { "title": { "en": "…", "ar": "…" }, "description": { "en": "…", "ar": "…" }, "ogImage": "media/og.jpg" },
  "pages": {
    "home": {
      "sections": [
        { "uid": "s1", "type": "hero-parallax", "enabled": true,
          "data": { "headline": { "en": "Live above it all", "ar": "عِش فوق الجميع" },
                    "layers": ["media/hero-bg.jpg", "media/hero-tower.png"],
                    "cta": { "label": { "en": "Register interest", "ar": "سجّل اهتمامك" }, "href": "#register" } } },
        { "uid": "s2", "type": "projects-grid", "enabled": true, "data": { "source": { "filter": { "status": "launching" } } } },
        { "uid": "s3", "type": "lead-form", "enabled": true, "data": { "form": "register-interest" } }
      ]
    }
  },
  "forms": {
    "register-interest": {
      "title": { "en": "Register your interest", "ar": "سجّل اهتمامك" },
      "fields": [
        { "name": "name",  "kind": "text",  "required": true, "label": { "en": "Full name", "ar": "الاسم الكامل" } },
        { "name": "phone", "kind": "phone", "required": true, "label": { "en": "Mobile", "ar": "الجوال" } },
        { "name": "unit_type", "kind": "select", "optionsFrom": "units.types", "label": { "en": "Unit type", "ar": "نوع الوحدة" } }
      ],
      "erp": { "category": "buyer", "opportunity_stage": "new", "tag": "register-interest" },
      "success": { "en": "Thank you, we'll call you shortly.", "ar": "شكراً لك، سنتواصل معك قريباً." }
    }
  },
  "erp": { "connected": true, "verifiedAt": "2026-12-17T10:00:00Z" }   // the secret is NOT stored here
}
```

### 3.4 Content collections (stored in their own tables, referenced by `ref`)

```jsonc
// Property: matches the ERP property-store shape, so pushing it needs no mapping
{ "property_id": 1042, "slug": "palm-villa-12",
  "title": { "en": "Palm Villa 12", "ar": "فيلا النخيل ١٢" },
  "description": { "en": "…", "ar": "…" },
  "purpose": "sale",                    // sale | rent
  "price_sar": 3450000, "rent_period": null,
  "type": "villa", "status": "available",   // available | reserved | sold | rented
  "city": { "en": "Riyadh", "ar": "الرياض" }, "district": { "en": "Al Malqa", "ar": "الملقا" },
  "bedrooms": 5, "bathrooms": 6, "area_sqm": 420, "land_area_sqm": 500,
  "features": ["pool", "driver_room"], "geo": { "lat": 24.81, "lng": 46.61 },
  "gallery": ["media/…"], "floorplans": ["media/…"], "featured": true }

// Project (developer templates)
{ "id": "p-noor-heights", "name": { "en": "Noor Heights", "ar": "مرتفعات النور" },
  "status": "off-plan",                 // off-plan | launching | under-construction | delivered
  "handover": "2028-Q4",
  "masterplan": { "image": "media/mp.jpg", "zones": [ { "unitId": "A-101", "polygon": "12,40 80,40 80,90 12,90" } ] },
  "units": [ { "id": "A-101", "type": "2BR", "area_sqm": 135, "price_sar": 980000, "status": "available", "floorplan": "media/2br.svg" } ],
  "paymentPlans": [ { "name": { "en": "60/40", "ar": "٦٠/٤٠" },
                      "milestones": [ { "label": { "en": "Booking", "ar": "الحجز" }, "percent": 10 },
                                      { "label": { "en": "During construction", "ar": "أثناء البناء" }, "percent": 50 },
                                      { "label": { "en": "On handover", "ar": "عند التسليم" }, "percent": 40 } ] } ],
  "progress": [ { "date": "2026-09", "percent": 35, "caption": { "en": "…", "ar": "…" }, "media": ["…"] } ],
  "brochures": [ { "label": { "en": "Brochure", "ar": "الكتيّب" }, "file": { "en": "media/b-en.pdf", "ar": "media/b-ar.pdf" }, "gated": true } ],
  "stats": [ { "value": 12, "suffix": "+", "label": { "en": "Projects delivered", "ar": "مشروع مُسلَّم" } } ] }
```

---

## 4. The 18 designs

| # | ID | Category | Look and feel |
|---|---|---|---|
| 1 | `dev-skyline` | Developer | Dark glass, gold, layered parallax tower hero |
| 2 | `dev-oasis` | Developer | Warm sand tones, Arabesque geometric line work, soft 3D cards |
| 3 | `dev-meridian` | Developer | Editorial white, large type, magazine grid |
| 4 | `dev-vertex` | Developer | Architectural monochrome + one bold accent, angled sections |
| 5 | `dev-lumiere` | Developer | Pastel 3D-render style, floating glass panels |
| 6 | `agent-noir` | Agent | Black and champagne personal-brand portrait hero |
| 7 | `agent-coast` | Agent | Light, airy, coastal blues, big imagery |
| 8 | `agent-atelier` | Agent | Boutique, serif typography, muted earth tones |
| 9 | `agent-metro` | Agent | Urban, high-contrast, data-forward listings |
| 10 | `agent-heritage` | Agent | Classic Najdi-inspired textures, modern layout |
| 11 | `agent-copper` | Agent | Flagship: charcoal, cream and copper, oversized wordmark, Arabic first (added after M9) |
| 12 | `agent-compass-door` | Agent | International brokerage: top bar with flags and currency, services mega-menu, dotted world map of six markets, a door that opens on scroll (added after Copper) |
| 13 | `dev-emarat-floors` | Developer | Luxury developer in forest, ivory and gold: a scroll-driven floor entry (exterior → facade → a window into the interior), drifting interior strips, residence tabs with a spec table, holiday-home destinations, insights, careers and a contact rail with a callback drawer (added after Compass Door) |
| 14 | `dev-heritage-estates` | Developer | Developer and brokerage in navy, warm white and brass: hero slider with a floating listing and a search bar, numbered services, unit availability by home type, currency switch, an arch motif (added after Emarat Floors) |
| 15 | `agent-houzez-crm-blue` | Agent | Lead capture brokerage in cobalt, sky blue and ivory: an enquiry form in the hero, a home estimation band, photo listing cards (added with 16 to 18 after Heritage Estates) |
| 16 | `agent-houzez-olive-editorial` | Agent | Editorial brokerage in olive, off-white and charcoal with serif headings: segmented search, a split colour banner, a neighbourhood mosaic, a blog |
| 17 | `agent-houzez-sky-modern` | Agent | Coastal brokerage in sky blue and ocean navy: rounded cards, tabbed search, a photo with a floating figure, a counter bar |
| 18 | `agent-houzez-amber-pro` | Agent | Local experts and valuations in amber and obsidian: a property category strip, compact price cards, a dark expert band, a valuation page |

**Shared feature sections:** developer designs include masterplan, units, payment plan, construction timeline, brochures, floor plans, register interest and track record. Agent designs include bio hero, search and filters, property detail with gallery and map, mortgage calculator, sold portfolio, testimonials, viewing and WhatsApp CTAs. Each section is built once in `_core` as behaviour and markup structure, and each design restyles it. Every design also gets at least two signature sections that only it has, so the 10 do not look like recolours of each other.

**3D and performance budget:**
- Card tilt uses CSS `perspective` and `transform`, driven by pointer events, and only runs on `(hover: hover) and (pointer: fine)` devices.
- Parallax uses `transform: translate3d` on `requestAnimationFrame`. Reveals use IntersectionObserver.
- Glass effects use `backdrop-filter` with a solid fallback.
- `prefers-reduced-motion` turns all motion off.
- No WebGL by default.
- Budget per page: JS ≤ 25 KB gzipped, LCP < 2.5 s on mid-range mobile, Lighthouse mobile ≥ 90.

**Maps:** a click-to-load OpenStreetMap embed (changed in M9 from Leaflet): the page shows a drawn placeholder and loads no third-party code or tiles until the visitor asks, which keeps the JS budget and avoids sending visitor data before consent. Google Maps stays optional if the customer provides a key.

---

## 5. Phase 1 build plan (module by module, with a confirmation checkpoint after each)

| # | Module | Output | Done when |
|---|---|---|---|
| M0 | Scaffold | Workspaces, TypeScript, ESLint/Prettier, Vitest, CI on GitHub Actions | `npm test` and the build pass in CI |
| M1 | `packages/schema` | zod schemas for §3, generated JSON Schema, 2 sample configs (developer, agent) | Samples validate; invalid samples fail with clear bilingual messages |
| M2 | Runtime + `_core` + **reference design `dev-skyline`** | Language switch, effects, calculators, forms, masterplan; static pages in EN and AR | Visual review in both directions; Lighthouse ≥ 90; RTL screenshot check passes. **Done 2026-12-17:** Lighthouse mobile 97–100 on all four categories in EN and AR |
| M3 | `bridge-php` + `tools/mock-erp` | Handshake, lead intake, SQLite queue, HMAC push, retry, health | PHP tests pass against the mock; then a **real** `sites/connect` + lead delivered on the ERP staging/production you choose. **2026-12-17:** round trip passes against the mock (PHP 8.3 locally; CI runs 7.4 and 8.3); the real ERP test waits for decision 5 |
| M4 | `renderer` + ZIP export | `SiteConfig` → export folder + ZIP for Vercel (testing) and Apache/LiteSpeed (Hostinger) | **Milestone:** an export deployed to a Vercel test project (Hostinger once the project is verified, decision 7) connects to the ERP and leads arrive. **2026-12-17:** both exports built; the Vercel export passes end to end against the mock ERP under a `vercel.json` emulator; the real deploy and ERP test wait for the ERP URL |
| M5 | Platform shell | Auth, onboarding wizard (category → template → brand → contact), dashboard, MySQL | **Milestone:** a new user goes from sign-up to a previewable site. **2026-12-17:** done; the sign-up → wizard → dashboard → EN/AR preview journey passes in Chromium against MariaDB 10.11 (`platform-e2e` job). On Vercel the platform's database is an external MySQL/MariaDB (e.g. Hostinger remote MySQL) |
| M6 | Visual builder | Live iframe preview, section add/reorder/toggle, side-by-side EN/AR fields, media upload, undo, autosave | **Milestone:** every field in the `dev-skyline` manifest is editable and previews live. **2026-12-17:** done; `scripts/qa-builder.mjs` edits every field of every section on all five pages (list items included) and checks each change in the English and Arabic preview (`platform-e2e` job). **2026-12-30:** redesigned as an editor on the page itself, see below; `scripts/qa-visual-builder.mjs` drives it in all 18 designs |
| M7 | Listings and projects manager | Properties, projects, units, payment plans, progress, brochures + push to ERP | Edits show on the site and in the ERP property store. **2026-12-17:** done; listings and units go to the ERP property store through a database outbox (sent after each save, retried by a scheduled job). `scripts/qa-content.mjs` edits every part of a project and a listing and checks each change in the preview and in the mock ERP's store (`platform-e2e` job); the live ERP test waits for its address (decision 5) and the connection of M8 |
| M8 | Publisher | One-click FTP/SFTP (encrypted credentials, connection test, incremental upload by hash), auto `sites/connect`, health checks | Publish → Connected ✓ with no manual step. **2026-12-17:** done; FTP/FTPS, SFTP (host key pinned) and the Vercel API (token, `DSB_BRIDGE_SECRET` as an encrypted project variable), plus the ZIP with "Verify and connect". Jobs upload only changed files, pause and resume past the function time limit, connect through the ERP's `sites/connect`, then read the bridge's health (page, dashboard, daily job) and send waiting listings. `scripts/qa-publish.mjs` publishes by FTP to a server PHP 7.4 serves like Apache and reaches Connected ✓ with the mock ERP (`platform-e2e` job); verified on Vercel/Hostinger with the live ERP once its address is known (decision 5) |
| M9 | Designs 2–10 | 4 developer + 5 agent designs on the proven pipeline | Each passes the M2 quality gates. **2026-12-17:** done; a shared section library in `_core/sections` (28 types: developer, agent and generic) that each design restyles, plus two or more signature sections per design. Every design's EN/AR demo passes `qa-site` at 390 and 1440 px with Lighthouse mobile performance 96–100 and accessibility 100 on the home and detail pages checked; listings filters, mortgage, map and viewing requests are driven in a browser for every agent design (`site-qa` job, one run per design), and a renderer test renders all ten demos and checks their links |
| M10 | Hardening | Security review (bridge and secrets), accessibility, cross-host tests (Hostinger, generic cPanel, nginx notes), platform deploy on Hostinger | Release checklist signed off. **2026-12-17:** review done (`docs/SECURITY.md`, 8 findings fixed with tests); exported sites send a CSP built from their inline scripts and the export refuses to put the key anywhere but the bridge config; 28 platform screens pass axe-core WCAG 2.1 AA in EN and AR (`qa-a11y.mjs`); exports are checked on Apache + PHP 7.4, nginx + PHP-FPM 7.4 (generated server block) and OpenLiteSpeed in CI (`cross-host`, `docs/HOSTING.md`); the VPS kit is in `deploy/hostinger-vps`. The checklist's live items (ERP, Vercel, Hostinger, VPS) wait for the ERP address and the accounts (`docs/RELEASE-CHECKLIST.md`) |

**The visual builder (since 2026-12-30).** The canvas is the site as the renderer draws it, with notes that say which
field each text, photo and button shows (`packages/renderer/src/edit-markers.ts`; published pages never carry them).
A change goes into the one `SiteConfig`, the server draws the page again (`POST /api/sites/<id>/canvas`) and
`canvas-patch.ts` updates only the sections that differ, so the frame does not reload. A section can carry a look
(`style`) and a look per element (`elements`), which become CSS in `sectionStylesCss` (`packages/schema/src/style.ts`).
Extra widgets are sections the platform adds to every design while it renders (`packages/renderer/src/builder-blocks.ts`);
the designs' own files, the WordPress theme and its Elementor exports do not know them. Free elements (heading, text,
button…) live in a section with one to three columns. Changing the design keeps brand, contacts and listings; the pages of the old
design are kept in `site_designs` and come back with it (`apps/platform/lib/template-switch.ts`).

**The site dashboard (since 2026-12-31).** `/sites/<id>/dashboard` (screens in `app/components/dashboard`, server code in
`lib/dashboard`) edits the same `config` and `content` as the builder, so a saved change shows in the builder and the
preview at once and on the live site after "Update live site". Listings keep the ERP's fixed `type` and `status`; the owner's own
names live next to them (`subtype`, `substatus`, `labels`, `custom`, and `content.taxonomies`). Currencies and renamed page
folders are in the config and drawn by `packages/renderer/src/site-extras.ts`; a site without them renders byte for byte as before.
Enquiries, daily page views, packages, invoices and webhooks have their own tables (`migrations/0006_dashboard.sql`).
Published sites send enquiries (signed, a copy of what the ERP gets) and views to the platform's public address: `DSB_PUBLIC_URL`,
or the production address on Vercel. Views are page views, not unique visitors; robots are left out. Packages and invoices are
records: no payment is taken. `scripts/qa-dashboard.mjs` drives all of it, from the builder's loading to the published site.

**How the builder opens.** The editor's HTML already holds the canvas frame, so the page shows before the editor's code
arrives; an outline covers it until it can be edited, and a page that fails to load offers "Try again". Drawn pages are kept until the
site changes (`openCanvas` in `lib/preview.ts`); fonts and the runtime have one address for all sites (`/builder-assets`). An error in
one panel stays in that panel (`boundary.tsx`).

Phase 2 (after M10): `wordpress/dealstate-theme` with the property post type matching `livix-saas`, Elementor widgets that render the same `.mustache` sections, a demo importer for the 10 designs, and the theme's search, agent and developer profiles. The plan is in §7.

---

## 6. Decisions (accepted 2026-12-17)

1. **Platform hosting:** Hostinger **VPS** (needed for FTP/SFTP outbound connections, cron and long publish jobs).
2. **Where listings live in Phase 1:** in the **platform**, pushed to the ERP as `property` events. No ERP change is needed. Managing listings in the ERP would need a new signed read endpoint there, because `/api/properties` today proxies to a WordPress site.
3. **Platform accounts:** our own accounts, with an optional "link ERP account" through ERP `auth/*`.
4. **Language switch:** prerendered `/en` + `/ar` pages with `hreflang`, switched with a seamless View Transition.
5. **ERP environment and base URL: still open.** The bridge reads the ERP base URL from its config, so this is needed by the end of M3 at the latest.
6. **Version string reported by the bridge:** a `livix-saas`-compatible `plugin_version` (for example `1.24.0`) plus `client: "dsb-bridge/x.y.z"`. Reason: the ERP gates features on the `livix-saas` version (`lib/wordpress-check.ts:110` needs `1.19.0` or later) and its Websites page prints "livix-saas {version}". A one-line ERP change can label these sites correctly later.
7. **Test hosting (2026-12-17):** sites are deployed and tested on **Vercel** first, and moved to the client's Hostinger once the project is complete and verified. The export supports both (`--host vercel|apache`); the bridge runs on the community `vercel-php` runtime there, with the limits listed in `packages/bridge-php/README.md` (queue in `/tmp`).

---

## 7. Phase 2: the WordPress theme (Format B)

### 7.1 What the plugin already gives (read from `livix-saas` 1.24.0)

- **Properties** are posts of the `property` type (setting `property_post_type`). `livix_saas_property_record()`
  and `livix_saas_erp_property_record()` read the taxonomies `property_city`, `property_area`, `property_type`,
  `property_status`, `property_feature` and Houzez-style meta (`fave_property_price`, `fave_property_bedrooms`,
  `fave_property_bathrooms`, `fave_property_size`, `fave_property_land`, `fave_property_garage`, ...). Every save
  of such a post is pushed to the ERP by `erp-push.php` (plus an hourly reconciliation). **The theme stores
  properties exactly that way, so the plugin needs no change.**
- **Contacts** live in the plugin's own table; a contact reaches the ERP when it is written there and logged with
  `livix_saas_audit('contact', $id, 'create')`. The plugin has **no public form intake** (its `contacts` route is
  for ERP staff), so the theme's forms call the plugin's PHP functions on the server (`livix_saas_contact_input`,
  the contacts table, `livix_saas_audit`) with `source = website`, after the same validation and spam checks as
  the static bridge.
- **Connecting** a site is the plugin's own "Link this site" screen; the theme adds nothing there.
- The plugin needs **PHP 8.0+** and WordPress 6.2+; the theme has the same floor.

### 7.2 How the theme renders

- The theme ships the **same** `_core` and design `.mustache` files, manifests, i18n strings, compiled CSS per
  design, runtime JS and fonts, copied from `packages/` by a build script (`npm run build:theme`) into
  `wordpress/dealstate-theme/dist/`. Nothing is edited by hand there.
- A PHP port of the renderer's view model (number formatting, list indexes, facets, media URLs, rich text, the
  same HTML escaping) feeds **mustache.php**. A **parity test** renders every section of all 10 demos with both
  renderers and requires the same HTML, so the two formats cannot drift.
- Each section type is an **Elementor widget** whose controls come from the manifest's fields (text and rich
  text as EN/AR pairs, lists as repeaters, images, links, numbers, selects, toggles). Pages also render without
  Elementor (sections stored by the importer), so a site never depends on Elementor being active.
- Pages are served at `/en/...` and `/ar/...` from the same post (decision P1), with `hreflang`, the same
  language switch and RTL as Format A.

### 7.3 Build plan (module by module, with a confirmation checkpoint after each)

| # | Module | Output | Done when |
|---|---|---|---|
| W0 | Scaffold | Theme skeleton (PHP 8.0+), mustache.php, `build:theme` (templates, CSS, runtime, fonts → `dist/`), theme ZIP, WordPress test environment (WP-CLI) locally and in CI | The theme activates on a fresh WordPress and renders one design's hero with its CSS and runtime; PHP lint on 8.0 and 8.3. **2026-12-18:** done; the front page renders each design's demo home in EN/AR inside WordPress (all 10 designs checked in a browser, CI job `wordpress` on PHP 8.0 and 8.3), and mustache.php already gives byte-identical HTML for all 1,186 views of the 10 demos (`tests/parity.php`), so W1 only has to port the view models |
| W1 | PHP renderer + parity | View model in PHP, every `_core` and design section rendered through mustache.php | Parity test: all sections of all 10 demos give the same HTML as the Node renderer (CI) **2026-12-18:** done; `inc/Render` (locale, projects, properties, forms, sections, site and layout) builds every page from a site's config and content, and all 264 pages of the 10 demos (both languages, 404s, and two designs again with Arabic-Indic digits) match the Node renderer byte for byte, as do 528 number, price, date and plural cases; formatting is plain PHP (no intl extension needed) |
| W2 | Content model | `property` type + the plugin's taxonomies and meta keys, `project` type with units (units are `property` posts linked to their project, so the ERP gets them like Phase 1), payment plans, progress, brochures; bilingual admin editing | Properties and units saved in WordPress reach the mock ERP through the unmodified plugin. **2026-12-18:** done; listings and units are `property` posts with the plugin's taxonomies and Houzez meta keys, projects a `dsb_project` type, and English/Arabic editors in wp-admin check content with the schema's rules. All 10 demos survive a save-and-read round trip, and the plugin's filter `livix_saas_erp_property_record` gives the ERP the same records as the platform (compared field by field). With the real livix-saas locally (and a contract stand-in in CI, P3), imported content and later edits — unit sold, unit removed, project renamed, listing trashed — reach the mock ERP exactly |
| W3 | Theme pages | `/en` and `/ar` routing, header/footer, brand settings (colours, fonts, logo, contact) in the Customizer, design choice, property and project pages, listings archive, 404, SEO tags | Every page type of a developer and an agent design renders in both languages, Lighthouse mobile ≥ 90 **2026-12-18:** done; the theme serves `/en/…` and `/ar/…` with the same page addresses as the static sites (the front page sends visitors to the main language), listings and projects link to their pages there, and unknown addresses get the design's 404 page with status 404 and `noindex`. The Customizer holds the design, main language and languages shown, digits, name, tagline, logos, colours, fonts per language, contact, social links, profile and SEO texts; empty fields fall back to the design's demo. Every page carries canonical, hreflang, Open Graph, Twitter and JSON-LD tags, and the WordPress sitemap lists every page in both languages. All page types of all 10 designs render in both languages in a browser (CI), and Lighthouse mobile gives 94–100 for performance and 100 for accessibility, best practices and SEO on `dev-skyline` and `agent-noir` (home and a detail page, EN and AR) |
| W4 | Elementor widgets | One widget per section type, controls from the manifests, live preview in the editor | Every field of `dev-skyline` and one agent design is editable in Elementor and shows on the page **2026-12-18:** done; each section type of the chosen design is a widget in the free Elementor (4.4.3), with its manifest fields as controls (texts in English and Arabic, lists as repeaters, media, galleries, links, numbers, choices, switches, colours, listings or projects, forms) and a preview drawn by the theme's renderer in either language. The site's pages are `dsb_page` posts made from the demo (Appearance → Site pages); a save turns their DealState widgets into the page's sections, which the theme renders itself, so pages look the same without Elementor. In the editor test every field of `dev-skyline` (274) and `agent-noir` (223), on every page, was set through Elementor's commands and showed in the preview, on the published page in both languages and in the stored sections; all 430 demo sections survive the trip to Elementor settings and back with identical HTML |
| W5 | Forms and leads | Lead, register-interest and viewing forms → plugin contacts (→ ERP), WhatsApp CTAs | A lead sent from the page reaches the mock ERP through the plugin; spam and rate limits hold **2026-12-19:** done; the forms post to the theme's route `/wp-json/dealstate/v1/lead`, which applies the bridge's rules (same origin, 8 per visitor in 10 minutes and 300 per site an hour, 32 KB, honeypot and 1.5 s, the same field checks: about 2,500 parity checks against the bridge's PHP) and writes a contact (source website) and, for forms with a stage, a deal through the plugin's `livix_saas_contact_input()` and `livix_saas_audit()`, so the plugin pushes them to the ERP. In the browser test every form on the pages of `dev-skyline` and `agent-noir` (and one in Arabic) reached the mock ERP through the real plugin and the CI stand-in; honeypot, too-fast forms, refused phones, other origins (403), the 9th request (429) and a missing plugin (503) behaved as specified. WhatsApp links use the Customizer number and name the property |
| W6 | Demo importer | One-click import of any of the 10 designs: pages, sections/Elementor data, properties, projects, media, menus, settings | Each design imports on a fresh WordPress and matches its Format A demo **2026-12-20:** done; Appearance → Import a demo (and `wp dealstate import <design>`) copies the demo's media into the library (SVG included), creates its projects, units and listings, makes every page a site page with Elementor widgets and sets the design, languages, brand and site title, in short steps that fit shared hosting. Importing again replaces only what the importer made; "Remove the demo listings and projects" keeps the demo out of a linked ERP. The header menu follows the pages, as in Format A, so no WordPress menu is made. In the test, each of the 10 designs imported on a freshly installed WordPress gives the same pages as its static demo (all 220 EN/AR pages, the 404s included: body byte for byte, head tags compared), and a second import adds nothing; the admin screen imported two designs and removed the demo while keeping an own listing |
| W7 | Search and profiles | Property search with filters (server-rendered for SEO, same JS filters), agent and developer profile pages | Search and both profile types work in EN/AR, linked from listings **2026-12-20:** done; the listings page's filters (in the address, as on the static sites) are applied on the server by a port of the runtime's `matches()`/`compare()`, so the page arrives as the script would leave it (results, order, count, form) and works without JavaScript; `?s=` opens it. In the test, about 440 searches on three agent designs in EN/AR gave the same page from the server as from the script and the runtime's own rules. Profiles belong to accounts with the website account roles livix-saas uses (`houzez_agent`/`agency`/`marketer` → agent, `houzez_developer`/`development` → developer; the theme adds the roles if missing), are opt-in on the account screen (bilingual name, title, about, photo, phone, WhatsApp, FAL licence; phone, WhatsApp and licence in livix-saas's meta keys) and hidden while livix-saas holds the account for approval. A profile page (`/en/agents/<name>/`, `/en/developers/<name>/`) is built from the design's own sections (page-hero, agent-bio or about-split, listings-grid, projects-grid) with its own SEO and JSON-LD; listings show their agent (whose phone and WhatsApp the buttons then use), projects their developer and agent, chosen in the editors. The static sites' pages are unchanged (264 of 264 byte for byte) |
| W8 | Hardening and release | Nonces, escaping and capability review, accessibility, PHP 8.0–8.3 matrix, Theme Check, packaging, docs | Release checklist for the theme signed off **2026-12-20:** done and signed off; release 1.0.0. PHPCS with the WordPress security, database and i18n sniffs and PHP 8.0+ compatibility: 0 findings after fixes (CI job `theme-standards`); every form, AJAX and admin-post action reviewed for its nonce and capability (docs/SECURITY.md). axe WCAG 2.1 AA on every page type of all ten designs in EN/AR and on the theme's admin screens: fixed: the project editor's table fields were unlabelled (now named after their columns), the payment-plan and metro market tables scrolled sideways without keyboard access (now focusable, labelled regions), dev-oasis's links on its sand band and its "under construction" badge were under 4.5:1, and the CTA banner wrote white text on its light veil on light designs (now the page's text colour); the template fixes apply to the static sites too. CI on PHP 8.0, 8.1, 8.2 and 8.3. Theme Check on the ZIP: no REQUIRED result beyond the documented ones (own content types and roles, one `ini_set`). `readme.txt` with changelog and credits (mustache.php MIT, 15 OFL fonts, original demo art), screenshot, and a test that installs the ZIP in its own folder and serves a demo. Live items (the real livix-saas with the ERP, the client's hosting) are in docs/RELEASE-CHECKLIST.md |

### 7.4 Decisions for Phase 2 (accepted 2026-12-18 as recommended)

- **P1. Languages:** the theme's own EN/AR (one post, both languages side by side, like the builder),
  recommended; or Polylang/WPML (one post per language).
- **P2. Elementor:** the free Elementor only (recommended; no Pro features needed); the theme also renders
  without Elementor.
- **P3. The plugin in tests:** CI cannot read the ERP repository. Recommended: CI runs against a small stand-in
  with the same functions and tables (contract test), and the real plugin is tested locally and at the live
  test.
- **P4. PHP floor:** 8.0, the plugin's own requirement.

