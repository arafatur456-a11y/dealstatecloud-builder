# @dsb/bridge — the ERP bridge in every exported site

Plain PHP (7.4 or later, no extensions beyond the defaults, no Composer) that makes a static site look like a
connected `livix-saas` WordPress site to the ERP. It is shipped as `erp-bridge/` next to the pages. The site's
root `.htaccess` maps the ERP's WordPress-style calls to it:

```apache
RewriteRule ^wp-json/livix-saas/v1/?(.*)$ erp-bridge/index.php?route=$1 [QSA,L]
```

`src/index.ts` writes the bridge into an export (`bridgeFiles()`), with two generated files:

| File                     | What                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------- |
| `erp-bridge/config.php`  | Site id, secret, site uid, site URL, ERP URL. Server-side only (see Security below)    |
| `erp-bridge/forms.json`  | The site's lead forms (fields, options, required, ERP category/stage), so the bridge accepts exactly what the pages ask |

`php/config.sample.php` shows every setting.

## Routes

All answers are JSON. Errors use the WordPress shape `{code, message, data:{status}}` plus `success:false`.

| Route (`/wp-json/livix-saas/v1/…`) | Method | Who calls it  | What                                                                                     |
| ---------------------------------- | ------ | ------------- | ---------------------------------------------------------------------------------------- |
| (namespace index)                  | GET    | ERP           | Lists the routes, as WordPress does; the ERP's site check reads it                       |
| `site/handshake`                   | POST   | ERP           | Checks `X-Internal-Secret`, returns `site_uid`, `erp_site_id`, `name`, `plugin_version`. Then delivers any queued leads (after a short wait, since the ERP saves the site only after this answer) |
| `contacts`, `pipeline`, `activities` | GET  | ERP cron      | Secret required. Empty lists: a static site holds no CRM data of its own                 |
| `lead`                             | POST   | Site's forms  | Validates against `forms.json`, queues a contact (plus a deal when the form has a stage), answers, then pushes |
| `flush`                            | GET/POST | Host cron   | Pushes what is due. Safe to call often                                                   |
| `health`                           | GET    | Platform      | Versions, configured, storage kind, connected time, queue counts, last push              |

The same routes answer at `erp-bridge/index.php?route=…`, which is what the site's own forms use.

## Delivery

Leads go to the ERP's `POST /api/sync/wordpress` as signed events (HMAC-SHA256 of `${timestamp}.${body}`, headers
`X-Livix-Site`, `X-Livix-Timestamp`, `X-Livix-Signature: sha256=…`), at most 50 per request. The bridge answers
the visitor first and pushes afterwards (`fastcgi_finish_request` / `litespeed_finish_request`). The retry rules
follow `livix-saas`'s `erp-push.php`:

- 2xx, or 409 (already received): delivered.
- 413 / 422: failed, kept for inspection.
- Other 4xx except 429: retried after an hour (for example 401 before the site is connected).
- 429, 5xx, unreachable, redirects: backoff `min(3600, 60 × 2^tries)` seconds.

Lead ids are `max(last id + 1, minutes since 2026-01-01 UTC)`, below the ERP's 10,000,000 limit, so ids stay
unique even if the storage file is lost. Extra form data (project, unit, unit type, page, UTM, visitor language) is
written into the contact's `internal_notes` in the site's default language, and into `tags`.

### Hosting cron (recommended)

Pushes also happen on every lead, handshake and health call, but a cron makes retries timely:

```bash
curl -fsS "https://example.com/erp-bridge/index.php?route=flush" > /dev/null
```

Every 5 minutes is plenty (hPanel → Advanced → Cron Jobs, or cPanel → Cron Jobs).

## Storage

SQLite (`pdo_sqlite`) in `erp-bridge/storage/`, or a JSON file locked with `flock` when SQLite is missing. File
names include a hash of the secret. Set `storage_dir` to a folder outside `public_html` where the host allows it.
Delivered lead details are cleared after 30 days.

## Security

- **The secret never reaches the browser.** It is only in `config.php`, which returns nothing when requested
  directly (it needs the `DSB_BRIDGE` constant) and is denied by `erp-bridge/.htaccess`, which allows only
  `index.php`. `storage/` has its own deny-all `.htaccess`.
- Secrets are compared with `hash_equals`. Handshakes are limited to 20 an hour per IP.
- Lead intake: same-origin check (`Origin`/`Referer` must be the site or `allowed_origins`), 8 leads per 10 minutes
  per IP and 300 an hour in total, bodies up to 32 KB, a honeypot field and a minimum fill time (bots get a normal
  success answer and nothing is stored).
- On **nginx** hosts, `.htaccess` is ignored. Add the equivalent:

```nginx
location ^~ /erp-bridge/ { location = /erp-bridge/index.php { include fastcgi_params; fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name; fastcgi_pass php; } return 404; }
location ^~ /wp-json/livix-saas/v1/ { rewrite ^/wp-json/livix-saas/v1/?(.*)$ /erp-bridge/index.php?route=$1 last; }
```

## On Vercel

The Vercel export (see `packages/publisher`) runs the same PHP on the community `vercel-php` runtime.
`vercel/erp-bridge.php` is exported as `api/erp-bridge.php`, the function that `vercel.json` sends both
addresses to. `bridgeFiles({ host: 'vercel' })` applies these settings (`hostDefaults('vercel')`):

| Setting            | Value             | Why                                                                                   |
| ------------------ | ----------------- | ------------------------------------------------------------------------------------- |
| `secret`           | `getenv('DSB_BRIDGE_SECRET')` | Vercel serves any deployed file it is asked for unless a route stops it; the key stays out of files |
| `delivery`         | `before`          | Vercel freezes a function as soon as it answers, so work after the answer never runs |
| `storage_dir`      | `/tmp/dsb-bridge` | The deployment is read-only                                                           |
| `client_ip_header` | `X-Real-IP`       | The visitor's address; `REMOTE_ADDR` is the runtime's own proxy                       |

With `delivery: before`, a lead is pushed inside the request (at most 8 seconds) and the visitor gets the same
answer whether the push worked or not. The handshake does not wait or push; it makes queued leads due, and the
next lead, health check or flush sends them. A daily Vercel cron calls `flush`.

`/tmp` belongs to one function instance and is lost when the instance is recycled. A lead the ERP refused or could
not take (ERP down, site not connected yet) can be lost with it. Ids stay unique anyway (see Delivery). This is
acceptable for testing. A Vercel production setup would need a database for the queue.

## Development

- `npx vitest run --project bridge` serves the bridge with `php -S` (`dev/router.php` emulates the rewrite and the
  deny rules) against `tools/mock-erp` and checks the whole round trip, also in Vercel mode. CI runs it on PHP
  7.4 and 8.3.
- `npm run preview -- dev-skyline --bridge` serves a design with the real bridge and a mock ERP, connected
  automatically, so a form on the page goes all the way to the mock's push endpoint.
