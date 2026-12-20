# Security review (M10, 2026-12-17)

Scope: the ERP bridge on customers' hosts, the exported sites, the platform (accounts, builder, content,
publishing) and every secret they hold. Each finding below was fixed in M10 with a test, unless it is listed under
"Accepted".

## Secrets: where each one lives

| Secret | Stored | Never |
| --- | --- | --- |
| Site ERP key (48 chars) | Platform DB, AES-256-GCM (`DSB_ENCRYPTION_KEY`); on the host only in `erp-bridge/config.php` (Apache/LiteSpeed/nginx) or the `DSB_BRIDGE_SECRET` variable (Vercel) | In a page, asset, `forms.json` or `vercel.json`: the export refuses to build if it would be (`assertSecretContained`), and the cross-host checks fetch every private path and look for it in every response |
| FTP/SFTP passwords, SSH keys, Vercel tokens | Platform DB, AES-256-GCM | Returned to the browser (the API says only whether one is stored) |
| `DSB_ENCRYPTION_KEY`, `CRON_SECRET`, database password | Server environment (`/etc/dsb/platform.env`, mode 640; Vercel project settings) | In the repository or backups |
| Session tokens | Cookie (httpOnly, Secure, SameSite=Lax); the DB keeps only their hash | Readable by page scripts |
| Account passwords | scrypt hashes | Logged or returned |

## Findings fixed in M10

1. **Brand font names reached the page's `<style>` unescaped.** A name such as `x</style><script>…` would have
   run script in the preview, which shares the platform's origin. Font names are now limited to letters, digits,
   spaces and hyphens in the schema (`dsb.fontName`, both languages), and the renderer strips anything else.
2. **Private-address check bypass.** `::ffff:7f00:1` (loopback written as IPv4-mapped IPv6) and several special
   ranges (0/8, 198.18/15, multicast, NAT64, documentation ranges) passed the check that stops the platform from
   publishing to its own network. The check now uses `BlockList` for both families and unpacks mapped addresses.
3. **DNS rebinding between the check and the connection.** The FTP/SFTP host was resolved for the check, then
   again by the client. The checked address is now the one connected to (TLS still verifies the host name).
4. **The health check fetched the site's address unchecked.** A site's domain pointing at an internal address
   made the platform request it. The address is now checked first.
5. **Rate limits keyed on a client-supplied address.** Without `X-Real-IP`, the first `X-Forwarded-For` entry
   (set by the client) was used. Now the last one (added by the nearest proxy); the VPS nginx always sets
   `X-Real-IP`.
6. **Exported sites had no Content-Security-Policy.** They now send one built from the export: scripts from the
   site only plus the hashes of the two inline scripts, no plugins, frames only for the OpenStreetMap embed a
   visitor asks for, forms and requests to the site only.
7. **Bridge folder privacy depended on `Require` in `erp-bridge/.htaccess`.** OpenLiteSpeed ignores it; the root
   `.htaccess` now also refuses the folder (except `index.php`) with a rewrite rule.
8. **A server that hands out `config.php` as text went unnoticed.** The platform's health check now requests it
   and shows the site as **Unsafe** (`exposed`), with what to do (`docs/HOSTING.md`).
9. **Content editor accessibility** (not security): see the accessibility section of the release checklist.

## Checked and found sound

- **Bridge:** the key is compared in constant time; handshakes, leads and flushes are rate limited per address
  and overall; leads are validated against the form definitions, size-limited, honeypot and timing checked, and
  accepted only from the site's own origin; pushes to the ERP are HMAC-signed with a timestamp and never follow
  redirects; the queue's file name is derived from the key; `config.php` and `lib/*.php` answer 404 when requested
  directly; errors are logged without detail to the visitor.
- **Platform:** every write endpoint checks the owner and the `Origin` header (server actions are checked by
  Next.js); uploads are recognised by their bytes, only raster images and PDFs, served with
  `Content-Security-Policy: sandbox` and `nosniff`, PDFs as downloads; template output is escaped (rich text,
  JSON blocks and links included: links accept only `https:`, `tel:`, `mailto:`, `#` and site paths); the
  platform sends CSP, HSTS, `X-Frame-Options`, `nosniff` and `Referrer-Policy`; sign-in takes the same time for
  unknown addresses; the scheduled job needs `CRON_SECRET` (constant-time compare) and on the VPS is closed to the
  internet; SFTP host keys are pinned on first use.

## Accepted (known, documented)

- **The preview runs on the platform's origin.** It renders only escaped content; a separate preview domain would
  remove the residual risk of a future template bug. Revisit before opening sign-up to the public.
- **No password reset, e-mail verification or two-factor sign-in yet.** Needed before public sign-up; outside
  Phase 1's scope.
- **The bridge's health answer is public** (versions, storage kind, queue counts, last delivery). It holds no
  personal data or key; the platform and the ERP need it without a key.
- **The ERP address may be `http://`** for local testing. Production should always use `https://`; the release
  checklist checks it.
- **The health check's request can still be re-resolved by `fetch`** after the address check (a narrower rebinding
  window than before; the answer is only parsed for a few known fields).

# WordPress theme review (W8, 2026-12-20)

Scope: `wordpress/dealstate-theme` (everything the release ZIP ships except `vendor/` and `dist/`).

## Automated: PHPCS

`tools/phpcs/phpcs.xml.dist` runs WordPress Coding Standards 3 (`WordPress.Security`, `WordPress.DB`,
`WordPress.PHP`, `WordPress.WP`, i18n with the `dealstate` text domain, global prefixes) and PHPCompatibilityWP
for PHP 8.0 and later. CI runs it in the `wordpress` job; it reports 0 errors and 0 warnings. Layout-only sniffs
are left out. Run it locally:

```bash
cd tools/phpcs && composer install && vendor/bin/phpcs
```

Excluded on purpose, with the reason in the ruleset: `file_get_contents` (only the theme's own bundled JSON is
read), `SlowDBQuery` (performance hints; listing and profile lookups need meta queries), unused callback parameters
(hook signatures). Each remaining `phpcs:ignore` in the theme gives its reason on the same line.

Fixed in W8: four comparisons rewritten in Yoda order, two mixed `&&`/`||` conditions given explicit parentheses,
a `for` loop with a function call in its test rewritten as a `while`, and `strpos() === 0` replaced by
`str_starts_with()`. None of these changed behaviour (parity 264/264 and the lead parity checks still pass).

Exception messages are not HTML-escaped on purpose: the importer shows them with `textContent` and WP-CLI prints
them as text, so escaping would show entities. The template exceptions name bundled files only.

## Manual review of entry points

| Entry point | Guard |
| --- | --- |
| `POST /wp-json/dealstate/v1/lead` (public by design) | Same validation as the bridge (lead parity checks), rate limits per visitor and for the site, honeypot and too-fast checks, body size limit; writes through `$wpdb->insert` (prepared) into the livix-saas tables. |
| `wp_ajax_dsb_import` | `check_ajax_referer( 'dsb_import' )`, then `edit_theme_options` + `publish_pages` + `upload_files`; design id through `sanitize_key` and checked against the built designs. |
| `admin_post_dsb_demo_remove` | `check_admin_referer`, same capabilities; removes only posts marked as demo content. |
| `admin_post_dsb_page_create` / `dsb_page_reset` | `check_admin_referer( action:key )`, `edit_pages`; reset also needs `delete_post` on the page. |
| Listing and project editor save | Per-post nonce `dsb_save_<id>`, `edit_post`; every field validated by `Content\Validate` (the schema's rules) before it is stored. |
| Agent and developer box | Per-post nonce `dsb_people_<id>`, `edit_post`, ids through `absint` and checked to be an account of that role. |
| Profile fields on the user screen | Per-user nonce `dsb_profile_<id>`, `edit_user`; text sanitised and cut to length, phone and FAL number by pattern, photo only an image attachment and only for `upload_files`. A pending (unapproved) account is never public. |
| Elementor editor language (`wp_ajax_dsb_edit_lang`) | `check_ajax_referer`, `edit_pages`. |
| Customizer settings | `sanitize_hex_color` for colours, fonts only from the bundled list, text through `sanitize_text_field` / `sanitize_textarea_field` and the field's pattern (phone, email, https URL, licence). |
| Router redirects | `wp_safe_redirect` only, to URLs the theme builds itself; `?s=` is passed on URL-encoded. |
| Search query (`?q=`, filters, sort) | Read-only; values matched against the page's own options, `q` cut and printed escaped by the templates. |

Output: pages are rendered by mustache.php from the design templates, which escape every value. The few raw
(`{{{…}}}`) values are built by the theme itself: rich text (`Html::rich_text` escapes and then adds `<p>`/`<br>`),
inline JSON (`Html::inline_json` escapes `<`, `>` and `&`), and the tokens CSS (colours must match a hex pattern,
font names are stripped to letters, digits, spaces and hyphens). Admin screens escape with `esc_html`,
`esc_attr`, `esc_url` and `esc_textarea`.

The theme stores no ERP secret and no password: the ERP connection belongs to the livix-saas plugin.
