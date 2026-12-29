/**
 * End-to-end checks of the dev-heritage-estates design in a real browser (run against
 * `npm run preview -- dev-heritage-estates`):
 *   node scripts/qa-heritage.mjs [baseUrl]
 * The hero slider moves by arrows, marks and keyboard, mirrors in Arabic, plays on its own, waits under the
 * pointer, stops with the pause button and never plays with reduced motion; the search bar filters the ten
 * listings; the flags lead to the same page in the other language and the currency switch converts prices; the
 * services open; the unit buttons fill the register form; forms check their fields in the page's language and
 * send a lead; no page, link or sitemap entry is called resources; and the WhatsApp button never covers a form,
 * at any scroll position, on a phone or a desktop.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const browser = await chromium.launch();
const errors = [];
const leads = [];

async function open(path, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  await context.route('**/erp-bridge/index.php?route=lead', async (route) => {
    leads.push(JSON.parse(route.request().postData() ?? '{}'));
    await route.fulfill({ contentType: 'application/json', body: '{"success":true}' });
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(`${path}: ${err.message}`));
  await page.goto(base + path, { waitUntil: 'networkidle' });
  return page;
}

async function step(name, fn) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}\n  ${err.message}`);
    process.exitCode = 1;
  }
}

/** The slide in the middle of the hero. */
const slide = (page) =>
  page.evaluate(() => {
    const track = document.querySelector('.he-hero [data-carousel-track]').getBoundingClientRect();
    const middle = track.left + track.width / 2;
    return [...document.querySelectorAll('.he-hero [data-slide]')].findIndex((el) => {
      const r = el.getBoundingClientRect();
      return r.left <= middle && r.right > middle;
    });
  });
const reaches = (page, index) =>
  page.waitForFunction(
    (want) => {
      const track = document.querySelector('.he-hero [data-carousel-track]').getBoundingClientRect();
      const r = document.querySelectorAll('.he-hero [data-slide]')[want].getBoundingClientRect();
      return Math.abs(r.left - track.left) < 2;
    },
    index,
    { timeout: 4000 },
  );

for (const lang of ['en', 'ar']) {
  await step(`hero slider (${lang}): arrows, marks and keyboard`, async () => {
    const page = await open(`/${lang}/`);
    const hero = page.locator('.he-hero');
    assert.equal(await page.locator('html').getAttribute('dir'), lang === 'ar' ? 'rtl' : 'ltr');
    assert.ok((await hero.locator('[data-slide]').count()) >= 3);
    await hero.hover();
    assert.equal(await slide(page), 0);
    await hero.locator('[data-carousel-next]').click();
    await reaches(page, 1);
    await hero.locator('[data-carousel-prev]').click();
    await reaches(page, 0);
    await hero.locator('[data-carousel-dots] button').nth(2).click();
    await reaches(page, 2);
    await hero.locator('[data-carousel-dots] button').first().click();
    await reaches(page, 0);
    await hero.locator('[data-carousel-track]').focus();
    await page.keyboard.press(lang === 'ar' ? 'ArrowLeft' : 'ArrowRight');
    await reaches(page, 1);
    // The next arrow points the way the slides go.
    const x = (sel) => hero.locator(sel).evaluate((el) => el.getBoundingClientRect().x);
    const forward = (await x('[data-carousel-next]')) > (await x('[data-carousel-prev]'));
    assert.equal(forward, lang === 'en');
    await page.context().close();
  });
}

await step('hero slider: plays, waits under the pointer, pauses, still with reduced motion', async () => {
  const wait = 9000;
  const [playing, hovered, paused, still] = await Promise.all([
    open('/en/'),
    open('/en/'),
    open('/en/'),
    open('/en/', { reducedMotion: 'reduce' }),
  ]);
  await hovered.mouse.move(700, 400);
  await paused.locator('.he-hero [data-carousel-toggle]').click();
  await paused.mouse.move(700, 1);
  await paused.evaluate(() => document.activeElement?.blur());
  await playing.waitForTimeout(wait);
  assert.notEqual(await slide(playing), 0, 'plays');
  assert.equal(await slide(hovered), 0, 'waits under the pointer');
  assert.equal(await slide(paused), 0, 'paused');
  assert.equal(await slide(still), 0, 'reduced motion');
  for (const page of [playing, hovered, paused, still]) await page.context().close();
});

await step('ten listings; the hero search filters them by beds and baths', async () => {
  const page = await open('/en/properties/');
  assert.equal(await page.locator('.c-listing').count(), 10);
  const links = await page
    .locator('.c-listing a[href*="/properties/"]')
    .evaluateAll((as) => [...new Set(as.map((a) => a.href))]);
  assert.equal(links.length, 10);
  for (const link of links)
    for (const url of [link, link.replace('/en/', '/ar/')]) assert.equal((await page.request.get(url)).status(), 200);
  await page.goto(`${base}/en/`, { waitUntil: 'networkidle' });
  await page.selectOption('.he-search [name=beds]', '5');
  await page.selectOption('.he-search [name=baths]', '5');
  await page.click('.he-search [type=submit]');
  await page.waitForURL(/properties\/\?.*baths=5/);
  await page.waitForFunction(() => document.querySelectorAll('.c-listing:not([hidden])').length < 10);
  const shown = await page
    .locator('.c-listing:visible')
    .evaluateAll((els) => els.map((el) => [Number(el.dataset.beds), Number(el.dataset.baths)]));
  assert.ok(shown.length > 0 && shown.every(([beds, baths]) => beds >= 5 && baths >= 5), JSON.stringify(shown));
  await page.context().close();
});

await step('flags lead to the same page in the other language; currency converts and is remembered', async () => {
  const page = await open('/en/properties/palm-court-villa/');
  const price = page.locator('main [data-price-sar]').first();
  const sar = await price.textContent();
  assert.match(sar, /SAR/);
  for (const [code, sign] of [
    ['USD', /\$|USD/],
    ['EUR', /€|EUR/],
    ['MUR', /Rs|MUR/],
  ]) {
    await page.click(`.he-top [data-currency-set=${code}]`);
    assert.match(await price.textContent(), sign);
  }
  await page.click('.he-top [data-lang-switch]');
  await page.waitForURL('**/ar/properties/palm-court-villa/');
  assert.equal(await page.locator('html').getAttribute('lang'), 'ar');
  assert.equal(await page.locator('.he-top [data-currency-set=MUR]').getAttribute('aria-pressed'), 'true');
  await page.click('.he-top [data-currency-set=SAR]');
  assert.match(await page.locator('main [data-price-sar]').first().textContent(), /ر\.س/);
  assert.equal(await page.locator('main [data-price-sar]:not(bdi)').count(), 0);
  await page.context().close();
});

await step('phone menu holds the flags and the currencies', async () => {
  const page = await open('/ar/', { viewport: { width: 390, height: 844 } });
  await page.click('[data-nav-toggle]');
  await page.locator('.he-drawer [data-currency-set=EUR]').click();
  await page.locator('.he-drawer [data-lang-switch]').click();
  await page.waitForURL('**/en/');
  await page.context().close();
});

await step('services: four numbered items that open', async () => {
  const page = await open('/en/');
  const items = page.locator('.he-services details');
  assert.equal(await items.count(), 4);
  assert.deepEqual(await page.locator('.he-service__no').allTextContents(), ['01', '02', '03', '04']);
  await items.nth(2).locator('summary').click();
  assert.ok(await items.nth(2).evaluate((el) => el.open));
  await page.context().close();
});

await step('project: key figures, one card per available unit, and the unit fills the form', async () => {
  const page = await open('/en/projects/the-vantage/');
  assert.equal(await page.locator('.he-unit').count(), 11);
  await page.locator('.he-unit [data-prefill]').nth(1).click();
  await page.waitForFunction(() => document.querySelector('form [name=unit]')?.value === 'V-601');
  await page.context().close();
});

for (const lang of ['en', 'ar']) {
  await step(`contact form (${lang}): errors in the page's language, then a lead`, async () => {
    const page = await open(`/${lang}/contact/`);
    const form = page.locator('.he-contact form');
    await form.locator('[type=submit]').click();
    const text = (await form.locator('[data-error-for]').allTextContents()).join(' ').trim();
    assert.ok(text.length > 0, 'errors shown');
    assert.equal(/[\u0600-\u06ff]/.test(text), lang === 'ar', text);
    await form.locator('[name=name]').fill('Sara Test');
    await form.locator('[name=phone]').fill('+966501234567');
    for (const select of await form.locator('select').all()) await select.selectOption({ index: 1 });
    for (const box of await form.locator('[type=checkbox]').all()) await box.check();
    const before = leads.length;
    await form.locator('[type=submit]').click();
    await page.waitForFunction(() => document.querySelector('.he-contact [data-form-status]')?.textContent.trim());
    assert.equal(leads.length, before + 1);
    assert.equal(leads.at(-1).lang, lang);
    await page.context().close();
  });
}

const paths = [
  '',
  'properties/',
  'properties/palm-court-villa/',
  'projects/',
  'projects/the-vantage/',
  'about/',
  'contact/',
];

await step('nothing is called resources: navigation, footer, sitemap, routes', async () => {
  const page = await open('/en/');
  for (const lang of ['en', 'ar']) {
    assert.equal((await page.request.get(`${base}/${lang}/resources/`)).status(), 404);
    for (const path of paths) {
      const html = await (await page.request.get(`${base}/${lang}/${path}`)).text();
      assert.ok(!/href="[^"]*resources/i.test(html) && !/>\s*Resources\s*</i.test(html), `${lang}/${path}`);
      assert.ok(!/href="#\//.test(html), `hash route on ${lang}/${path}`);
    }
  }
  assert.ok(!/resources/.test(await (await page.request.get(`${base}/sitemap.xml`)).text()));
  await page.context().close();
});

/** Scrolls the whole page and returns the places where a visible WhatsApp button lies over a form. */
const overlaps = (page) =>
  page.evaluate(async () => {
    const fab = document.querySelector('.he-fab');
    if (!fab) return ['no button'];
    const found = [];
    for (let y = 0; y <= document.documentElement.scrollHeight; y += 160) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const f = fab.getBoundingClientRect();
      if (f.left < 0 || f.right > innerWidth) found.push(`outside the screen at ${y}`);
      if (fab.classList.contains('is-avoiding')) continue;
      for (const form of document.querySelectorAll('form')) {
        const r = form.getBoundingClientRect();
        if (r.width && r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top) found.push(`${y}`);
      }
    }
    return found;
  });
await step('the WhatsApp button never covers a form (390, 768 and 1440 px, EN/AR)', async () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await Promise.all(
      ['en', 'ar'].flatMap((lang) =>
        ['', 'contact/', 'projects/the-vantage/', 'properties/palm-court-villa/'].map(async (path) => {
          const page = await open(`/${lang}/${path}`, { viewport });
          const found = await overlaps(page);
          await page.context().close();
          assert.deepEqual(found, [], `${lang}/${path} at ${viewport.width}`);
        }),
      ),
    );
  }
});

await step('no script errors', async () => assert.deepEqual(errors, []));
await browser.close();
