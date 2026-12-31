// Drives the site dashboard and the builder's loading in Chromium, against a site published by FTP to a local
// server (like qa-publish.mjs):
//  - the builder shows the page before its own code has loaded, never stays blank, survives broken pictures and a
//    failed page, and switches language and screen size without reloading;
//  - listings: add, edit, duplicate, delete, filters, bulk changes; types, fields, people, reviews, partners;
//  - a change made in the dashboard shows in the builder, the preview and, after "Update live site", the live site;
//  - enquiries and page views of the live site arrive in the dashboard;
//  - every screen in Arabic (right to left) and at phone width, with nothing cut off.
//   node scripts/qa-dashboard.mjs [--url http://localhost:3000] [--shots dir]
// The platform must run as for qa-publish.mjs, and with DSB_PUBLIC_URL set to its own address. Needs DATABASE_URL.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FtpSrv } from 'ftp-srv';
import mysql from 'mysql2/promise';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', 'http://localhost:3000');
const sitePort = Number(arg('site-port', '4280'));
const ftpPort = Number(arg('ftp-port', '4122'));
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

const hosting = mkdtempSync(join(tmpdir(), 'dsb-qa-dash-'));
const webroot = join(hosting, 'public_html');
mkdirSync(webroot);
const quiet = { child: () => quiet, info() {}, debug() {}, trace() {}, warn() {}, error() {}, fatal() {} };
const ftp = new FtpSrv({
  url: `ftp://127.0.0.1:${ftpPort}`,
  pasv_url: '127.0.0.1',
  pasv_min: 33000,
  anonymous: false,
  log: quiet,
});
ftp.on('login', ({ username, password }, accept, reject) =>
  username === 'noura' && password === 'hosting-pass-1' ? accept({ root: hosting }) : reject(new Error('Bad login')),
);
await ftp.listen();
const router = resolve(import.meta.dirname, '../packages/bridge-php/dev/router.php');
const php = spawn('php', ['-S', `127.0.0.1:${sitePort}`, '-t', webroot, router], { stdio: 'ignore' });
const live = `http://127.0.0.1:${sitePort}`;

const db = await mysql.createConnection(process.env.DATABASE_URL);
await db.query("DELETE FROM rate_limits WHERE k LIKE 'signup:%'");

const browser = await chromium.launch();
const context = await browser.newContext({
  locale: 'en-US',
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
context.setDefaultTimeout(12_000);
const page = await context.newPage();
/** Set while something is broken on purpose. */
let breaking = false;
const watch = (p) => {
  p.on('console', (m) => {
    if (m.type() === 'error' && !breaking && !m.text().includes('422'))
      fail(`console error on ${p.url()}: ${m.text()}`);
  });
  p.on('pageerror', (e) => fail(`page error on ${p.url()}: ${e.message}`));
  p.on('response', (r) => r.status() >= 500 && !breaking && fail(`HTTP ${r.status()} ${r.url()}`));
};
watch(page);
page.on('dialog', (dialog) => void dialog.accept());
const shot = async (name, target = page) =>
  shots && (await target.screenshot({ path: `${shots}/${name}.png`, fullPage: true }));
const step = (title) => console.log(`\n${title}`);
const until = async (test, ms = 15_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) {
    const value = await test().catch(() => null);
    if (value) return value;
  }
  return null;
};
const toast = (tone = 'ok') => page.locator(`[data-toast="${tone}"]`).last().waitFor({ timeout: 10_000 });

/** The page shown in the builder's canvas. */
const canvas = (p = page) => p.frameLocator('[data-preview-frame="front"]');
/** Whether the canvas shows a page: sections with text and a height, in this direction, with this text. */
const inCanvas = (want, timeout, p = page) =>
  p
    .waitForFunction(
      ({ dir, text }) => {
        const doc = document.querySelector('[data-preview-frame="front"]')?.contentDocument;
        if (!doc?.body || (dir && doc.documentElement.dir !== dir)) return false;
        if (text && !doc.body.innerText.includes(text)) return false;
        const sections = [...doc.querySelectorAll('[data-dsb-section]')];
        return sections.filter((el) => el.offsetHeight > 40 && el.innerText.trim()).length > 2;
      },
      want,
      { timeout, polling: 50 },
    )
    .then(
      () => true,
      () => false,
    );

const create = async (design) => {
  await page.goto(`${base}/onboarding?template=${design}`);
  await page.getByLabel('Name in English').fill('Noura Homes');
  await page.getByLabel('Name in Arabic').fill('نورة هومز');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Mobile number').fill('0551234567');
  await page.getByRole('button', { name: 'Create my website' }).click();
  await page.waitForURL('**/sites/*/edit');
  return page.url().split('/sites/')[1].split('/')[0];
};

try {
  await page.goto(`${base}/sign-up`);
  await page.getByLabel('Your name').fill('Dashboard QA');
  await page.getByLabel('Email').fill(`dash-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.waitForURL('**/onboarding');

  /* ---------- the builder's loading ---------- */

  step('Builder loading');
  const designs = ['agent-compass-door', 'dev-heritage-estates', 'agent-houzez-crm-blue'];
  let siteId = '';
  for (const design of designs) {
    siteId = await create(design);
    const visitor = await context.newPage();
    watch(visitor);
    // The editor's own code arrives 4 s late: what shows before that does not depend on it.
    await visitor.route('**/_next/static/**/*.js', async (route) => {
      await new Promise((r) => setTimeout(r, 4000));
      await route.continue().catch(() => undefined);
    });
    const start = Date.now();
    await visitor.goto(`${base}/sites/${siteId}/edit`, { waitUntil: 'commit' });
    const painted = await inCanvas({}, 20_000, visitor);
    const took = Date.now() - start;
    check(painted && took < 4000, `${design}: the page is on the canvas before the editor's code (${took} ms)`);
    await visitor.unrouteAll({ behavior: 'ignoreErrors' });
    await visitor.close();

    const again = Date.now();
    await page.goto(`${base}/sites/${siteId}/edit`, { waitUntil: 'commit' });
    const ready = await inCanvas({}, 10_000);
    const usable = await page
      .locator('[data-canvas-cover]')
      .waitFor({ state: 'detached', timeout: 10_000 })
      .then(
        () => true,
        () => false,
      );
    const all = Date.now() - again;
    check(ready && usable && all < 6000, `${design}: ready to edit in ${all} ms`);
  }

  await page.evaluate(() => (window.qaSameEditor = true));
  await page.locator('[data-preview-lang="ar"]').click();
  check(await inCanvas({ dir: 'rtl' }, 10_000), 'Arabic: the canvas turns to rtl');
  await page.locator('[data-preview-lang="en"]').click();
  check(await inCanvas({ dir: 'ltr' }, 10_000), 'English: back to ltr');
  const width = () => page.locator('[data-preview-frame="front"]').evaluate((el) => el.clientWidth);
  const wide = await width();
  await page.locator('[data-device="phone"]').click();
  check(Boolean(await until(async () => (await width()) < 500)), 'the phone size narrows the canvas');
  check(await inCanvas({}, 5000), 'the page stays on the canvas at phone size');
  await page.locator('[data-device="desktop"]').click();
  await until(async () => (await width()) === wide);
  check(await page.evaluate(() => window.qaSameEditor === true), 'none of it reloaded the editor');

  breaking = true;
  await page.route('**/media/**', (route) => route.abort());
  await page.goto(`${base}/sites/${siteId}/edit`);
  check(await inCanvas({}, 10_000), 'pictures that do not load leave the page standing');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  const frameUrl = await page.locator('[data-preview-frame="front"]').evaluate((el) => el.contentWindow.location.href);
  await page.route(`${frameUrl.split('?')[0]}*`, (route) => route.abort());
  await page.goto(`${base}/sites/${siteId}/edit`);
  const retry = page.locator('[data-canvas-retry]');
  const offered = await retry.waitFor({ timeout: 25_000 }).then(
    () => true,
    () => false,
  );
  check(offered, 'a page that cannot load says so and offers to try again');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  if (offered) await retry.click();
  check(await inCanvas({}, 15_000), 'trying again brings the page back');
  breaking = false;

  /* ---------- publishing, so that there is a live site ---------- */

  step('Dashboard and first publishing');
  await page.locator('[data-to-dashboard]').click();
  await page.locator('[data-page="overview"]').waitFor();
  check((await page.locator('[data-live-state]').getAttribute('data-live-state')) === 'draft', 'a new site is a draft');
  const kpi = async (id) => Number(await page.locator(`[data-kpi="${id}"]`).getAttribute('data-value'));
  const total = await kpi('total');
  check(total > 5 && (await kpi('featured')) > 0, `the overview counts the listings (${total})`);
  await shot('01-overview-empty');

  await page.goto(`${base}/sites/${siteId}/publish`);
  const fill = (field, value) => page.locator(`[data-field="${field}"] input`).fill(value);
  await page.locator('[data-method="ftp"]').click();
  await fill('domain', 'https://noura.example');
  await fill('host', '127.0.0.1');
  await fill('port', String(ftpPort));
  await fill('user', 'noura');
  await fill('password', 'hosting-pass-1');
  await page.locator('[data-field="secure"] select').selectOption('none');
  await fill('root', 'public_html');
  await page.locator('[data-publish]').click();
  await page.locator('[data-job="done"], [data-job="failed"]').waitFor({ timeout: 120_000 });
  check((await page.locator('[data-job]').getAttribute('data-job')) === 'done', 'the site is published');
  await page.locator('[data-job-result] [data-manage-site]').click();
  await page.locator('[data-page="overview"]').waitFor();
  const waiting = async () =>
    (await page.locator('[data-live-state]').count())
      ? await page.locator('[data-live-state]').getAttribute('data-live-state')
      : '';
  await until(async () => (await waiting()) === '', 5000);
  check(
    (await waiting()) === '',
    `nothing waits to go live right after publishing (${(await waiting()) || 'up to date'})`,
  );
  const dash = `${base}/sites/${siteId}/dashboard`;
  const go = async (path) => {
    await page.goto(`${dash}${path}`);
    await page.locator('[data-page]').waitFor();
  };

  /* ---------- listings ---------- */

  step('Listings');
  const rows = page.locator('[data-row]');
  const settled = () => page.locator('[data-page="properties"]:not([data-loading])').waitFor();
  await page.locator('[data-nav="properties"]').last().click();
  await page.locator('[data-page="properties"]').waitFor();
  check((await rows.count()) === total, 'the table lists every listing');

  const filter = async (key, value) => {
    const field = page.locator(`[data-filter="${key}"]`);
    if ((await field.evaluate((el) => el.tagName)) === 'SELECT') await field.selectOption(value);
    else {
      await field.fill(value);
      await field.press('Enter');
    }
    await page.waitForURL((url) => (url.searchParams.get(key) ?? '') === value);
    await settled();
  };
  const clear = async () => {
    await page.locator('[data-clear-filters]').first().click();
    await page.waitForURL((url) => !url.search);
    await settled();
  };
  await filter('id', '3');
  check((await rows.count()) === 1 && (await rows.first().getAttribute('data-row')) === '3', 'filter: property ID');
  await clear();
  await filter('city', 'Jeddah');
  const jeddah = await rows.allInnerTexts();
  check(jeddah.length > 0 && jeddah.every((t) => t.includes('Jeddah')), `filter: city (${jeddah.length})`);
  await filter('type', 'villa');
  const both = await rows.allInnerTexts();
  check(
    both.length > 0 && both.every((t) => t.includes('Villa') && t.includes('Jeddah')),
    'filters add up: city + type',
  );
  await clear();
  await filter('status', 'reserved');
  check(
    (await rows.count()) > 0 &&
      (await rows.evaluateAll((all) => all.every((r) => r.getAttribute('data-status') === 'reserved'))),
    'filter: status',
  );
  await clear();
  await filter('featured', 'yes');
  const featured = await rows.count();
  check(featured > 0 && featured < total, `filter: featured (${featured})`);
  await clear();
  await filter('from', '2030-01-01');
  check((await rows.count()) === 0, 'filter: date added');
  await clear();
  await filter('q', 'الرياض');
  check((await rows.count()) > 0, 'search finds Arabic words');
  await clear();

  // Two filters chosen one right after the other, before the first is loaded.
  await page.evaluate(() => {
    const choose = (key, value) => {
      const field = document.querySelector(`[data-filter="${key}"]`);
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    };
    choose('featured', 'yes');
    choose('type', 'villa');
  });
  await page.waitForURL((url) => url.searchParams.get('type') === 'villa');
  check(new URL(page.url()).searchParams.get('featured') === 'yes', 'two quick choices both count');
  await settled();
  await clear();

  // One listing: feature and status in the table.
  const row = (id) => page.locator(`[data-row="${id}"]`);
  const was = await row(10).getAttribute('data-featured');
  await row(10).locator('[data-feature-toggle]').click();
  await page.locator(`[data-row="10"][data-featured="${was !== 'true'}"]`).waitFor();
  await row(10).locator('[data-status-toggle]').selectOption('sold');
  await page.locator('[data-row="10"][data-status="rented"]').waitFor();
  await row(2).locator('[data-status-toggle]').selectOption('sold');
  await page.locator('[data-row="2"][data-status="sold"]').waitFor();
  check(true, 'featured and status change from the table; a closed rental is “rented”');

  // Bulk.
  for (const id of [8, 9]) await row(id).locator('input[type="checkbox"]').check();
  await page.locator('[data-bulk-action]').selectOption('status');
  await page.locator('[data-bulk-value]').selectOption('reserved');
  await page.locator('[data-bulk-apply]').click();
  for (const id of [8, 9]) await page.locator(`[data-row="${id}"][data-status="reserved"]`).waitFor();
  check(true, 'two listings change status at once');
  await shot('02-properties');

  // Duplicate, then delete the copy.
  await row(1).locator('[data-row-menu] summary').click();
  await row(1).locator('[data-duplicate]').click();
  check(
    Boolean(await until(async () => page.url().match(/properties\/\d+$/) || (await rows.count()) === total + 1)),
    'a listing is duplicated',
  );
  await go('/properties');
  check((await rows.count()) === total + 1, 'the copy is in the list');
  const copy = await rows.first().getAttribute('data-row');
  await row(copy).locator('[data-row-menu] summary').click();
  await row(copy).locator('[data-delete]').click();
  await row(copy).waitFor({ state: 'detached' });
  check((await rows.count()) === total, 'the copy is deleted');

  step('Types, fields and places');
  await go('/taxonomies');
  const names = async (scope, en, ar) => {
    await scope.locator('input[dir="ltr"]').first().fill(en);
    await scope.locator('input[dir="rtl"]').first().fill(ar);
  };
  await names(page.locator('[data-add-term]'), 'Beach house', 'بيت شاطئي');
  await page.locator('[data-add-term] select').selectOption('villa');
  await page.locator('[data-add-term] button[type="submit"]').click();
  await page.locator('[data-term="beach_house"]').waitFor();
  await page.locator('[data-tab="labels"]').click();
  await names(page.locator('[data-add-term]'), 'Hot offer', 'عرض مميز');
  await page.locator('[data-add-term] button[type="submit"]').click();
  await page.locator('[data-term="hot_offer"]').waitFor();
  await page.locator('[data-tab="fields"]').click();
  await page.locator('[data-add-field]').click();
  await names(page.locator('[data-field-form]'), 'Pool size', 'حجم المسبح');
  await page.locator('[data-field-form] select').selectOption('number');
  await page.locator('[data-field-form] button[type="submit"]').click();
  await page.locator('[data-term="pool_size"]').waitFor();
  check(true, 'a type, a label and a custom field are added');
  await shot('03-fields');

  step('Add a property in two languages');
  await go('/properties');
  await page.locator('[data-add-property]').click();
  await page.locator('[data-property="new"]').waitFor();
  await page.locator('[data-save]').waitFor();
  const title = page.locator('[dir="ltr"]:is(input)').first();
  await title.fill('Palm villa by the sea');
  await page.locator('[dir="rtl"]:is(input)').first().fill('فيلا النخيل على البحر');
  await page.locator('textarea[dir="ltr"]').first().fill('Five rooms and a garden that opens to the beach.');
  await page.locator('textarea[dir="rtl"]').first().fill('خمس غرف وحديقة تفتح على الشاطئ.');
  const field = (label) =>
    page
      .locator('label', { hasText: label })
      .locator('xpath=ancestor-or-self::*[descendant::input or descendant::select][1]')
      .locator('input, select')
      .first();
  await field(/^Price/).fill('3750000');
  await field(/^Built area/).fill('480');
  await field(/^Bedrooms/).fill('5');
  await field(/^Bathrooms/).fill('4');
  await field(/^Type/).selectOption('beach_house');
  await page.locator('[data-place="city"]').selectOption({ index: 1 });
  await page.locator('[data-place="area"]').selectOption({ index: 1 });
  await page.getByText('Hot offer', { exact: true }).click();
  await field(/^Pool size/).fill('32');
  await page.locator('[data-save]').click();
  await page.waitForURL(/dashboard\/properties\/\d+$/);
  const added = page.url().split('/').at(-1);
  await page.locator(`[data-property="${added}"]`).waitFor();
  check(Number(added) > total, `the new listing has its own number (${added})`);
  await shot('04-property');
  await field(/^Price/).fill('3600000');
  await Promise.all([
    page.waitForResponse((r) => r.request().method() !== 'GET' && r.url().includes(`/api/sites/${siteId}/`) && r.ok()),
    page.locator('[data-save]').click(),
  ]);
  await go('/properties?q=palm');
  const listed = await rows.first().innerText();
  check(
    ['Palm villa', '3,600,000', 'Beach house', 'Hot offer'].every((t) => listed.includes(t)),
    `it is in the table with its price, type and label (${listed.replace(/\s+/g, ' ')})`,
  );

  /* ---------- people, reviews, partners ---------- */

  step('People, reviews and partners');
  await go('/agencies');
  await page.locator('[data-add-person]').click();
  const sheet = page.locator('[data-sheet]');
  await names(sheet, 'North Office', 'مكتب الشمال');
  await sheet.locator('[data-save]').click();
  await page.locator('[data-person="north-office"]').waitFor();
  await go('/agents');
  const agents = await page.locator('[data-person]').count();
  await page.locator('[data-person] [data-edit-person]').first().click();
  await sheet.locator('select').last().selectOption('north-office');
  await sheet.locator('[data-save]').click();
  await sheet.waitFor({ state: 'detached' });
  check(
    agents > 1 &&
      Boolean(
        await until(async () => (await page.locator('[data-person]').first().innerText()).includes('North Office')),
      ),
    'an agency is added and an agent joins it',
  );
  await go('/reviews');
  const reviews = await page.locator('[data-showcase]').first().locator('[data-item]').count();
  await page.locator('[data-add-item]').first().click();
  await sheet.locator('textarea[dir="ltr"], input[dir="ltr"]').first().waitFor();
  for (const box of await sheet.locator('textarea[dir="ltr"], input[dir="ltr"]').all())
    if (await box.isVisible()) await box.fill('Huda from QA').catch(() => undefined);
  for (const box of await sheet.locator('textarea[dir="rtl"], input[dir="rtl"]').all())
    await box.fill('هدى من الاختبار').catch(() => undefined);
  await shot('05-review');
  await sheet.locator('[data-save]').click();
  await sheet.waitFor({ state: 'detached' });
  check(
    Boolean(
      await until(
        async () => (await page.locator('[data-showcase]').first().locator('[data-item]').count()) === reviews + 1,
      ),
    ),
    'a review is added',
  );

  /* ---------- settings: currency, addresses, contact ---------- */

  step('Settings');
  await go('/settings?tab=currencies');
  await page.locator('[data-currency-switch]').check();
  for (const code of ['USD', 'AED']) await page.locator(`[data-currency-row="${code}"] input[type="checkbox"]`).check();
  await page.locator('[data-tab="seo"]').click();
  await page.locator('[data-permalink="properties"]').fill('listings');
  await page.locator('[data-save]').click();
  await toast();
  await shot('06-settings');

  /* ---------- builder, preview, live site ---------- */

  step('The same site everywhere');
  await go('');
  check(
    (await page.locator('[data-live-state]').getAttribute('data-live-state')) === 'changed',
    'the dashboard says the live site is behind',
  );
  await page.locator('[data-open-builder]').click();
  await page.waitForURL('**/edit');
  check(await inCanvas({ text: 'Huda from QA' }, 15_000), 'the builder shows the new review');
  await canvas().locator('[data-currency-set="USD"]').first().waitFor({ state: 'attached' });
  check(true, 'the builder shows the currency switcher');

  const [[stored]] = await db.query('SELECT content FROM sites WHERE id = ?', [siteId]);
  const content = typeof stored.content === 'string' ? JSON.parse(stored.content) : stored.content;
  const villa = content.properties.find((p) => String(p.property_id) === added);
  const get = async (url) => {
    const response = await page.request.get(url);
    return { status: response.status(), text: await response.text() };
  };
  const preview = await get(`${base}/preview/${siteId}/en/properties/${villa.slug}/`);
  check(preview.status === 200 && preview.text.includes('Palm villa by the sea'), 'the preview has the new listing');
  // PHP's own server answers an unknown folder with the nearest index.html, so the words are looked at too.
  const early = await get(`${live}/en/listings/${villa.slug}/`);
  check(
    early.status === 404 || !early.text.includes('Palm villa by the sea'),
    'the live site does not, until it is updated',
  );

  await go('');
  await page.locator('[data-update-live]').click();
  check(
    Boolean(await until(async () => (await page.locator('[data-live-state]').count()) === 0, 90_000)),
    '“Update live site” publishes from the dashboard',
  );
  for (const [lang, words] of [
    ['en', ['Palm villa by the sea', '3,600,000', 'Beach house', 'Hot offer', 'Pool size', 'data-currency-set="USD"']],
    ['ar', ['فيلا النخيل على البحر', 'بيت شاطئي', 'عرض مميز', 'حجم المسبح', 'dir="rtl"']],
  ]) {
    const { status, text: html } = await get(`${live}/${lang}/listings/${villa.slug}/`);
    const missing = words.filter((w) => !html.includes(w));
    check(status === 200 && !missing.length, `live, ${lang}: the listing with all its facts ${missing.join(', ')}`);
  }
  const old = await page.request.get(`${live}/en/properties/${villa.slug}/`, { maxRedirects: 0 });
  check(
    old.status() === 301 && old.headers().location?.includes(`/en/listings/${villa.slug}/`),
    `the old address leads to the new one (${old.status()})`,
  );
  check((await get(`${live}/en/`)).text.includes('Huda from QA'), 'live: the new review');

  // An ordinary browser: views by robots and headless browsers are not counted.
  const visitors = await browser.newContext({
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  });
  const visitor = await visitors.newPage();
  watch(visitor);
  await visitor.goto(`${live}/en/listings/${villa.slug}/`);
  const price = visitor.locator('[data-price-sar="3600000"]').first();
  const before = await price.innerText();
  await visitor.locator('[data-currency-set="USD"]').first().click();
  const after = await price.innerText();
  check(before !== after && /\$960,000/.test(after), `a visitor switches to dollars (${before} → ${after})`);
  await shot('07-live-property', visitor);

  /* ---------- enquiries and views ---------- */

  step('Enquiries and views from the live site');
  const form = visitor.locator('form[data-dsb-form]').first();
  await form.waitFor();
  for (const input of await form.locator('input[required], textarea[required], select[required]').all()) {
    const name = await input.getAttribute('name');
    const type = await input.getAttribute('type');
    if ((await input.evaluate((el) => el.tagName)) === 'SELECT') await input.selectOption({ index: 1 });
    else if (type === 'checkbox') await input.check();
    else await input.fill(name === 'phone' ? '+966500000123' : name === 'email' ? 'visitor@example.com' : 'QA Visitor');
  }
  await visitor.waitForTimeout(3500); // The form refuses what is sent faster than a person types.
  await form.locator('button[type="submit"]').click();
  await go('/leads');
  const lead = await until(async () => {
    if (await page.locator('[data-lead]').count()) return true;
    await page.reload();
    return false;
  }, 20_000);
  check(Boolean(lead), 'an enquiry on the live site arrives in the dashboard');
  if (lead) {
    await page.locator('[data-open-lead]').first().click();
    check(
      (await sheet.locator('[data-whatsapp]').getAttribute('href')) === 'https://wa.me/966500000123',
      'with a WhatsApp link',
    );
    check((await sheet.innerText()).includes('Palm villa by the sea'), 'and the listing it is about');
    await sheet.locator('select[name="status"]').selectOption('contacted');
    await sheet.locator('[data-save]').click();
    await page.locator('[data-lead][data-status="contacted"]').waitFor();
  }
  await visitors.close();
  await go('');
  check(
    Boolean(
      await until(async () => {
        await page.reload();
        return (await kpi('views')) > 0 && (await kpi('enquiries')) > 0;
      }),
    ),
    'the overview counts the view and the enquiry',
  );
  await shot('08-overview');

  /* ---------- packages, invoices, files ---------- */

  step('Packages, invoices and files');
  await go('/packages');
  await page.locator('[data-empty] [data-samples]').click();
  await page.locator('[data-record]').first().waitFor();
  await go('/invoices');
  await page.locator('[data-add-record]').click();
  await sheet.locator('[data-save]').click();
  await sheet.locator('[aria-invalid="true"]').first().waitFor();
  check((await sheet.locator('[aria-invalid="true"]').count()) >= 2, 'an empty invoice is refused, field by field');
  await sheet.locator('[name="customer"]').fill('Omar');
  await sheet.locator('[name="amountSar"]').fill('1000');
  await sheet.locator('[name="status"]').selectOption('sent');
  await sheet.locator('[data-save]').click();
  await sheet.waitFor({ state: 'detached' });
  check(
    Boolean(await until(async () => (await page.locator('[data-outstanding]').innerText()).includes('1,150'))),
    'an invoice adds 15% VAT',
  );
  const file = async (what) => {
    const response = await page.request.get(`${base}/api/sites/${siteId}/dashboard/export?what=${what}`);
    return { ok: response.ok(), body: await response.body() };
  };
  const csv = String((await file('properties')).body);
  check(
    csv.includes('Palm villa by the sea') && csv.includes('فيلا النخيل'),
    'listings export as CSV in both languages',
  );
  for (const what of ['leads', 'packages', 'invoices', 'backup', 'wordpress'])
    check((await file(what)).ok, `export: ${what}`);
  await go('/transfer');
  await page.locator('[data-import="csv"]').click();
  await page.locator('[data-import-input]').setInputFiles({
    name: 'listings.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv.replace('Palm villa by the sea', 'Palm villa imported')),
  });
  await toast();
  await go('/properties?q=imported');
  check(
    (await rows.count()) === 1 && (await row(added).count()) === 1,
    'a CSV comes back and updates the same listing',
  );
  const elementor = readFileSync(
    resolve(
      import.meta.dirname,
      '../wordpress/dealstate-theme/dist/designs/agent-houzez-crm-blue/elementor/about.json',
    ),
  );
  const imported = await page.request.post(`${base}/api/sites/${siteId}/dashboard/import?format=elementor&page=about`, {
    data: elementor,
    headers: { Origin: base, 'Content-Type': 'application/octet-stream' },
  });
  check(imported.ok(), `the theme's Elementor template comes in as a page (${imported.status()})`);

  /* ---------- access ---------- */

  step('Access');
  const stranger = await browser.newContext();
  check(
    (await stranger.request.get(`${base}/api/sites/${siteId}/dashboard/export?what=leads`)).status() === 401,
    'exports need the owner',
  );
  const pageAnswer = await stranger.request.get(dash, { maxRedirects: 0 });
  check(pageAnswer.status() >= 300 && pageAnswer.status() < 500, 'so does the dashboard');
  check(
    (await stranger.request.post(`${base}/api/public/leads`, { data: { leads: [] } })).status() === 401,
    'unsigned enquiries are refused',
  );
  await stranger.close();
  const forged = await page.request.post(`${base}/api/sites/${siteId}/dashboard/properties`, {
    data: { ids: [1], action: 'delete' },
    headers: { Origin: 'https://evil.example' },
  });
  check(forged.status() === 403, 'changes from another origin are refused');

  /* ---------- every screen: Arabic, phone ---------- */

  step('Arabic, right to left, and phone width');
  const screens = [
    '',
    '/properties',
    `/properties/${added}`,
    '/taxonomies',
    '/agents',
    '/agencies',
    '/partners',
    '/reviews',
    '/leads',
    '/packages',
    '/invoices',
    '/settings',
    '/settings?tab=currencies',
    '/settings?tab=seo',
    '/settings?tab=integrations',
    '/transfer',
  ];
  await context.addCookies([{ name: 'dsb_lang', value: 'ar', url: base }]);
  for (const [device, size] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 390, height: 844 }],
  ]) {
    await page.setViewportSize(size);
    const bad = [];
    for (const path of screens) {
      await go(path);
      const state = await page.evaluate(() => {
        const nav = document.querySelector('[data-dash-nav]').getBoundingClientRect();
        const main = document.querySelector('[data-page]').getBoundingClientRect();
        return {
          rtl: document.documentElement.dir === 'rtl' && getComputedStyle(document.body).direction === 'rtl',
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          side: innerWidth < 1024 || nav.left >= main.right - 1,
          heading: document.querySelector('[data-page] h1')?.textContent ?? '',
        };
      });
      if (!state.rtl) bad.push(`${path} is not rtl`);
      if (state.overflow > 1) bad.push(`${path} scrolls sideways by ${state.overflow}px`);
      if (!state.side) bad.push(`${path} has its menu on the wrong side`);
      if (!/[\u0600-\u06FF]/.test(state.heading)) bad.push(`${path} has an untranslated heading “${state.heading}”`);
      await shot(`ar-${device}-${(path || 'overview').replace(/\W+/g, '-')}`);
    }
    check(!bad.length, `Arabic, ${device}: ${screens.length} screens ${bad.join('; ')}`);
  }
} catch (error) {
  fail(`stopped: ${error instanceof Error ? error.message : String(error)}`);
  await shot('error').catch(() => undefined);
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
console.log('\nDashboard QA passed');
process.exit(0);
