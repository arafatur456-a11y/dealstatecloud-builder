// Drives publishing in Chromium (M8 "done when": Publish → Connected ✓ with no manual step). A new site is
// published by FTP to a local FTP server whose folder PHP serves like Apache (the site's .htaccess rules, see
// packages/bridge-php/dev/router.php). The platform connects the site to the mock ERP by itself; the page must
// then say Connected ✓, the ERP must know the site and its listings, and an enquiry sent from the published site
// must reach the ERP. Then: a wrong password, publishing changes only, the dashboard, the ZIP, Arabic, a phone.
//   node scripts/qa-publish.mjs [--url http://localhost:3000] [--erp http://127.0.0.1:4180] [--shots dir]
// The platform must run with DSB_ERP_URL set to the mock ERP and DSB_TEST_SITE_URL=http://127.0.0.1:4280 (the
// local address of the published site) and DSB_ALLOW_PRIVATE_HOSTS=1 (the FTP server is on 127.0.0.1); both are
// test-only. Needs DATABASE_URL (to lift the sign-up rate limit).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FtpSrv } from 'ftp-srv';
import mysql from 'mysql2/promise';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', 'http://localhost:3000');
const erp = arg('erp', 'http://127.0.0.1:4180');
const sitePort = Number(arg('site-port', '4280'));
const ftpPort = Number(arg('ftp-port', '4121'));
const shots = arg('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

const problems = [];
const fail = (message) => {
  problems.push(message);
  console.error(`✗ ${message}`);
};
const check = (ok, message) => (ok ? console.log(`✓ ${message}`) : fail(message));

/* ---------- hosting: an FTP server and PHP serving its folder ---------- */

const hosting = mkdtempSync(join(tmpdir(), 'dsb-qa-hosting-'));
const webroot = join(hosting, 'public_html');
mkdirSync(webroot);
const quiet = { child: () => quiet, info() {}, debug() {}, trace() {}, warn() {}, error() {}, fatal() {} };
const ftp = new FtpSrv({
  url: `ftp://127.0.0.1:${ftpPort}`,
  pasv_url: '127.0.0.1',
  pasv_min: 32000,
  anonymous: false,
  log: quiet,
});
ftp.on('login', ({ username, password }, accept, reject) =>
  username === 'noura' && password === 'hosting-pass-1' ? accept({ root: hosting }) : reject(new Error('Bad login')),
);
await ftp.listen();
const router = resolve(import.meta.dirname, '../packages/bridge-php/dev/router.php');
const php = spawn('php', ['-S', `127.0.0.1:${sitePort}`, '-t', webroot, router], {
  stdio: process.env.QA_PHP_LOG ? 'inherit' : 'ignore',
});
const siteUrl = `http://127.0.0.1:${sitePort}`;
for (let i = 0; i < 100; i += 1) {
  if (
    await fetch(siteUrl).then(
      () => true,
      () => false,
    )
  )
    break;
  await new Promise((r) => setTimeout(r, 50));
}

const db = await mysql.createConnection(process.env.DATABASE_URL);
await db.query("DELETE FROM rate_limits WHERE k LIKE 'signup:%'");

const erpState = async () => (await fetch(`${erp}/__mock/state`)).json();

const browser = await chromium.launch();
const context = await browser.newContext({
  locale: 'en-US',
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const page = await context.newPage();
const watch = (p, expected = []) => {
  p.on('console', (m) => {
    if (m.type() !== 'error' || expected.some((code) => m.text().includes(String(code)))) return;
    fail(`console error on ${p.url()}: ${m.text()}`);
  });
  p.on('pageerror', (e) => fail(`page error on ${p.url()}: ${e.message}`));
  p.on('response', (r) => r.status() >= 500 && fail(`HTTP ${r.status()} ${r.url()}`));
};
watch(page, [422]);
const shot = async (name, target = page) =>
  shots && (await target.screenshot({ path: `${shots}/${name}.png`, fullPage: true }));

try {
  /* ---------- account and site ---------- */

  await page.goto(`${base}/sign-up`);
  await page.getByLabel('Your name').fill('Publish QA');
  await page.getByLabel('Email').fill(`publish-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.waitForURL('**/onboarding');
  await page.getByText('Real estate developer').click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('heading', { name: 'Choose a design' }).waitFor();
  await page.getByText('Skyline', { exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Name in English').fill('Noura Homes');
  await page.getByLabel('Name in Arabic').fill('نورة هومز');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Mobile number').fill('0551234567');
  await page.getByRole('button', { name: 'Create my website', exact: true }).click();
  await page.waitForURL('**/dashboard?created=*');
  const siteId = new URL(page.url()).searchParams.get('created');
  const [[row]] = await db.query('SELECT erp_site_id FROM sites WHERE id = ?', [siteId]);
  const erpSiteId = row.erp_site_id;

  await page.locator(`[data-site-id="${siteId}"] [data-publish-site]`).click();
  await page.waitForURL(`**/sites/${siteId}/publish`);
  await page.locator('[data-publish-page]').waitFor();
  check(
    (await page.locator('[data-connection]').first().getAttribute('data-connection')) === 'never',
    'a new site is not published yet',
  );

  /* ---------- FTP settings, connection test ---------- */

  const fill = async (field, value) =>
    page.locator(`[data-field="${field}"] input, [data-field="${field}"] textarea`).fill(value);
  await page.locator('[data-method="ftp"]').click();
  await fill('domain', 'https://noura.example');
  await fill('host', '127.0.0.1');
  await fill('port', String(ftpPort));
  await fill('user', 'noura');
  await fill('password', 'wrong-pass');
  await page.locator('[data-field="secure"] select').selectOption('none');
  await fill('root', 'public_html');
  await page.locator('[data-test]').click();
  const notice = page.locator('[data-notice]');
  await notice.waitFor();
  check(
    (await notice.getAttribute('data-notice')) === 'error' &&
      (await notice.innerText()).includes('refused the user name'),
    'a wrong password is reported as such',
  );
  await fill('password', 'hosting-pass-1');
  await page.locator('[data-test]').click();
  await page.locator('[data-notice="ok"]').waitFor();
  check((await notice.innerText()).includes('/public_html'), 'the connection test signs in and finds the folder');
  check(
    (await page.locator('[data-field="password"] input').inputValue()) === '' &&
      (await page.locator('[data-field="password"]').innerText()).includes('Saved'),
    'the saved password is not sent back to the page',
  );
  const settings = await page.request.get(`${base}/api/sites/${siteId}/deploy`);
  check(!(await settings.text()).includes('hosting-pass-1'), 'the settings API never returns the password');
  const [[deployRow]] = await db.query('SELECT settings, secret_enc FROM site_deploy WHERE site_id = ?', [siteId]);
  check(
    !deployRow.settings.includes('hosting-pass-1') && deployRow.secret_enc.startsWith('v1.'),
    'the password is stored encrypted',
  );
  await shot('01-settings');

  /* ---------- Publish → Connected ✓ ---------- */

  const started = Date.now();
  await page.locator('[data-publish]').click();
  await page.locator('[data-job="done"], [data-job="failed"]').waitFor({ timeout: 120_000 });
  const result = await page.locator('[data-job-result]').innerText();
  check((await page.locator('[data-job]').getAttribute('data-job')) === 'done', `publish finished (${result.trim()})`);
  await page
    .locator('[data-connection="connected"]')
    .first()
    .waitFor({ timeout: 10_000 })
    .catch(() => undefined);
  check(
    (await page.locator('[data-connection-label]').innerText()).includes('Connected ✓'),
    `Publish → Connected ✓ with no manual step (${Math.round((Date.now() - started) / 1000)} s)`,
  );
  check(
    existsSync(join(webroot, 'en/index.html')) && existsSync(join(webroot, 'erp-bridge/config.php')),
    'the files are on the hosting',
  );
  await shot('02-connected');

  const state = await erpState();
  const registered = state.sites.find((s) => s.id === erpSiteId);
  check(registered?.url === siteUrl, 'the ERP connected the site (handshake through its bridge)');
  check((state.properties[erpSiteId] ?? []).length === 24, 'the ERP received the 24 starter units');

  const home = await fetch(`${siteUrl}/en/`);
  check(home.status === 200 && (await home.text()).includes('Noura Homes'), 'the published site answers');
  const health = await (await fetch(`${siteUrl}/wp-json/livix-saas/v1/health`)).json();
  check(health.success === true && Boolean(health.connected_at), 'the bridge reports itself connected');

  /* ---------- an enquiry from the published site reaches the ERP ---------- */

  const visitor = await context.newPage();
  await visitor.goto(`${siteUrl}/en/contact/`);
  const form = visitor.locator('form[data-dsb-form]').first();
  await form.waitFor();
  for (const input of await form.locator('input[required], textarea[required], select[required]').all()) {
    const name = await input.getAttribute('name');
    const type = await input.getAttribute('type');
    const tag = await input.evaluate((el) => el.tagName);
    if (tag === 'SELECT') await input.selectOption({ index: 1 });
    else if (type === 'checkbox') await input.check();
    else await input.fill(name === 'phone' ? '+966500000123' : name === 'email' ? 'visitor@example.com' : 'QA Visitor');
  }
  const phone = form.locator('[name="phone"]');
  if ((await phone.count()) && !(await phone.inputValue())) await phone.fill('+966500000123');
  await visitor.waitForTimeout(3500);
  await form.locator('button[type="submit"]').click();
  let contacts = [];
  for (let i = 0; i < 40 && !contacts.length; i += 1) {
    await new Promise((r) => setTimeout(r, 300));
    contacts = (await erpState()).contacts[erpSiteId] ?? [];
  }
  check(contacts.length > 0, 'an enquiry sent from the published site reaches the ERP');
  await shot('03-enquiry', visitor);
  await visitor.close();

  /* ---------- publish changes only, dashboard ---------- */

  await page.reload();
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/publish') && r.request().method() === 'POST'),
    page.locator('[data-publish]').click(),
  ]);
  await page.locator('[data-job="done"], [data-job="failed"]').waitFor({ timeout: 60_000 });
  const again = await page.locator('[data-job-result]').innerText();
  check(again.includes('0 files uploaded, 0 removed'), `publishing again uploads nothing unchanged (${again.trim()})`);

  await page.locator('[data-check]').click();
  await page.waitForResponse((r) => r.url().endsWith('/connection'));
  check(
    (await page.locator('[data-connection-label]').innerText()).includes('Connected ✓'),
    'Check now confirms the connection',
  );

  await page.goto(`${base}/dashboard`);
  const card = page.locator(`[data-site-id="${siteId}"]`);
  check(
    (await card.locator('[data-connection]').innerText()).includes('Connected ✓'),
    'the dashboard shows Connected ✓',
  );
  check((await card.innerText()).includes('noura.example'), 'the dashboard shows the site address');
  await shot('04-dashboard');

  /* ---------- the site going away, ZIP and "Verify and connect" ---------- */

  php.kill();
  await page.goto(`${base}/sites/${siteId}/publish`);
  await page.locator('[data-check]').click();
  await page.waitForResponse((r) => r.url().endsWith('/connection'));
  check(
    (await page.locator('[data-connection-label]').innerText()).includes('does not answer'),
    'a site that stops answering is reported',
  );

  await page.locator('[data-method="zip"]').click();
  const download = page.waitForEvent('download');
  await page.locator('[data-download]').click();
  const zip = await download;
  check(zip.suggestedFilename() === `${erpSiteId}-site.zip`, 'the ZIP downloads');
  // Unpacked on the hosting (the FTP upload put the same files there): the site is up again.
  const php2 = spawn('php', ['-S', `127.0.0.1:${sitePort}`, '-t', webroot, router], { stdio: 'ignore' });
  for (let i = 0; i < 100; i += 1) {
    if (
      await fetch(siteUrl).then(
        () => true,
        () => false,
      )
    )
      break;
    await new Promise((r) => setTimeout(r, 50));
  }
  await page.locator('[data-verify]').click();
  await page.waitForResponse((r) => r.url().endsWith('/connection'));
  check(
    (await page.locator('[data-connection-label]').innerText()).includes('Connected ✓'),
    'Verify and connect connects the ZIP site',
  );
  php2.kill();
  await page.reload();
  await page.locator('[data-publish-page]').waitFor();
  check(
    (await page.locator('[data-method="ftp"]').getAttribute('aria-checked')) === 'true' &&
      (await page.locator('[data-field="host"] input').inputValue()) === '127.0.0.1',
    'the ZIP download keeps the FTP settings',
  );

  /* ---------- access, Arabic, phone ---------- */

  const stranger = await browser.newContext();
  const denied = await stranger.request.get(`${base}/api/sites/${siteId}/publish`);
  check(denied.status() === 401, 'the publish API needs the owner');
  const forged = await page.request.post(`${base}/api/sites/${siteId}/publish`, {
    data: {},
    headers: { Origin: 'https://evil.example' },
  });
  check(forged.status() === 403, 'publishing from another origin is refused');
  await stranger.close();

  await context.addCookies([{ name: 'dsb_lang', value: 'ar', url: base }]);
  await page.reload();
  await page.locator('[data-publish-page]').waitFor();
  check((await page.locator('html').getAttribute('dir')) === 'rtl', 'the publish page works in Arabic (right to left)');
  check((await page.locator('h1').innerText()).includes('النشر'), 'the publish page speaks Arabic');
  await page.locator('[data-method="ftp"]').click();
  await shot('05-arabic');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  check(overflow <= 1, `no sideways scrolling at 390 px (${overflow}px)`);
  await shot('06-phone');
} catch (error) {
  fail(`stopped: ${error instanceof Error ? `${error.message} ${error.cause ?? ''}` : String(error)}`);
  await shot('error');
} finally {
  await browser.close();
  await db.end();
  php.kill();
  await ftp.close();
  rmSync(hosting, { recursive: true, force: true });
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('\nPublishing QA passed');
process.exit(0);
