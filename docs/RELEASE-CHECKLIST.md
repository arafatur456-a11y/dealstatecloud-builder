# Release checklist (Phase 1)

M10's "done when". ✅ = verified, with where; ⏳ = needs something only the live setup has (the ERP's address,
a Hostinger account, the Vercel projects). The ⏳ items are run at the live test, in the order below, and the
release is signed off at the end.

## 1. Automated (every push, GitHub Actions)

| | Check | Where |
| --- | --- | --- |
| ✅ | Format, lint, types, unit and integration tests (schema, runtime, renderer, bridge on PHP 7.4 and 8.3, publisher, platform on MariaDB 10.11), `php -l` | `check`, `bridge-php-current` |
| ✅ | All 18 designs: EN/AR pages at 390 and 1440 px, widgets driven in Chromium | `site-qa` (one run per design) |
| ✅ | Platform journey: sign-up → wizard → builder (every field) → content (every part) → publish by FTP → Connected ✓ with the mock ERP | `platform-e2e` |
| ✅ | Platform accessibility: 28 screens (EN and AR), WCAG 2.1 A/AA with axe-core, no violations | `platform-e2e` → `qa-a11y.mjs` |
| ✅ | Exported site on Apache + PHP 7.4 (cPanel), nginx + PHP-FPM 7.4, OpenLiteSpeed: pages, headers, CSP without violations, nothing private served, lead reaches the ERP | `cross-host` |
| ✅ | The site key is in no published file but `erp-bridge/config.php` (Vercel: none) | `packages/publisher/test/export.test.ts`, `qa-hosts.mjs` |

## 2. Security (docs/SECURITY.md)

| | Check |
| --- | --- |
| ✅ | Review of bridge, exported sites, platform and secrets done; 8 findings fixed with tests |
| ✅ | Accepted risks written down: preview origin, no password reset / 2FA yet, public health answer |
| ⏳ | `DSB_ENCRYPTION_KEY` of production kept in a password manager, not on the server only |
| ⏳ | Production `DSB_ERP_URL` is `https://` |
| ⏳ | `DSB_PUBLIC_URL` is the platform's public `https://` address (not needed on Vercel production), so that published sites report enquiries and views |
| ⏳ | Before public sign-up: password reset, e-mail verification, separate preview domain (not Phase 1) |

## 3. Live ERP (decision 5: needs the ERP's base address)

| | Check |
| --- | --- |
| ⏳ | Set `DSB_ERP_URL` on the platform; publish a site; it shows **Connected ✓** without a manual step |
| ⏳ | The site appears on the ERP's Websites page as "livix-saas 1.24.0" |
| ⏳ | A lead from the site's contact form appears in the ERP with its source (form, page, language) |
| ⏳ | A listing and a project's units edited on the platform appear in the ERP's property store |
| ⏳ | With the ERP briefly unreachable, a lead waits in the bridge and arrives once it is back |

## 4. Sites on Vercel (testing, decision 7)

| | Check |
| --- | --- |
| ⏳ | Publish to Vercel from the platform (token + project); the site answers on its `.vercel.app` address |
| ⏳ | The site's `DSB_BRIDGE_SECRET` is an encrypted project variable; `vercel.json` holds no key |
| ⏳ | Lighthouse mobile on the live address ≥ 90 in all four categories (EN and AR home) |

## 5. Sites on Hostinger (after Vercel is verified)

| | Check |
| --- | --- |
| ⏳ | Publish by FTP(S) or SFTP to a Hostinger account; Connected ✓ |
| ⏳ | Run `node scripts/qa-hosts.mjs --url https://<site> --dir out/export/<site>-apache --erp <ERP>` against it: LiteSpeed Enterprise passes like Apache (headers, 404s, nothing private served) |
| ⏳ | The bridge's health shows `storage: sqlite` (or `json` with a writable folder) and the daily job (cron) is set |

## 6. The platform on the Hostinger VPS (deploy/hostinger-vps/README.md)

| | Check |
| --- | --- |
| ✅ | Service unit verified (`systemd-analyze verify`), nginx config tested on nginx 1.24 with TLS: HTTP → HTTPS, HSTS, CSP, job closed to the internet (404), sign-in throttled (429 after a burst) |
| ⏳ | VPS set up by the runbook; certificate issued; `systemctl status dsb-platform` running |
| ⏳ | Sign up, create a site, publish it, Connected ✓, from the VPS address |
| ⏳ | Cron job runs every 10 minutes (the publish page's "last checked" moves); backup written to `/var/backups/dsb` and restored once on a test database |

## Sign-off

| Who | Date | Notes |
| --- | --- | --- |
| | | |

# Release checklist: WordPress theme 1.0.0 (Phase 2)

W8's "done when". The same marks: ✅ verified (where), ⏳ needs the live setup.

## T1. Automated (every push, GitHub Actions)

| | Item | Where |
| --- | --- | --- |
| ✅ | Same HTML as the static sites: 1,186 template views, 264 pages and 528 formatted values byte for byte | `wordpress` → `tests/parity.php` |
| ✅ | Every page type of all 18 designs in EN/AR at phone and desktop width: design applied, runtime started, SEO tags, no PHP warnings, console errors or broken images | `wordpress` → `qa-theme.mjs` |
| ✅ | Accessibility: axe WCAG 2.1 A/AA, no violations, on every page type of all 18 designs (EN/AR) and the theme's admin screens (EN/AR admin) | `qa-theme.mjs`, `qa-wp-admin.mjs` |
| ✅ | Lighthouse mobile ≥ 90 in all four categories (dev-skyline, agent-noir; EN/AR) | `wordpress` (PHP 8.3) |
| ✅ | PHP 8.0, 8.1, 8.2 and 8.3: `php -l`, parity, lead checks and every browser test | `wordpress` matrix |
| ✅ | Content round trip of every demo; ERP records equal to the platform's; units and leads reach the mock ERP through the plugin contract | `wordpress` |
| ✅ | Elementor 4.4.3: every field of a developer and an agent design edited and saved | `qa-elementor.mjs` |
| ✅ | Listing search equal to the runtime's (about 440 searches), works without JavaScript; profiles in EN/AR | `wp-search-test.ts` |
| ✅ | Every demo imported on a fresh WordPress equals its static demo; admin import and removal | `wp-import-test.ts` |
| ✅ | Theme Check: no REQUIRED result beyond the accepted ones (see T2) | `scripts/theme-check.sh` (PHP 8.3) |
| ✅ | The release ZIP installs in its own folder, serves a demo, holds readme, screenshot and autoloader, no tests | `scripts/wp-zip-test.sh` |

## T2. Security and review (docs/SECURITY.md, "WordPress theme review")

| | Item |
| --- | --- |
| ✅ | PHPCS (WordPress security, database, i18n; PHP 8.0+ compatibility): 0 errors, 0 warnings (`theme-standards`) |
| ✅ | Every entry point reviewed: lead REST route (public, rate-limited), importer AJAX, demo removal, site pages, editors, profile fields, Elementor language, Customizer, redirects |
| ✅ | No ERP key or password stored by the theme |
| ✅ | Accepted on purpose, written down: own content types, taxonomies and roles (not for the WordPress.org directory); `ini_set( 'serialize_precision' )` around one `json_encode`; the reference to unsplash.com in the demo photo credits (those photos are under the Unsplash License, declared in `readme.txt`); `content.xml` and `customizer.dat` of the One Click Demo Import packages, only in `dist/designs/*/demo-import/` (approved by the project owner, 2026-12-30); the ZIP's folder (`dealstate-theme`) differs from the text domain (`dealstate`) |

## T3. Package

| | Item |
| --- | --- |
| ✅ | Version 1.0.0 in `style.css`, `functions.php` and `readme.txt`; changelog |
| ✅ | Licence GPLv2 or later with copyright notice; credits: mustache.php (MIT), 15 fonts (OFL 1.1, via Fontsource), demo art original |
| ✅ | `screenshot.jpg` 1200 × 900 |
| ✅ | ZIP: `npm run build:theme -- --zip`, about 30 MB (nearly all of it demo photos), nothing downloaded at run time |

## T4. Live (needs the real plugin, the ERP and the client's hosting)

| | Item |
| --- | --- |
| ⏳ | With the real livix-saas plugin (not CI's stand-in) linked to the ERP: a listing and a project's units saved in WordPress appear in the ERP's property store |
| ⏳ | A lead from a theme page appears in the ERP as a contact and a deal with its source |
| ⏳ | Agent and developer accounts created by livix-saas show their profiles once approved |
| ⏳ | On the client's hosting (Hostinger): upload the ZIP, import the chosen design, Lighthouse mobile ≥ 90 on the live address (EN and AR home) |
| ⏳ | Demo listings removed before the site is linked to the live ERP |

## Sign-off (theme)

| Who | Date | Notes |
| --- | --- | --- |
| Project owner | 2026-12-20 | W8 signed off after reviewing the changes (commit e6d6d3d, CI run 50637508680 green on all 21 jobs). T4 live items stay open until the real livix-saas, the ERP address and the client's hosting are available. |
