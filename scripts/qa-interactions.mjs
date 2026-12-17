/**
 * Browser checks of the interactive widgets on a rendered developer site (dev-skyline demo):
 *   node scripts/qa-interactions.mjs [baseUrl]
 * Language switch, masterplan → lead form, payment plan, lead submit and gated brochure download.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const project = '/en/projects/noor-heights/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
const leads = [];
await page.route('**/erp-bridge/index.php?route=lead', async (route) => {
  leads.push(JSON.parse(route.request().postData() ?? '{}'));
  await route.fulfill({ contentType: 'application/json', body: '{"success":true}' });
});

const step = async (name, fn) => {
  await fn();
  console.log(`✓ ${name}`);
};

await page.goto(base + project, { waitUntil: 'networkidle' });

await step('masterplan: selecting an available plot fills the register form', async () => {
  const plot = page.locator('polygon[data-unit="T-01"]');
  await plot.scrollIntoViewIfNeeded();
  await plot.focus();
  await page.keyboard.press('Enter');
  await assert.doesNotReject(page.locator('[data-mp-panel] [data-mp-label]').filter({ hasText: 'T-01' }).waitFor());
  await page.locator('[data-mp-action]').click();
  await page.waitForTimeout(400);
  const unit = await page.locator('#register-form [name="unit"]').inputValue();
  assert.equal(unit, 'T-01');
});

await step('masterplan: the legend filter dims other plots', async () => {
  await page.locator('[data-mp-filter="sold"]').click();
  assert.equal((await page.locator('polygon.is-dimmed[data-status="available"]').count()) > 0, true);
  assert.equal(await page.locator('polygon.is-dimmed[data-status="sold"]').count(), 0);
});

await step('payment plan: amounts follow the selected residence and plan', async () => {
  const total = page.locator('[data-out="total"]');
  const before = await total.textContent();
  await page.selectOption('#payment-price', { index: 4 });
  await page.waitForTimeout(100);
  const after = await total.textContent();
  assert.notEqual(after, before);
  const firstRow = await page.locator('[data-out="rows"] tr').first().textContent();
  assert.match(firstRow ?? '', /SAR/);
});

await step('brochure form: submit sends the lead and unlocks the download', async () => {
  await page.locator('a[data-prefill*="_download"]').first().click();
  const form = page.locator('#brochure-form');
  await form.locator('[name="name"]').fill('QA Tester');
  await form.locator('[name="phone"]').fill('+966500000001');
  await form.locator('button[type="submit"]').click();
  const link = form.locator('a[data-form-download-link]');
  await link.waitFor();
  assert.equal(await link.getAttribute('href'), '/media/noor-heights/brochure-en.pdf');
  const lead = leads.at(-1);
  assert.equal(lead.form, 'brochure');
  assert.equal(lead.lang, 'en');
  assert.equal(lead.fields.name, 'QA Tester');
  assert.equal(lead.hp, '');
});

await step('invalid input is reported without sending', async () => {
  const count = leads.length;
  const form = page.locator('#register-form');
  await form.locator('[name="name"]').fill('');
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(200);
  assert.equal(leads.length, count);
  assert.notEqual((await form.locator('[data-error-for="name"]').textContent())?.trim(), '');
});

await step('language switch: same page in Arabic, choice remembered', async () => {
  await page.locator('[data-lang-switch]').click();
  await page.waitForURL('**/ar/projects/noor-heights/');
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
  assert.equal(await page.evaluate(() => localStorage.getItem('dsb:lang')), 'ar');
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/ar\/$/);
});

await step('lightbox: gallery opens and closes with the keyboard', async () => {
  await page.goto(base + project, { waitUntil: 'networkidle' });
  const item = page.locator('.sk-gallery__item').first();
  await item.scrollIntoViewIfNeeded();
  await item.click();
  await page.locator('dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('dialog[open]').count(), 0);
});

await browser.close();
assert.deepEqual(errors, [], `page errors: ${errors.join('; ')}`);
console.log('\nAll interaction checks passed.');
