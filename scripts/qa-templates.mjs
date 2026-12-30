// The platform's public pages and the template → builder handoff, in Chromium:
// / → /products (filters, product pages) → /templates (all 18, filters) → live preview (EN/AR, phone) →
// "Use this template" → sign-up → wizard at the brand step with that design → builder → publish page.
// Fails on console errors, failed requests and sideways scrolling on a phone.
//   node scripts/qa-templates.mjs [--url http://localhost:3000] [--shots qa-shots/templates]
// Needs DATABASE_URL (to lift the sign-up rate limit, as qa-publish does).
import { mkdirSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', 'http://localhost:3000');
const shots = arg('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

const problems = [];
const fail = (message) => {
  problems.push(message);
  console.error(`✗ ${message}`);
};
const check = (ok, message) => (ok ? console.log(`✓ ${message}`) : fail(message));

const db = await mysql.createConnection(process.env.DATABASE_URL);
await db.query("DELETE FROM rate_limits WHERE k LIKE 'signup:%'");
await db.end();

const browser = await chromium.launch();
const watch = (page) => {
  page.on('console', (m) => m.type() === 'error' && fail(`console error on ${page.url()}: ${m.text()}`));
  page.on('pageerror', (e) => fail(`page error on ${page.url()}: ${e.message}`));
  page.on(
    'requestfailed',
    (r) =>
      r.failure()?.errorText !== 'net::ERR_ABORTED' && fail(`request failed: ${r.url()} ${r.failure()?.errorText}`),
  );
  page.on(
    'response',
    (r) => r.status() >= 400 && !r.url().includes('/_next/') && fail(`HTTP ${r.status()} ${r.url()}`),
  );
};
const shot = async (page, name) => shots && (await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }));

const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
await context.addCookies([{ name: 'dsb_lang', value: 'en', url: base }]);
const page = await context.newPage();
watch(page);

// Home → Products
await page.goto(`${base}/`);
await page.getByRole('heading', { level: 1, name: 'The operating system for modern real estate' }).waitFor();
const banner = page.getByRole('banner');
for (const name of ['Products', 'Templates', 'ERP', 'Pricing', 'Sign in', 'Get started'])
  check(await banner.getByRole('link', { name, exact: true }).first().isVisible(), `the header links to ${name}`);
await shot(page, '01-home');
await page.getByRole('link', { name: 'Explore products' }).click();
await page.waitForURL('**/products');
check((await page.locator('main article').count()) === 4, 'the products page lists the 4 products');
await page.getByRole('link', { name: /^ERP & CRM/ }).click();
await page.waitForURL('**/products?filter=erp');
check(
  (await page.locator('main article h2').allTextContents()).join() === 'DealState ERP',
  'the ERP & CRM filter shows the ERP only',
);
await page.getByRole('link', { name: 'DealState ERP' }).click();
await page.waitForURL('**/products/erp');
const erpHref = await page.getByRole('link', { name: 'Open the ERP' }).getAttribute('href');
check(
  erpHref === (process.env.DSB_ERP_URL ?? '/sign-up').replace(/\/+$/, '') || erpHref === '/sign-up',
  `the ERP page opens the ERP (${erpHref})`,
);
await page.goto(`${base}/products/themes`);
check((await page.locator('[data-theme-pack]').count()) === 18, 'the themes page shows a theme pack per design');
await page.goto(`${base}/products/templates`);
check(page.url().endsWith('/templates'), 'the templates product leads to the gallery');

// Gallery
const cards = page.locator('[data-template-id]');
check((await cards.count()) === 18, `the gallery shows all 18 templates (${await cards.count()})`);
const broken = await page.evaluate(async () => {
  const imgs = [...document.querySelectorAll('main img')];
  for (const img of imgs) img.loading = 'eager';
  await Promise.all(
    imgs.map((img) =>
      img.complete ? null : new Promise((r) => img.addEventListener('load', r) || img.addEventListener('error', r)),
    ),
  );
  return imgs.filter((img) => !img.naturalWidth).map((img) => img.src);
});
check(broken.length === 0, `every template card has its picture ${broken.join(' ')}`);
await shot(page, '02-templates');
for (const [filter, expected] of [
  ['Developer', 7],
  ['Broker / Agent', 11],
  ['Bilingual EN/AR', 18],
  ['Luxury', 10],
]) {
  await page
    .getByRole('navigation', { name: 'Filter templates' })
    .getByRole('link', { name: new RegExp(`^${filter.replace('/', '\\/')}`) })
    .click();
  await page.waitForURL(/filter=/);
  await page
    .waitForFunction((n) => document.querySelectorAll('[data-template-id]').length === n, expected)
    .catch(() => {});
  check(
    (await cards.count()) === expected,
    `the ${filter} filter shows ${expected} templates (${await cards.count()})`,
  );
}

// Live preview
await page.goto(`${base}/templates`);
await page.getByRole('link', { name: 'Live preview: Oasis' }).click();
await page.waitForURL('**/templates/dev-oasis');
const frame = page.frameLocator('iframe[title="Preview of the Oasis design"]');
await frame.locator('h1').first().waitFor();
check((await frame.locator('html').getAttribute('lang')) === 'en', 'the live preview shows the English demo');
await page.getByRole('button', { name: 'العربية' }).last().click();
await frame.locator('html[dir="rtl"]').waitFor();
check(true, 'the live preview switches to the Arabic demo, right to left');
await page.getByRole('button', { name: 'Phone' }).click();
// The frame's width animates: wait for it to settle.
await page
  .waitForFunction(() => document.querySelector('iframe').getBoundingClientRect().width <= 390, null, { timeout: 3000 })
  .catch(() => {});
const width = await page.locator('iframe').evaluate((el) => el.getBoundingClientRect().width);
check(width <= 390, `the phone view narrows the preview (${width}px)`);
await shot(page, '03-preview');

// Use this template → sign-up → wizard (brand step, design kept) → builder
await page.getByRole('link', { name: 'Use this template' }).click();
await page.waitForURL('**/sign-up?template=dev-oasis');
check(
  (await page.getByRole('link', { name: 'Already have an account? Sign in' }).getAttribute('href')) ===
    '/sign-in?template=dev-oasis',
  'sign-in from there keeps the chosen design',
);
await page.getByLabel('Your name').fill('Layla Al-Qahtani');
await page.getByLabel('Email').fill(`qa-tpl-${Date.now()}@example.com`);
await page.getByLabel('Password').fill('correct horse battery');
await page.getByRole('button', { name: 'Create account' }).click();
await page.waitForURL('**/onboarding?template=dev-oasis');
await page.getByText('Design: Oasis').waitFor();
check(await page.getByLabel('Name in English').isVisible(), 'the wizard opens at the brand step with Oasis chosen');
await shot(page, '04-wizard');
await page.getByLabel('Name in English').fill('Layla Estates');
await page.getByLabel('Name in Arabic').fill('ليلى العقارية');
await page.getByRole('button', { name: 'Next' }).click();
await page.getByLabel('Mobile number').fill('0551234567');
await page.getByRole('button', { name: 'Create my website' }).click();
await page.waitForURL('**/sites/*/edit');
const siteId = page.url().split('/sites/')[1].split('/')[0];
const preview = page.frameLocator('iframe').first();
await preview.locator('h1').first().waitFor();
check(true, 'creating the site opens the builder with it');
await shot(page, '05-builder');
const dashboard = await (await page.request.get(`${base}/dashboard`)).text();
check(dashboard.includes(siteId), 'the new site is on the dashboard');
await page.goto(`${base}/sites/${siteId}/publish`);
check(
  (await page.locator('h1').count()) > 0 && page.url().endsWith('/publish'),
  'the publish page opens for the new site',
);

// Signed in, "Use this template" goes straight to the wizard.
await page.goto(`${base}/templates`);
check(
  (await page.getByRole('link', { name: 'Use this template: Skyline' }).getAttribute('href')) ===
    '/onboarding?template=dev-skyline',
  'signed in, "Use this template" opens the wizard directly',
);
await page.goto(`${base}/onboarding?template=../../etc`);
check(
  await page.getByText('Real estate developer').isVisible(),
  'an unknown ?template= starts the wizard from the beginning',
);

// Phone, both languages: no sideways scrolling, menu works.
for (const lang of ['en', 'ar']) {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await phone.addCookies([{ name: 'dsb_lang', value: lang, url: base }]);
  const p = await phone.newPage();
  watch(p);
  for (const path of [
    '/',
    '/products',
    '/products/erp',
    '/products/themes',
    '/templates',
    '/templates/agent-noir',
    '/pricing',
  ]) {
    await p.goto(base + path);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(wide <= 0, `${lang} ${path} fits a 390 px phone${wide > 0 ? ` (+${wide}px)` : ''}`);
  }
  await p.goto(`${base}/`);
  await p.locator('header summary').click();
  await p
    .getByRole('banner')
    .getByRole('link', { name: lang === 'en' ? 'Templates' : 'القوالب' })
    .click();
  await p.waitForURL('**/templates');
  check(true, `${lang}: the phone menu opens and links to the gallery`);
  if (lang === 'ar') {
    check((await p.locator('html').getAttribute('dir')) === 'rtl', 'the Arabic pages are right to left');
    await shot(p, '06-ar-phone-templates');
  }
  await phone.close();
}

await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('\nPublic pages and the template handoff work.');
