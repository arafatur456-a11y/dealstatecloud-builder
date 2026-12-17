// Checks an Apache-style export (npm run export -- --host apache) served by a real web server: Apache (generic
// cPanel), LiteSpeed (Hostinger) or nginx with deploy/nginx/site.conf. The same checks for every server:
//   pages, language 404s, trailing slashes, compression, caching and security headers (CSP included, with no
//   violation in Chromium), nothing private served (bridge code, config, queue, hidden files), and the ERP
//   round trip: health, handshake refused without the key, connect through the mock ERP, a lead from the page.
//   node scripts/qa-hosts.mjs --url http://127.0.0.1:8081 --dir out/export/<site>-apache [--erp http://127.0.0.1:4180]
//                             [--name apache] [--shots dir] [--htaccess full|rewrite]
// --htaccess rewrite: the server applies only the rewrite rules of .htaccess files (OpenLiteSpeed), so headers,
// caching and the language 404 pages come from its own settings; those checks become notes. Everything about
// private files, the bridge and the ERP stays a requirement.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', '').replace(/\/+$/, '');
const dir = arg('dir', '');
const erp = arg('erp', 'http://127.0.0.1:4180').replace(/\/+$/, '');
const name = arg('name', 'host');
const shots = arg('shots', '');
const rewriteOnly = arg('htaccess', 'full') === 'rewrite';
if (!base || !dir) throw new Error('--url and --dir are required');
if (shots) mkdirSync(shots, { recursive: true });

const configPhp = readFileSync(join(dir, 'erp-bridge/config.php'), 'utf8');
const setting = (key) => new RegExp(`'${key}' => '([^']*)'`).exec(configPhp)?.[1] ?? '';
const secret = setting('secret');
const siteId = setting('site_id');
if (secret.length < 24 || !siteId) throw new Error('no site id or secret in erp-bridge/config.php');

const problems = [];
const check = (ok, message) => {
  if (ok) console.log(`✓ [${name}] ${message}`);
  else {
    problems.push(message);
    console.error(`✗ [${name}] ${message}`);
  }
};

// Behaviour that needs .htaccess beyond rewrites (Header, ErrorDocument): a note on rewrite-only servers.
const server = (ok, message) =>
  rewriteOnly && !ok ? console.log(`– [${name}] ${message} (not from .htaccess on this server)`) : check(ok, message);

const seen = [];
async function get(path, init = {}) {
  const response = await fetch(`${base}${path}`, { redirect: 'manual', ...init });
  const body = Buffer.from(await response.arrayBuffer());
  seen.push({ path, body });
  return { status: response.status, headers: response.headers, body, text: body.toString('utf8') };
}

/* ---------- pages ---------- */

const home = await get('/en/', { headers: { 'Accept-Encoding': 'gzip' } });
check(home.status === 200 && home.headers.get('content-type')?.startsWith('text/html'), 'serves /en/ as HTML');
server(home.headers.get('content-encoding') === 'gzip', `compresses pages (${home.headers.get('content-encoding')})`);
server(/must-revalidate/.test(home.headers.get('cache-control') ?? ''), 'pages are revalidated');
const csp = home.headers.get('content-security-policy') ?? '';
server(
  /script-src 'self' 'sha256-/.test(csp) && csp.includes("object-src 'none'"),
  'sends the Content-Security-Policy',
);
for (const [header, value] of [
  ['x-content-type-options', 'nosniff'],
  ['x-frame-options', 'SAMEORIGIN'],
  ['referrer-policy', 'strict-origin-when-cross-origin'],
])
  server(home.headers.get(header) === value, `sends ${header}: ${value}`);
const ar = await get('/ar/');
check(ar.status === 200 && /<html[^>]+dir="rtl"/.test(ar.text), 'serves /ar/ right to left');

const root = await get('/');
check(
  root.status === 200 ? root.text.includes("location.replace('/'") : [301, 302, 307, 308].includes(root.status),
  `the root sends visitors to their language (${root.status})`,
);

const asset = home.text.match(/\/assets\/[^"']+\.css/)?.[0];
const css = asset ? await get(asset) : null;
server(
  css?.status === 200 && /max-age=31536000/.test(css.headers.get('cache-control') ?? ''),
  'fingerprinted assets are cached for a year',
);

const slash = await get('/en/about');
check(
  [301, 302, 307, 308].includes(slash.status) && /\/en\/about\/$/.test(slash.headers.get('location') ?? ''),
  `/en/about gains its trailing slash (${slash.status} → ${slash.headers.get('location')})`,
);

const notFoundEn = await get('/en/no-such-page/');
const notFoundAr = await get('/ar/no-such-page/');
const notFound = await get('/no-such-page');
server(
  notFoundEn.status === 404 && /<html[^>]+lang="en"/.test(notFoundEn.text),
  'unknown English page: 404 in English',
);
server(notFoundAr.status === 404 && /<html[^>]+lang="ar"/.test(notFoundAr.text), 'unknown Arabic page: 404 in Arabic');
check(notFound.status === 404, 'unknown address: 404');

/* ---------- nothing private is served ---------- */

const storage = `bridge-${createHash('sha256').update(`dsb-storage|${secret}`).digest('hex').slice(0, 20)}`;
for (const path of [
  '/erp-bridge/config.php',
  '/erp-bridge/forms.json',
  '/erp-bridge/lib/store.php',
  '/erp-bridge/lib/',
  '/erp-bridge/storage/',
  `/erp-bridge/storage/${storage}.sqlite`,
  `/erp-bridge/storage/${storage}.json`,
  '/erp-bridge/',
  '/.htaccess',
  '/erp-bridge/.htaccess',
  '/.git/config',
]) {
  const response = await get(path);
  check(
    [403, 404].includes(response.status) && !response.text.includes(secret) && !response.text.includes('<?php'),
    `${path} is not served (${response.status})`,
  );
}

/* ---------- the ERP bridge ---------- */

const health = await get('/wp-json/livix-saas/v1/health');
const healthBody = JSON.parse(health.text || '{}');
check(health.status === 200 && healthBody.configured === true, `the bridge answers health (${healthBody.storage})`);
const index = await get('/wp-json/livix-saas/v1');
check(
  index.status === 200 && JSON.parse(index.text).namespace === 'livix-saas/v1',
  'the bridge answers the route list',
);
const refused = await get('/wp-json/livix-saas/v1/site/handshake', {
  method: 'POST',
  headers: { 'X-Internal-Secret': 'x'.repeat(48) },
});
check(refused.status === 403, `a handshake with the wrong key is refused (${refused.status})`);

const name_ = setting('name');
const connect = await fetch(`${erp}/api/sites/connect`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ id: siteId, name: name_, url: base, secret }),
});
check(connect.ok, `the ERP connects to the site through the bridge (${connect.status})`);

/* ---------- in a browser: CSP holds, scripts run, a lead reaches the ERP ---------- */

const browser = await chromium.launch();
const page = await browser.newPage();
const violations = [];
await page.addInitScript(() => {
  document.addEventListener('securitypolicyviolation', (e) => {
    window.__cspViolations = window.__cspViolations ?? [];
    window.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`);
  });
});
page.on('console', (m) => /Content.Security.Policy/i.test(m.text()) && violations.push(m.text()));
page.on('pageerror', (e) => violations.push(`page error: ${e.message}`));
for (const path of ['/', '/en/', '/ar/', '/en/contact/']) {
  await page.goto(`${base}${path}`);
  await page.waitForLoadState('networkidle');
  violations.push(...(await page.evaluate(() => window.__cspViolations ?? [])));
}
check(
  await page.evaluate(() => document.documentElement.classList.contains('js')),
  'the inline script runs under the CSP (no-js → js)',
);

const before = ((await (await fetch(`${erp}/__mock/state`)).json()).contacts[siteId] ?? []).length;
// A new visitor each run: the ERP merges enquiries from the same email or phone into one contact.
const visitorEmail = `visitor-${name}-${Date.now()}@example.com`;
const visitorPhone = `+9665${String(Date.now()).slice(-8)}`;
const form = page.locator('form[data-dsb-form]').first();
await form.waitFor();
for (const input of await form.locator('input[required], textarea[required], select[required]').all()) {
  const field = await input.getAttribute('name');
  const type = await input.getAttribute('type');
  const tag = await input.evaluate((el) => el.tagName);
  if (tag === 'SELECT') await input.selectOption({ index: 1 });
  else if (type === 'checkbox') await input.check();
  else await input.fill(field === 'phone' ? visitorPhone : field === 'email' ? visitorEmail : 'Host QA');
}
const phone = form.locator('[name="phone"]');
if ((await phone.count()) && !(await phone.inputValue())) await phone.fill(visitorPhone);
await page.waitForTimeout(2000); // the bridge ignores forms sent faster than a person types
await form.locator('button[type="submit"]').click();
let contacts = [];
for (let i = 0; i < 50 && contacts.length <= before; i += 1) {
  await new Promise((r) => setTimeout(r, 300));
  contacts = (await (await fetch(`${erp}/__mock/state`)).json()).contacts[siteId] ?? [];
}
check(contacts.length > before, 'an enquiry sent from the page reaches the ERP');
violations.push(...(await page.evaluate(() => window.__cspViolations ?? [])));
check(
  violations.length === 0,
  `no CSP violations or page errors${violations.length ? `: ${violations.join(' | ')}` : ''}`,
);
if (shots) await page.screenshot({ path: `${shots}/${name}-contact.png`, fullPage: true });
await browser.close();

const after = await get('/wp-json/livix-saas/v1/health');
const queue = JSON.parse(after.text).queue ?? {};
check(
  Boolean(JSON.parse(after.text).connected_at) && queue.pending === 0,
  'the bridge reports connected, nothing waiting',
);

check(!seen.some((r) => r.body.includes(secret)), 'the site key appears in no response');

if (problems.length) {
  console.error(`\n[${name}] ${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`\n[${name}] Host QA passed`);
