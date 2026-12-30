/**
 * Browser checks of the interactive widgets on a rendered agent site (any agent design's demo):
 *   node scripts/qa-agent-interactions.mjs [baseUrl]
 * Listing filters and their URL, home search → listings, mortgage calculator, click-to-load map
 * and the viewing request, which must carry the property it was sent from.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
const leads = [];
await page.route('**/erp-bridge/index.php?route=lead', async (route) => {
  leads.push(JSON.parse(route.request().postData() ?? '{}'));
  await route.fulfill({ contentType: 'application/json', body: '{"success":true}' });
});
// The map is a third-party embed: answer it locally so the check needs no network.
await page.route('https://www.openstreetmap.org/**', (route) =>
  route.fulfill({ contentType: 'text/html', body: '<p>map</p>' }),
);

const step = async (name, fn) => {
  await fn();
  console.log(`✓ ${name}`);
};
const visible = () => page.locator('[data-listings] [data-item]:visible').count();

await step('home search sends its filters to the listings page', async () => {
  await page.goto(`${base}/en/`, { waitUntil: 'networkidle' });
  // A design's home search may offer Buy/Rent as a list (purpose) or start at the property type.
  const core = page.locator('form.c-search');
  const search = (await core.count()) ? core.first() : page.locator('main form[role="search"]').first();
  const [key, value] = (await search.locator('select[name="purpose"]').count())
    ? ['purpose', 'rent']
    : ['type', 'villa'];
  await search.locator(`[name="${key}"]`).selectOption(value);
  await search.locator('button[type="submit"]').click();
  await page.waitForURL(new RegExp(`/en/properties/\\?.*${key}=${value}`));
  await page.locator('[data-listings]').waitFor();
  const found = await page
    .locator('[data-listings] [data-item]:visible')
    .evaluateAll((els, k) => els.map((el) => el.dataset[k]), key);
  assert.ok(found.length > 0, `some homes match ${key}=${value}`);
  assert.ok(
    found.every((v) => v === value),
    `only ${key}=${value} is shown, got ${found}`,
  );
});

await step('listing filters narrow the results, update the count and the URL', async () => {
  await page.goto(`${base}/en/properties/`, { waitUntil: 'networkidle' });
  const all = await visible();
  assert.ok(all >= 6, `the demo lists at least six homes, got ${all}`);
  const filters = page.locator('form[data-filters]');
  await filters.locator('[name="type"]').selectOption('villa');
  await page.waitForTimeout(200);
  const villas = await visible();
  assert.ok(villas > 0 && villas < all, `villas are a subset (${villas} of ${all})`);
  assert.match(page.url(), /type=villa/);
  assert.match((await page.locator('[data-results-count]').textContent()) ?? '', new RegExp(String(villas)));
  await filters.locator('[name="sort"]').selectOption('price_asc');
  await page.waitForTimeout(200);
  const prices = await page
    .locator('[data-listings] [data-item]:visible')
    .evaluateAll((els) => els.map((el) => Number(el.dataset.price)));
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => a - b),
    'sorted by price, low to high',
  );
  await filters.locator('[name="q"]').fill('no such home anywhere');
  await page.waitForTimeout(300);
  assert.equal(await visible(), 0);
  assert.equal(await page.locator('[data-empty]').isVisible(), true, 'the empty message shows');
});

const property = await page.locator('[data-listings] a[href*="/en/properties/"]').first().getAttribute('href');

await step('mortgage calculator recomputes when the inputs change', async () => {
  // On the listings page, or on each property's own.
  if (!(await page.locator('[data-mortgage]').count())) await page.goto(base + property, { waitUntil: 'networkidle' });
  const calc = page.locator('[data-mortgage]').first();
  await calc.scrollIntoViewIfNeeded();
  const monthly = calc.locator('[data-out="monthly"]');
  const before = await monthly.textContent();
  assert.notEqual(before?.trim(), '—', 'a first result is shown');
  await calc.locator('[name="years"]').fill('10');
  await calc.locator('[name="years"]').dispatchEvent('input');
  await page.waitForTimeout(100);
  const after = await monthly.textContent();
  assert.notEqual(after, before, 'a shorter term changes the monthly payment');
});

await step('property page: the map loads only on request', async () => {
  await page.goto(base + property, { waitUntil: 'networkidle' });
  const map = page.locator('[data-map]').first();
  assert.equal(await map.locator('iframe').count(), 0, 'no third-party frame before the click');
  await map.locator('[data-map-load]').click();
  await map.locator('iframe').waitFor();
});

await step('viewing request is sent with the property it came from', async () => {
  const form = page.locator('#viewing form, #viewing [data-dsb-form]').first();
  await form.locator('[name="name"]').fill('QA Tester');
  await form.locator('[name="phone"]').fill('+966500000001');
  const consent = form.locator('input[type="checkbox"]');
  if (await consent.count()) await consent.first().check();
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(800);
  assert.equal(leads.length, 1, 'one lead was sent');
  const slug = new URL(page.url()).pathname.split('/').filter(Boolean).pop();
  assert.equal(JSON.stringify(leads[0]).includes(slug), true, `the lead names the property ${slug}`);
});

assert.deepEqual(errors, [], 'no page errors');
await browser.close();
console.log('\nAll agent interaction checks passed.');
