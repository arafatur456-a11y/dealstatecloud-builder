# Where published sites can run

Every export is checked on real web servers in CI (`cross-host` job, `scripts/cross-host.sh` and
`scripts/qa-hosts.mjs`): pages in both languages, trailing slashes, 404 pages per language, compression, caching,
security headers with the Content-Security-Policy (and no violation in Chromium), nothing private served (bridge
code, `config.php`, `forms.json`, the lead queue, hidden files), the ERP handshake, and a lead sent from the page
reaching the ERP.

| Host | Export | What it needs | Checked |
| --- | --- | --- | --- |
| Hostinger shared / cloud (LiteSpeed Enterprise) | Apache | Nothing: LiteSpeed Enterprise reads `.htaccess` like Apache | Same files as the Apache run; confirmed on a real Hostinger account at the live test (release checklist) |
| Any cPanel host (Apache + PHP 7.4+) | Apache | `AllowOverride All` (the cPanel default), mod_rewrite, mod_headers | CI: `php:7.4-apache` |
| nginx + PHP-FPM (a VPS) | Apache | The server block written next to the ZIP: `<site>-apache.nginx.conf` | CI: `nginx` + `php:7.4-fpm` with that file |
| OpenLiteSpeed (CyberPanel and similar) | Apache | Headers and 404 pages from the server's own settings (below) | CI: OpenLiteSpeed with lsphp 7.4 |
| Vercel | Vercel | `DSB_BRIDGE_SECRET` in the project's environment | `packages/publisher/test` (Vercel emulator) |

## Hostinger and cPanel

Upload the ZIP's contents into the domain's folder (`public_html`), or publish by FTP/SFTP from the platform. PHP
must be 7.4 or newer with `pdo_sqlite` (or a writable `erp-bridge/storage/` for the JSON fallback) and `curl`,
as Hostinger's plans normally do. The bridge's health check (and the platform's publish page) shows which
storage it uses.

## nginx

nginx reads no `.htaccess`, so the export's server block is the only thing that keeps the bridge's settings
private. Without it, `erp-bridge/config.php` may be sent as a plain file, with the site's key in it. The platform's
health check looks for exactly that and marks the site **Unsafe** (`exposed`) on the dashboard; publish again with
"Give the site a new ERP key" once the server block is in place.

The block is written by `npm run export -- <design> --host apache --nginx-root /var/www/site --php-fpm
unix:/run/php/php8.3-fpm.sock` as `out/export/<site>-apache.nginx.conf`. It changes with every export (the
Content-Security-Policy lists the hashes of the pages' inline scripts): install the new one each time.

## OpenLiteSpeed

OpenLiteSpeed applies the rewrite rules of `.htaccess` files and ignores `Header`, `ErrorDocument` and `Require`.
The export does not depend on those for privacy: the root `.htaccess` also refuses everything in `erp-bridge/`
except `index.php` with a rewrite rule, `config.php` and the bridge's code answer nothing when requested, and the
queue's file name is derived from the site's key. What OpenLiteSpeed needs in its virtual host settings:

- the security headers and the Content-Security-Policy, copied from the export's `.htaccess`;
- cache headers for `/assets/` (a year, immutable) and pages (revalidate);
- 404 pages: `/en/404.html` for `/en/`, `/ar/404.html` for `/ar/`, `/404.html` for the rest.

Pages, privacy and the ERP round trip work without them (checked in CI).
