# @dsb/publisher — site export (M4) and deploy (M8)

`buildExport()` turns one site into every file to upload: the pages in all languages (with per-language 404
pages, `robots.txt` and `sitemap.xml`), the ERP bridge, and the host's server settings. `zipFiles()` packs them
into a ZIP that is byte-for-byte the same for the same site.

| Host     | For                                  | Server settings                                     | ERP key                                       | Leads are sent                    |
| -------- | ------------------------------------ | --------------------------------------------------- | --------------------------------------------- | --------------------------------- |
| `vercel` | Testing (now), any Vercel project    | `vercel.json`: routes, headers, the bridge function | `DSB_BRIDGE_SECRET` environment variable      | before the visitor gets an answer |
| `apache` | Hostinger, any cPanel (final target) | `.htaccess` at the root, in `assets/`, `media/`, `en/`, `ar/` | `erp-bridge/config.php` (never served) | right after the answer            |

Both give the same addresses: `/wp-json/livix-saas/v1/*` reaches the bridge, nothing else in `erp-bridge/` is
served, fingerprinted assets are cached for a year, pages are revalidated, `/en/about` gains its slash, and an
unknown address gets the 404 page of its language.

## Export from the command line

```bash
npm run export -- dev-skyline --domain https://aurum-demo.vercel.app --erp https://erp.example.com
```

Options: `--host vercel|apache` (default `vercel`), `--site path/to/site.json` (default: the design's demo),
`--site-id id` (default: the site's id), `--site-url http://127.0.0.1:8081` (where the site answers when that is
not its domain: local test servers; the pages keep the domain). It writes `out/export/<site-id>-<host>/` and the
same files as `out/export/<site-id>-<host>.zip`, and prints the next steps. Apache exports also get
`out/export/<site-id>-apache.nginx.conf`, the same rules as an nginx server block (`--nginx-root`, `--php-fpm`
fill in its folder and PHP-FPM address; see `docs/HOSTING.md`).

Every export sends a Content-Security-Policy built from the hashes of its pages' inline scripts, and fails if the
site's key would end up in any file but `erp-bridge/config.php`.

The ERP key and site uid are generated once and kept in `.dsb/sites/<site-id>.json` (git-ignored, standing in for
the platform's database until M5), so re-exports keep the same identity. The ERP refuses a second site with the
same id but a different uid, so keep that file.

### Deploy to Vercel

The project's address must be the `--domain` given to the export (`<project>.vercel.app`, or a custom domain).

```bash
cd out/export/aurum-demo-vercel
```

```bash
npx vercel link
```

```bash
npx vercel env add DSB_BRIDGE_SECRET production
```

Paste the `secret` from `.dsb/sites/aurum-demo.json` when it asks.

```bash
npx vercel deploy --prod
```

The project needs no build step (framework "Other"). The bridge runs on the community
[`vercel-php`](https://github.com/vercel-community/php) runtime (`vercel-php@0.7.4`, PHP 8.3). Re-exporting keeps
the folder's `.vercel/` link.

### Upload to Hostinger / cPanel

Export with `--host apache --domain https://www.example.sa`, then extract the ZIP into `public_html`. Hidden files
(`.htaccess`) must come along; hPanel's and cPanel's file managers extract them. PHP 7.4 or later. Other servers
(nginx, OpenLiteSpeed): `docs/HOSTING.md`.

### Connect to the ERP

```bash
npm run connect -- aurum-demo
```

This calls the ERP's `POST /api/sites/connect` with the site's id, name, address and key: the same call the
ERP's own `/connect` page makes (the export also prints a link to that page, filled in except for the key). The ERP
then calls the site's handshake, and the command prints the bridge's health before and after.

## Deploy (M8)

The platform publishes with these; they also work on their own.

| Function | What it does |
| --- | --- |
| `planDeploy(files, manifest)` | Compares the export with the manifest of the last deploy (path → sha256) and lists what to upload (assets first, pages next, `.htaccess` last) and what to remove. Files the server makes itself, like the bridge's `storage/`, are in no manifest and never touched. |
| `syncFiles(remote, plan, …)` | Uploads under a temporary name and renames, so visitors never see half a file. Reports progress, saves checkpoints of the manifest, and stops cleanly at a deadline so the next run resumes. |
| `openFtp` / `testFtp` | FTP, explicit FTPS (default) or implicit FTPS with basic-ftp. A certificate whose name differs can be accepted on request (common on shared hosting). |
| `openSftp` / `testSftp` | SFTP with ssh2: password or private key. The server's host key is reported on first use and refused if it changes after being pinned. |
| `vercelProject` / `vercelDeploy` / `testVercel` | The Vercel REST API with the user's token: creates the project, sets `DSB_BRIDGE_SECRET` as an encrypted environment variable, uploads only files Vercel lacks (`missing_files`), and waits until the deployment is ready. |
| `checkHealth(url)` | Reads the bridge's `/wp-json/livix-saas/v1/health`: answering, configured, connected to the ERP, queued leads. |

`buildExport({ …, siteUrl })` is for tests and local runs: the ERP connects to `siteUrl` (such as
`http://127.0.0.1:4280`) while the pages keep the real domain.

## Tests

`test/export.test.ts` exports the demo for both hosts and checks the files. It then serves the Vercel export the
way Vercel does: `test/vercel-emulator.ts` applies `vercel.json`'s routes in order and runs the function like
the vercel-php runtime. Through that, it checks headers, redirects, 404 pages, that no bridge file is served, and
a full connect plus lead delivery against `tools/mock-erp`.

`test/deploy.test.ts` publishes the Apache export to a local FTP server (ftp-srv) whose folder PHP serves like
Apache (`packages/bridge-php/dev/router.php`), connects it to the mock ERP and reads its health. Then it checks
incremental deploys (nothing unchanged is uploaded, stale files go, the bridge's storage stays), stopping at a
deadline and resuming, SFTP against a small ssh2 server (`test/sftp-server.ts`: host key pinning, nested
folders, replacing files), and the Vercel API flow against a mock.
