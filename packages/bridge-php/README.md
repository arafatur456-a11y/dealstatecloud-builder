# bridge-php

The ERP bridge copied into every exported site as `erp-bridge/`. It speaks the same contract as the
`livix-saas` WordPress plugin, so the ERP treats a static site like a connected WordPress site:

- `wp-json/livix-saas/v1/site/handshake` (rewritten by `.htaccess`) answers `POST /api/sites/connect`'s check.
- Leads are queued locally, then sent as signed events to the ERP's `POST /api/sync/wordpress`.

Requires PHP 7.4+ (no extensions beyond the defaults on Hostinger/cPanel). Built in M3; see
`docs/ARCHITECTURE.md` §2.
