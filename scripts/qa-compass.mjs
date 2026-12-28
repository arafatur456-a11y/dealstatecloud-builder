/**
 * End-to-end checks of the agent-compass-door design in a real browser (run against
 * `npm run preview -- agent-compass-door`):
 *   node scripts/qa-compass.mjs [baseUrl]
 * Arabic first; the flag menu switches language and the choice is remembered; the currency switch converts every
 * price and is remembered; the services mega-menu opens with eight services; the hero search (with the waterfront
 * toggle) filters the listings page; map pins switch the country spotlight and draw routes; the services board
 * opens a card; favourites save from a card and show on My account; the door opens as the page scrolls (mirrored
 * in Arabic) and is open at once with reduced motion; a country page lists its homes; the callback form sends a
 * lead; no sideways scrolling at 375, 768 and 1440 px in both languages and the WhatsApp button never covers a
 * form's button on a phone.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
const leads = [];
await context.route('**/erp-bridge/index.php?route=lead', async (route) => {
  leads.push(JSON.parse(route.request().postData() ?? '{}'));
  await route.fulfill({ contentType: 'application/json', body: '{"success":true}' });
});
await context.route('https://www.openstreetmap.org/**', (route) =>
  route.fulfill({ contentType: 'text/html', body: '' }),
);

const step = async (name, fn) => {
  await fn();
  console.log(`✓ ${name}`);
};
const visible = () =>
  page
    .locator('[data-listings] [data-item]:visible')
    .evaluateAll((els) => els.map((el) => ({ type: el.dataset.type, features: el.dataset.features })));

await step('the site opens in Arabic, right to left, with the Saudi flag', async () => {
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/ar\/$/);
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
  assert.equal(await page.getAttribute('html', 'lang'), 'ar');
  const flag = page.locator('.cd-lang [data-menu-trigger] .cd-flag:visible');
  assert.equal(await flag.count(), 1);
  assert.equal(await flag.getAttribute('data-flag'), 'ar');
});

await step('the US flag opens the English page and the choice is remembered', async () => {
  await page.locator('.cd-lang [data-menu-trigger]').click();
  assert.equal(await page.locator('#cd-lang-list').isVisible(), true);
  await page.locator('#cd-lang-list a[hreflang="en"]').click();
  await page.waitForURL(/\/en\/$/);
  assert.equal(await page.getAttribute('html', 'dir'), 'ltr');
  assert.equal(await page.evaluate(() => localStorage.getItem('dsb:lang')), 'en');
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/en\/$/, 'the root follows the saved language');
});

await step('the currency switch converts prices, is remembered and switches back to riyals', async () => {
  const price = page.locator('#featured .cd-prop__price [data-price-sar]').first();
  const sar = (await price.textContent()).trim();
  assert.match(sar, /SAR/);
  await page.locator('[data-currency-set="USD"]').click();
  assert.equal(await page.getAttribute('[data-currency-set="USD"]', 'aria-pressed'), 'true');
  assert.match((await price.textContent()).trim(), /^≈ ?\$[\d,]+$/, 'shown in dollars');
  await page.reload({ waitUntil: 'networkidle' });
  assert.match((await price.textContent()).trim(), /\$/, 'remembered after a reload');
  await page.locator('[data-currency-set="EUR"]').click();
  assert.match((await price.textContent()).trim(), /€/);
  await page.locator('[data-currency-set="SAR"]').click();
  assert.equal((await price.textContent()).trim(), sar, 'back to the original riyal text');
});

await step('Services opens a two-column mega-menu with eight services and All services', async () => {
  const trigger = page.locator('.cd-mega [data-menu-trigger]');
  await trigger.click();
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  const panel = page.locator('#cd-mega-services');
  assert.equal(await panel.isVisible(), true);
  assert.equal(await panel.locator('.cd-mega__grid a').count(), 8);
  const cols = await panel
    .locator('.cd-mega__grid')
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  assert.equal(cols, 2);
  assert.match(await panel.locator('.cd-mega__all').getAttribute('href'), /\/en\/services\/$/);
  await page.keyboard.press('Escape');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
});

await step('the hero search with the waterfront toggle filters the listings page', async () => {
  const form = page.locator('form.cd-search');
  await form.locator('[name="type"]').selectOption('villa');
  await form.locator('.cd-switch').click();
  await form.locator('button[type="submit"]').click();
  await page.waitForURL(/\/en\/properties\/\?.*type=villa.*feature=sea_view/);
  const items = await visible();
  assert.ok(items.length > 0, 'some results');
  assert.ok(
    items.every((i) => i.type === 'villa' && i.features.split(' ').includes('sea_view')),
    JSON.stringify(items),
  );
  assert.equal(await page.locator('#results [name="feature"]').inputValue(), 'sea_view', 'the filter keeps it');
});

await step('the floor-area filter on the listings page narrows the results', async () => {
  await page.goto(`${base}/en/properties/?area=500`, { waitUntil: 'networkidle' });
  const areas = await page
    .locator('[data-listings] [data-item]:visible')
    .evaluateAll((els) => els.map((el) => Number(el.dataset.area)));
  assert.ok(areas.length > 0 && areas.every((a) => a >= 500), `areas ${areas}`);
});

await step('map pins switch the country spotlight and routes are drawn', async () => {
  await page.goto(`${base}/en/`, { waitUntil: 'networkidle' });
  const markets = page.locator('#countries');
  await markets.scrollIntoViewIfNeeded();
  assert.equal(await markets.locator('.cd-pin').count(), 6);
  assert.equal(await markets.locator('[data-routes] path').count(), 5, 'a route from the first market to each other');
  await markets.locator('.cd-pin button[data-toggle="spain"]').click();
  assert.equal(await markets.locator('[data-toggle-panel="spain"]').isVisible(), true);
  assert.equal(await markets.locator('[data-toggle-panel="saudi-arabia"]').isVisible(), false);
  assert.equal(await markets.locator('button[data-toggle="spain"]').getAttribute('aria-pressed'), 'true');
});

await step('a service on the board opens its card with Ask about this', async () => {
  const board = page.locator('#services');
  await board.scrollIntoViewIfNeeded();
  const trigger = board.locator('.cd-board__trigger').nth(3);
  await trigger.click();
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  const card = board.locator('.cd-board__card:visible');
  assert.equal(await card.count(), 1);
  assert.match(await card.locator('a').textContent(), /Ask about this/);
  await page.keyboard.press('Escape');
});

await step('the heart saves a home and My account lists it', async () => {
  const heart = page.locator('#featured [data-fav]').first();
  await heart.scrollIntoViewIfNeeded();
  await heart.click();
  assert.equal(await heart.getAttribute('aria-pressed'), 'true');
  assert.equal((await page.locator('[data-fav-count]').first().textContent()).trim(), '1');
  await page.goto(`${base}/en/account/`, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('[data-fav-list] [data-fav-item]:visible').count(), 1);
  assert.equal(await page.locator('[data-fav-empty]').isVisible(), false);
  await page.locator('[data-fav-list] [data-fav-item]:visible [data-fav]').click();
  assert.equal(await page.locator('[data-fav-list] [data-fav-item]:visible').count(), 0);
  assert.equal(await page.locator('[data-fav-empty]').isVisible(), true);
});

const doorAt = async (fraction) => {
  const door = page.locator('[data-door]').first();
  const { top, height } = await door.evaluate((el) => ({
    top: el.getBoundingClientRect().top + scrollY,
    height: el.offsetHeight,
  }));
  await page.evaluate((y) => scrollTo(0, y), top + (height - innerHeightOf()) * fraction);
  await page.waitForTimeout(250);
  return door;
};
const innerHeightOf = () => 900;

for (const lang of ['en', 'ar']) {
  await step(`the door opens as the page scrolls (${lang}), panels moving outward, words at the end`, async () => {
    await page.goto(`${base}/${lang}/`, { waitUntil: 'networkidle' });
    let door = await doorAt(0.05);
    assert.equal(await door.evaluate((el) => el.classList.contains('is-open')), false);
    door = await doorAt(0.5);
    const start = await door.locator('.cd-door__panel--start').boundingBox();
    const end = await door.locator('.cd-door__panel--end').boundingBox();
    // The start panel moves toward the reading start: left in English, right in Arabic.
    if (lang === 'en') assert.ok(start.x < 0 && end.x > 720, `en: ${start.x}, ${end.x}`);
    else assert.ok(start.x > 720 && end.x < 0, `ar: ${start.x}, ${end.x}`);
    door = await doorAt(0.95);
    assert.equal(await door.evaluate((el) => el.classList.contains('is-open')), true);
    const opacity = Number(await door.locator('.cd-door__copy').evaluate((el) => getComputedStyle(el).opacity));
    assert.ok(opacity > 0.95, `copy shown (${opacity})`);
    assert.match(await door.locator('h2').textContent(), lang === 'en' ? /Our door is open\./ : /بابنا مفتوح\./);
  });
}

await step('with reduced motion the door is open at once and the section is not tall', async () => {
  const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const p = await reduced.newPage();
  await p.goto(`${base}/en/`, { waitUntil: 'networkidle' });
  const door = p.locator('[data-door]').first();
  assert.equal(await door.evaluate((el) => el.classList.contains('is-open')), true);
  assert.ok((await door.evaluate((el) => el.offsetHeight)) <= 900, 'no tall scroll');
  await reduced.close();
});

await step('a country page lists the homes in its cities', async () => {
  await page.goto(`${base}/ar/countries/spain/`, { waitUntil: 'networkidle' });
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
  assert.match(await page.locator('h1').textContent(), /إسبانيا/);
  assert.equal(await page.locator('.cd-country [data-item]').count(), 2);
});

await step('the callback form sends a lead to the ERP bridge', async () => {
  leads.length = 0;
  await page.goto(`${base}/en/off-market/#callback`, { waitUntil: 'networkidle' });
  const form = page.locator('#callback form');
  await form.locator('[name="name"]').fill('Callback QA');
  await form.locator('[name="phone"]').fill('+966500000003');
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(800);
  assert.equal(leads.length, 1);
  assert.equal(leads[0].form, 'callback');
  assert.equal(leads[0].fields.phone, '+966500000003');
});

await step('no sideways scrolling at phone, tablet and desktop widths in both languages', async () => {
  const pages = ['', 'properties/', 'off-market/', 'services/', 'countries/italy/', 'account/'];
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    for (const lang of ['en', 'ar'])
      for (const path of pages) {
        await page.goto(`${base}/${lang}/${path}`, { waitUntil: 'networkidle' });
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 0, `${width}px /${lang}/${path} scrolls sideways by ${over}px`);
      }
  }
});

await step('the WhatsApp button does not cover the callback button on a phone', async () => {
  await page.setViewportSize({ width: 375, height: 760 });
  for (const lang of ['en', 'ar']) {
    await page.goto(`${base}/${lang}/contact/#callback`, { waitUntil: 'networkidle' });
    const button = page.locator('#callback button[type="submit"]');
    await button.scrollIntoViewIfNeeded();
    for (const offset of [0, 120, 240, 360]) {
      await page.evaluate((o) => scrollBy(0, o), offset ? 120 : 0);
      const [fab, btn] = await Promise.all([page.locator('.fab-whatsapp').boundingBox(), button.boundingBox()]);
      if (!fab || !btn) continue;
      const overlap = !(
        fab.x + fab.width <= btn.x ||
        btn.x + btn.width <= fab.x ||
        fab.y + fab.height <= btn.y ||
        btn.y + btn.height <= fab.y
      );
      assert.equal(overlap, false, `${lang}: the WhatsApp button covers the submit button`);
    }
  }
});

assert.deepEqual(errors, [], 'no script errors');
await browser.close();
console.log('compass-door QA passed');
