# Release checklist (Phase 1)

M10's "done when". ✅ = verified, with where; ⏳ = needs something only the live setup has (the ERP's address,
a Hostinger account, the Vercel projects). The ⏳ items are run at the live test, in the order below, and the
release is signed off at the end.

## 1. Automated (every push, GitHub Actions)

| | Check | Where |
| --- | --- | --- |
| ✅ | Format, lint, types, unit and integration tests (schema, runtime, renderer, bridge on PHP 7.4 and 8.3, publisher, platform on MariaDB 10.11), `php -l` | `check`, `bridge-php-current` |
| ✅ | All 10 designs: EN/AR pages at 390 and 1440 px, widgets driven in Chromium | `site-qa` (one run per design) |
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
