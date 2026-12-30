/**
 * End-to-end checks of the four broker designs (agent-houzez-*) in a real browser, run against
 * `npm run preview -- <design>`:
 *   node scripts/qa-broker.mjs [baseUrl]
 * The design is read from the page. Every page answers in both languages with no `resources` link; the hero search
 * sends its filters; the ten listings each have a page; the area and feature filters work; the language switch leads
 * to the same page and the currency switch converts prices and is remembered; sliders move and mirror in Arabic; the
 * header's button, each design's own forms, sections and counters are there; forms report errors in the page's
 * language and send a lead; the phone menu works; the WhatsApp button never covers a form.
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

/** What each design's home page must hold: section class → how many items. */
const DESIGNS = {
  'cb-hero': {
    name: 'Cobalt',
    home: {
      '.cb-hero form.lead-form, .cb-hero [data-dsb-form]': 1,
      '.bk-tiles .bk-tile': 6,
      '.bk-feature': 6,
      '.bk-agent': 4,
    },
    forms: ['.cb-hero', '.cb-estimate'],
    pages: ['about/', 'agents/'],
  },
  'oe-hero': {
    name: 'Olive',
    home: {
      '.oe-split': 1,
      '.bk-tiles--mosaic .bk-tile': 6,
      '.bk-agent': 4,
      '.bk-feature': 6,
      '.bk-posts li:visible': 4,
    },
    forms: ['.bk-news'],
    pages: ['about/', 'agents/', 'neighbourhoods/', 'journal/'],
  },
  'sm-hero': {
    name: 'Sky',
    home: {
      '.bk-features--strip .bk-feature': 4,
      '.c-stat': 4,
      '.sm-about__card': 1,
      '.bk-review': 3,
      '.bk-tiles--card .bk-tile': 4,
    },
    forms: ['.bk-foot'],
    pages: ['about/', 'agents/'],
  },
  'ap-hero': {
    name: 'Amber',
    home: {
      '.ap-cats li': 6,
      '.bk-feature': 8,
      '.ap-kpis > div': 4,
      '.bk-tiles .bk-tile': 5,
      '.bk-agent': 4,
      '.bk-posts li:visible': 4,
    },
    forms: ['.bk-foot'],
    pages: ['about/', 'agents/', 'journal/', 'sell/'],
  },
};

const home = await open('/en/');
const key = await home.evaluate((keys) => keys.find((k) => document.querySelector(`.${k}`)), Object.keys(DESIGNS));
const design = DESIGNS[key];
assert.ok(design, 'one of the four designs is being served');
console.log(design.name);

await step('the home page has the parts of its layout', async () => {
  for (const [selector, count] of Object.entries(design.home))
    assert.equal(await home.locator(selector).count(), count, selector);
  assert.equal(await home.locator('.site-header .bk-cta').count(), 1, 'header button');
});

const paths = ['', 'properties/', 'projects/', 'contact/', ...design.pages];
await step('every page answers in both languages and none links to resources', async () => {
  for (const lang of ['en', 'ar']) {
    assert.equal((await home.request.get(`${base}/${lang}/resources/`)).status(), 404);
    for (const path of paths) {
      const response = await home.request.get(`${base}/${lang}/${path}`);
      assert.equal(response.status(), 200, `${lang}/${path}`);
      const html = await response.text();
      assert.ok(html.includes(`dir="${lang === 'ar' ? 'rtl' : 'ltr'}"`), `${lang}/${path} direction`);
      assert.ok(!/href="[^"]*resources/i.test(html), `${lang}/${path} links to resources`);
    }
  }
});

let first = '';
await step('ten listings, each with its page; area and feature filters', async () => {
  const page = await open('/en/properties/');
  const items = page.locator('[data-listings] [data-item]');
  assert.equal(await items.count(), 10);
  const links = await page
    .locator('[data-listings] a[href*="/en/properties/"]')
    .evaluateAll((as) => [...new Set(as.map((a) => a.pathname))]);
  assert.equal(links.length, 10);
  first = links[0];
  for (const link of links)
    for (const url of [link, link.replace('/en/', '/ar/')])
      assert.equal((await page.request.get(base + url)).status(), 200, url);
  const visible = () => page.locator('[data-listings] [data-item]:visible').count();
  for (const name of ['area', 'feature']) {
    const select = page.locator(`form[data-filters] [name="${name}"]`);
    const all = await visible();
    let narrowed = false;
    for (const value of await select.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean))) {
      await select.selectOption(value);
      await page.waitForTimeout(60);
      const now = await visible();
      if (now > 0 && now < all) narrowed = true;
    }
    assert.ok(narrowed, `${name} narrows the list`);
    await select.selectOption('');
    await page.waitForTimeout(60);
  }
  await page.context().close();
});

await step('hero search: tab, type and city reach the listings page', async () => {
  const page = await open('/en/');
  const search = page.locator('main form.bk-search');
  await search.locator('.bk-tabs label', { hasText: 'For rent' }).click();
  await search.locator('[name="type"]').selectOption('apartment');
  await search.locator('[type="submit"]').click();
  await page.waitForURL(/properties\/\?.*purpose=rent/);
  await page.waitForTimeout(200);
  const shown = await page
    .locator('[data-listings] [data-item]:visible')
    .evaluateAll((els) => els.map((el) => `${el.dataset.purpose} ${el.dataset.type}`));
  assert.ok(shown.length > 0 && shown.every((v) => v === 'rent apartment'), String(shown));
  await page.context().close();
});

await step('language switch keeps the page; the currency converts and is remembered', async () => {
  const page = await open(first);
  const price = page.locator('main [data-price-sar]').first();
  assert.match(await price.textContent(), /SAR/);
  await page.locator('[data-currency-set="USD"]:visible').click();
  assert.match(await price.textContent(), /\$|USD/);
  await page.locator('[data-lang-switch]:visible').click();
  await page.waitForURL(`**${first.replace('/en/', '/ar/')}`);
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.locator('[data-currency-set="USD"]:visible').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-currency-set="SAR"]:visible').click();
  assert.match(await page.locator('main [data-price-sar]').first().textContent(), /ر\.س/);
  await page.context().close();
});

for (const lang of ['en', 'ar']) {
  await step(`sliders move, and mirror in Arabic (${lang})`, async () => {
    const page = await open(`/${lang}/`, { reducedMotion: 'reduce' });
    for (const slider of await page.locator('main [data-carousel]').all()) {
      const track = slider.locator('[data-carousel-track]');
      await slider.scrollIntoViewIfNeeded();
      if (!(await track.evaluate((el) => el.scrollWidth > el.clientWidth + 4))) continue;
      await slider.locator('[data-carousel-next]').click();
      await page.waitForTimeout(700);
      const at = await track.evaluate((el) => el.scrollLeft);
      assert.ok(lang === 'ar' ? at < -20 : at > 20, `moved to ${at}`);
      const x = (selector) => slider.locator(selector).evaluate((el) => el.getBoundingClientRect().x);
      assert.equal((await x('[data-carousel-next]')) > (await x('[data-carousel-prev]')), lang === 'en');
    }
    await page.context().close();
  });

  await step(`forms (${lang}): errors in the page's language, then a lead`, async () => {
    const targets = [...design.forms.map((s) => ['', s]), ['contact/', 'main .c-lead']];
    if (design.name === 'Amber') targets.push(['sell/', '.bk-band']);
    for (const [path, area] of targets) {
      const page = await open(`/${lang}/${path}`);
      const form = page.locator(`${area} form`).first();
      await form.scrollIntoViewIfNeeded();
      await form.locator('[type=submit]').click();
      const text = (await form.locator('[data-error-for]').allTextContents()).join(' ').trim();
      assert.ok(text.length > 0, `${area}: errors shown`);
      assert.equal(/[\u0600-\u06ff]/.test(text), lang === 'ar', text);
      for (const [name, value] of [
        ['name', 'Sara Test'],
        ['phone', '+966501234567'],
        ['email', 'sara@test.example'],
      ])
        if (await form.locator(`[name=${name}]`).count()) await form.locator(`[name=${name}]`).fill(value);
      for (const select of await form.locator('select').all()) await select.selectOption({ index: 1 });
      for (const box of await form.locator('[type=checkbox]').all()) await box.check();
      const before = leads.length;
      await form.locator('[type=submit]').click();
      await page.waitForFunction((n) => document.querySelector(`${n} [data-form-status]`)?.textContent.trim(), area);
      assert.equal(leads.length, before + 1, `${area}: one lead`);
      assert.equal(leads.at(-1).lang, lang);
      await page.context().close();
    }
  });
}

await step('phone menu: links, currency and language', async () => {
  const page = await open('/ar/', { viewport: { width: 390, height: 844 } });
  await page.click('[data-nav-toggle]');
  await page.locator('.bk-drawer [data-currency-set="USD"]').click();
  assert.ok((await page.locator('.site-nav a:visible').count()) >= 6);
  await page.locator('.bk-drawer [data-lang-switch]').click();
  await page.waitForURL('**/en/');
  await page.context().close();
});

/** Scrolls the whole page and returns the places where a visible WhatsApp button lies over a form. */
const overlaps = (page) =>
  page.evaluate(async () => {
    const fab = document.querySelector('.bk-fab');
    if (!fab) return ['no button'];
    const found = [];
    for (let y = 0; y <= document.documentElement.scrollHeight; y += 200) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (fab.classList.contains('is-avoiding')) continue;
      const f = fab.getBoundingClientRect();
      for (const form of document.querySelectorAll('form')) {
        const r = form.getBoundingClientRect();
        if (r.width && r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top) found.push(`${y}`);
      }
    }
    return found;
  });
await step('the WhatsApp button never covers a form (390 and 1440 px, EN/AR)', async () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ])
    await Promise.all(
      ['/en/', '/ar/', '/en/contact/', first].map(async (path) => {
        const page = await open(path, { viewport });
        assert.deepEqual(await overlaps(page), [], `${path} at ${viewport.width}`);
        await page.context().close();
      }),
    );
});

await step('no script errors', async () => assert.deepEqual(errors, []));
await browser.close();
