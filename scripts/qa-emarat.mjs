/**
 * End-to-end checks of the dev-emarat-floors design in a real browser (run against
 * `npm run preview -- dev-emarat-floors`):
 *   node scripts/qa-emarat.mjs [baseUrl]
 * The floor entry moves through its three scenes as the page scrolls, and its sideways pan runs the other way in
 * Arabic; with reduced motion the three scenes stand one after another with no tall scroll track; the header turns
 * solid once the page scrolls; the residences tabs switch projects and the spec table lists prices that the
 * currency menu converts (SAR, USD, AED, EUR) with numbers kept left to right in Arabic; the rail's Call button
 * opens the callback drawer, which Escape closes and focus returns; the language menu leads to the same page in the
 * other language; destination and article pages link back; the callback form sends a lead; the rail never covers
 * a form or its button, on a wide screen or on a phone (where it is a bottom bar the page leaves room for); and no
 * page scrolls sideways at 375, 768 and 1440 px in either language.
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
  page.on('console', (msg) => msg.type() === 'error' && errors.push(`${path}: ${msg.text()}`));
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

/** Scrolls so the floor entry is `fraction` of the way through its track, then reads its progress and step. */
async function stageAt(page, fraction) {
  await page.evaluate((f) => {
    const stage = document.querySelector('[data-stage]');
    const top = stage.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + f * (stage.offsetHeight - innerHeight), behavior: 'instant' });
  }, fraction);
  await page.waitForTimeout(250);
  return page.evaluate(() => {
    const stage = document.querySelector('[data-stage]');
    const img = stage.querySelector('.ef-entry__ext img');
    return {
      p: Number(getComputedStyle(stage).getPropertyValue('--p')),
      step: stage.dataset.step,
      panX: new DOMMatrix(getComputedStyle(img).transform).m41,
    };
  });
}

await step('the floor entry moves through three scenes, panning the other way in Arabic', async () => {
  const pans = {};
  for (const lang of ['en', 'ar']) {
    const page = await open(`/${lang}/`);
    const stage = page.locator('[data-stage]');
    assert.ok(await stage.evaluate((el) => el.classList.contains('is-live')), 'live');
    const height = await stage.evaluate((el) => el.offsetHeight / innerHeight);
    assert.ok(height >= 2.6 && height <= 3.2, `track ${height.toFixed(2)} screens tall`);
    const a = await stageAt(page, 0.1);
    const b = await stageAt(page, 0.5);
    const c = await stageAt(page, 0.9);
    assert.deepEqual([a.step, b.step, c.step], ['1', '2', '3'], 'steps');
    assert.ok(a.p < b.p && b.p < c.p, 'progress rises');
    pans[lang] = b.panX;
    // The header is solid once the page has scrolled.
    assert.ok(await page.locator('.ef-header').evaluate((el) => el.classList.contains('is-scrolled')), 'solid header');
    await page.context().close();
  }
  assert.ok(pans.en < 0 && pans.ar > 0, `pans en ${pans.en} ar ${pans.ar}`);
});

await step('with reduced motion the scenes stand one after another', async () => {
  const page = await open('/en/', { reducedMotion: 'reduce' });
  const stage = page.locator('[data-stage]');
  assert.ok(await stage.evaluate((el) => el.classList.contains('is-static')), 'static');
  const tall = await stage.evaluate((el) => el.offsetHeight / innerHeight);
  assert.ok(tall < 3.4, `height ${tall}`);
  for (const sel of ['.ef-entry__copy--1 h1', '.ef-entry__copy--2 .ef-entry__line--a', '.ef-entry__copy--3 h2']) {
    const box = await page.locator(sel).boundingBox();
    const opacity = await page.locator(sel).evaluate((el) => Number(getComputedStyle(el.parentElement).opacity));
    assert.ok(box && box.height > 0 && opacity > 0.9, `${sel} visible`);
  }
  await page.context().close();
});

await step('residence tabs switch projects and prices follow the currency menu', async () => {
  const page = await open('/en/');
  const section = page.locator('#residences');
  const tabs = section.locator('.ef-res__tab');
  assert.equal(await tabs.count(), 4);
  assert.equal(await tabs.first().getAttribute('aria-pressed'), 'true');
  await tabs.nth(2).click();
  assert.equal(await tabs.nth(2).getAttribute('aria-pressed'), 'true');
  const panels = section.locator('.ef-res__panel');
  assert.equal(await panels.nth(2).isVisible(), true);
  assert.equal(await panels.first().isVisible(), false);
  const price = panels.nth(2).locator('.ef-matrix [data-price-sar]').first();
  const sar = (await price.textContent()).trim();
  assert.match(sar, /SAR/);
  for (const [code, sign] of [
    ['USD', /\$/],
    ['AED', /AED/],
    ['EUR', /€/],
  ]) {
    await page.click('.ef-currency-menu [data-menu-trigger]');
    await page.click(`#ef-currency-list [data-currency-set="${code}"]`);
    assert.equal(await page.getAttribute('html', 'data-currency'), code);
    assert.match((await price.textContent()).trim(), sign, code);
  }
  await page.click('.ef-currency-menu [data-menu-trigger]');
  await page.click('#ef-currency-list [data-currency-set="SAR"]');
  assert.equal((await price.textContent()).trim(), sar, 'back to riyals');
  await page.context().close();
});

await step('numbers stay left to right inside Arabic text', async () => {
  const page = await open('/ar/');
  // Area and price columns: Latin digits, isolated so they read left to right inside the Arabic row.
  const cells = await page
    .locator('.ef-res__panel:visible .ef-matrix td:is(:nth-child(3), :nth-child(4)) bdi')
    .evaluateAll((els) => els.map((el) => ({ text: el.textContent, tag: el.tagName })));
  assert.ok(cells.length >= 4, `${cells.length} cells`);
  for (const c of cells) assert.match(c.text, /[0-9]/, `latin digits in ${c.text}`);
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
  await page.context().close();
});

await step('the Call button opens the callback drawer; Escape closes it and focus returns', async () => {
  const page = await open('/en/projects/');
  const call = page.locator('.ef-rail [data-dialog-open="ef-call"]');
  await call.click();
  const drawer = page.locator('#ef-call');
  assert.equal(await drawer.evaluate((el) => el.open), true);
  assert.match(await drawer.locator('a[href*="#callback"]').getAttribute('href'), /\/en\/enquire\/#callback$/);
  assert.ok((await drawer.locator('a[href^="tel:"]').count()) > 0, 'a phone link');
  await page.keyboard.press('Escape');
  assert.equal(await drawer.evaluate((el) => el.open), false);
  assert.equal(await call.evaluate((el) => el === document.activeElement), true, 'focus back on Call');
  await page.context().close();
});

await step('the language menu leads to the same page in the other language', async () => {
  for (const [from, to] of [
    ['/en/projects/c5-tower/', '/ar/projects/c5-tower/'],
    ['/ar/destinations/asir-highlands/', '/en/destinations/asir-highlands/'],
    ['/en/insights/handover-day-what-to-expect/', '/ar/insights/handover-day-what-to-expect/'],
    ['/ar/upcoming-projects/', '/en/upcoming-projects/'],
  ]) {
    const page = await open(from);
    await page.click('.ef-lang [data-menu-trigger]');
    await Promise.all([page.waitForURL(`**${to}`), page.click('.ef-lang [data-lang-switch]')]);
    const lang = to.slice(1, 3);
    assert.equal(await page.getAttribute('html', 'lang'), lang);
    assert.equal(await page.getAttribute('html', 'dir'), lang === 'ar' ? 'rtl' : 'ltr');
    await page.context().close();
  }
});

await step('destination and article pages link to their homes and back', async () => {
  let page = await open('/en/destinations/red-sea-coast/');
  assert.ok((await page.locator('a[href$="/en/projects/e4-lagoon-villas/"]').count()) > 0, 'E4 listed on the coast');
  await page.context().close();
  page = await open('/en/insights/c2-residences-reaches-floor-18/');
  assert.ok((await page.locator('a[href$="/en/media/"]').count()) > 0, 'back to the media centre');
  assert.equal(await page.locator('h1').count(), 1);
  await page.context().close();
});

await step('the callback form sends a lead', async () => {
  const page = await open('/en/enquire/');
  const form = page.locator('#callback form');
  await form.locator('[name="name"]').fill('Test Buyer');
  await form.locator('[name="phone"]').fill('+966500000001');
  await form.locator('[name="time"]').selectOption('evening');
  const consent = form.locator('input[type="checkbox"]');
  if (await consent.count()) await consent.first().check();
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(800);
  assert.equal(leads.length, 1, 'one lead');
  assert.equal(leads[0].form ?? leads[0].formKey ?? 'callback', 'callback');
  await page.context().close();
});

await step('the rail never covers a form, and pages never scroll sideways', async () => {
  const paths = ['/en/', '/ar/', '/en/enquire/', '/ar/careers/', '/en/contact/', '/ar/projects/c2-residences/'];
  for (const width of [375, 768, 1440]) {
    for (const path of paths) {
      const page = await open(path, { viewport: { width, height: 800 } });
      const result = await page.evaluate(() => {
        const rail = document.querySelector('.ef-rail').getBoundingClientRect();
        const hit = [];
        for (const field of document.querySelectorAll(
          'main form input, main form select, main form textarea, main form button',
        )) {
          field.scrollIntoView({ block: 'center', behavior: 'instant' });
          const r = field.getBoundingClientRect();
          const railNow = document.querySelector('.ef-rail').getBoundingClientRect();
          if (
            r.width &&
            r.left < railNow.right &&
            r.right > railNow.left &&
            r.top < railNow.bottom &&
            r.bottom > railNow.top
          )
            hit.push(field.name || field.type);
        }
        // At the very bottom nothing is left under a bottom bar.
        scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
        const last = document.querySelector('.site-footer')?.getBoundingClientRect();
        const railEnd = document.querySelector('.ef-rail').getBoundingClientRect();
        const covered = railEnd.width > innerWidth * 0.8 && last && last.bottom > railEnd.top + 1;
        return {
          hit,
          covered,
          wide: document.documentElement.scrollWidth > innerWidth + 1,
          railWidth: Math.round(rail.width),
        };
      });
      assert.deepEqual(result.hit, [], `${path} @${width}: rail over ${result.hit.join(', ')}`);
      assert.ok(!result.covered, `${path} @${width}: the bottom bar covers the footer`);
      assert.ok(!result.wide, `${path} @${width}: sideways scroll`);
      await page.context().close();
    }
  }
});

await browser.close();
if (errors.length) {
  console.error(`✗ page errors:\n  ${errors.join('\n  ')}`);
  process.exitCode = 1;
}
if (!process.exitCode) console.log('All Emarat Floors checks passed.');
