/**
 * End-to-end checks of the dev-emarat-floors design in a real browser (run against
 * `npm run preview -- dev-emarat-floors`):
 *   node scripts/qa-emarat.mjs [baseUrl]
 * The hero is one still screen (no scroll track, nothing scaled, clipped or moved as the page scrolls) with its
 * photo loaded and its words readable at first paint, on the start side (left in English, right in Arabic), the
 * same with reduced motion; SAR is the currency first chosen; the rail stays clear of the hero's buttons; the
 * header turns solid once the page scrolls; the residences tabs switch projects and the spec table lists prices that the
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

/** The hero's geometry and styles at the current scroll position. */
function heroState(page) {
  return page.evaluate(() => {
    const hero = document.querySelector('.ef-hero');
    const img = hero.querySelector('.ef-hero__img');
    const title = hero.querySelector('.ef-hero__title');
    const box = (el) => el.getBoundingClientRect().toJSON();
    const actions = [...hero.querySelectorAll('.ef-hero__actions a')].map(box);
    const rail = document.querySelector('.ef-rail');
    const cs = (el) => getComputedStyle(el);
    return {
      stages: document.querySelectorAll('[data-stage], .ef-entry').length,
      dir: document.documentElement.dir,
      vw: innerWidth,
      vh: innerHeight,
      hero: box(hero),
      img: box(img),
      loaded: img.complete && img.naturalWidth >= 2000,
      transforms: [hero, img, title, hero.querySelector('.ef-hero__copy')].map((el) => cs(el).transform),
      clips: [hero, img].map((el) => cs(el).clipPath),
      sticky: [hero, img].some((el) => ['sticky', 'fixed'].includes(cs(el).position)),
      title: box(title),
      titleOpacity: Number(cs(title).opacity) * Number(cs(title.parentElement).opacity),
      actions,
      rail: rail ? [...rail.querySelectorAll('a, button')].map(box) : [],
      currency: document.querySelector('[data-currency-set="SAR"]')?.getAttribute('aria-pressed'),
    };
  });
}

const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

await step('the hero is one still screen, readable at first paint and mirrored in Arabic', async () => {
  for (const lang of ['en', 'ar'])
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      const page = await open(`/${lang}/`, { viewport });
      const tag = `${lang} ${viewport.width}`;
      const first = await heroState(page);
      assert.equal(first.stages, 0, `${tag}: no scroll stage`);
      assert.equal(first.dir, lang === 'ar' ? 'rtl' : 'ltr', `${tag}: dir`);
      assert.ok(first.loaded, `${tag}: photo loaded`);
      assert.ok(!first.sticky, `${tag}: nothing sticky`);
      assert.ok(
        first.transforms.every((t) => t === 'none'),
        `${tag}: no transforms ${first.transforms}`,
      );
      assert.ok(
        first.clips.every((c) => c === 'none'),
        `${tag}: no clip-path`,
      );
      const expected = Math.min(0.92 * first.vh, 860);
      assert.ok(
        first.hero.height >= expected - 1 && first.hero.height <= first.vh * 1.2,
        `${tag}: height ${first.hero.height}`,
      );
      assert.ok(
        Math.abs(first.img.width - first.vw) <= 1 && Math.abs(first.img.height - first.hero.height) <= 1,
        `${tag}: full bleed`,
      );
      assert.ok(
        first.titleOpacity === 1 && first.title.bottom <= first.vh && first.title.top >= 0,
        `${tag}: title on screen`,
      );
      const middle = first.title.left + first.title.width / 2;
      assert.ok(
        lang === 'ar' ? middle > first.vw / 2 - 1 : middle < first.vw / 2 + 1,
        `${tag}: title on the start side`,
      );
      assert.ok(first.actions.length === 2, `${tag}: two buttons`);
      for (const button of first.actions)
        for (const r of first.rail) assert.ok(!overlaps(button, r), `${tag}: rail clear of the hero buttons`);
      assert.equal(first.currency, 'true', `${tag}: SAR first`);
      // Scrolling moves the hero with the page, unscaled: the photo keeps its size and travels by the scroll.
      await page.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }));
      await page.waitForTimeout(200);
      const later = await heroState(page);
      assert.ok(Math.abs(first.img.top - 300 - later.img.top) <= 1, `${tag}: photo scrolls with the page`);
      assert.ok(Math.abs(later.img.width - first.img.width) <= 0.5, `${tag}: photo not scaled`);
      assert.ok(
        later.transforms.every((t) => t === 'none'),
        `${tag}: still no transforms`,
      );
      assert.ok(
        await page.locator('.ef-header').evaluate((el) => el.classList.contains('is-scrolled')),
        `${tag}: solid header`,
      );
      await page.context().close();
    }
});

await step('with reduced motion the hero looks the same', async () => {
  const page = await open('/ar/', { reducedMotion: 'reduce' });
  const state = await heroState(page);
  assert.ok(state.loaded && state.titleOpacity === 1 && state.transforms.every((t) => t === 'none'));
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
