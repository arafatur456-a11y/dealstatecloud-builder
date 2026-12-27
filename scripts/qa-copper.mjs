/**
 * End-to-end checks of the agent-copper design in a real browser (run against `npm run preview -- agent-copper`):
 *   node scripts/qa-copper.mjs [baseUrl]
 * Arabic first, flag language menu (keyboard, outside click, switch, remembered choice), search bar and its quick
 * links → listings, a property page, the valuation calculator sending its estimate (owner, valuation), the menu's
 * own pages (current state, phone drawer, the flag keeping the page and filter), the newsletter,
 * the reviews carousel (arrows, dots, autoplay and pause), motion (count-up, tilt) and reduced motion, and no
 * sideways scrolling at 375, 430, 768 and 1440 px in both languages. Agent profiles: team rows open their adviser,
 * the page's details, listings and neighbourhoods link on, every image loads, the contact form sends the agent with
 * the lead, and the floating WhatsApp button never covers the form's button on a phone.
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
const visibleItems = () =>
  page.locator('[data-listings] [data-item]:visible').evaluateAll((els) => els.map((el) => el.dataset.type));

await step('the site opens in Arabic, right to left, with the Saudi flag on the language button', async () => {
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/ar\/$/);
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
  const flag = page.locator('[data-menu-trigger] .cp-flag:visible');
  assert.equal(await flag.count(), 1, 'one flag shows on the closed button');
  assert.equal(await flag.getAttribute('data-flag'), 'ar');
  assert.equal(await page.getAttribute('[data-menu-trigger]', 'aria-expanded'), 'false');
});

await step('the flag menu opens from the keyboard, closes on Escape and on an outside click', async () => {
  const trigger = page.locator('[data-menu-trigger]');
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('#cp-lang-list').isVisible(), true);
  const flags = await page
    .locator('#cp-lang-list .cp-flag:visible')
    .evaluateAll((els) => els.map((e) => e.dataset.flag));
  assert.deepEqual(flags, ['ar', 'en'], 'the list shows the Saudi then the US flag');
  await page.keyboard.press('Escape');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-menu-trigger')), true);
  await trigger.click();
  await page.mouse.click(700, 500);
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
});

await step('choosing the US flag opens the English page and the choice is remembered', async () => {
  await page.locator('[data-menu-trigger]').click();
  await page.locator('#cp-lang-list a[hreflang="en"]').click();
  await page.waitForURL(/\/en\/$/);
  assert.equal(await page.getAttribute('html', 'dir'), 'ltr');
  assert.equal(await page.locator('[data-menu-trigger] .cp-flag:visible').getAttribute('data-flag'), 'en');
  assert.equal(await page.evaluate(() => localStorage.getItem('dsb:lang')), 'en');
  assert.ok(
    (await context.cookies()).some((c) => c.name === 'NEXT_LOCALE' && c.value === 'en'),
    'NEXT_LOCALE cookie',
  );
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/en\/$/, 'the site root follows the saved language');
  await page.locator('[data-menu-trigger]').click();
  await page.locator('#cp-lang-list a[hreflang="ar"]').click();
  await page.waitForURL(/\/ar\/$/);
});

await step('the search bar sends its filters to the listings page, which filters in the browser', async () => {
  const form = page.locator('form.cp-search__form');
  await form.locator('[name="type"]').selectOption('villa');
  await form.locator('button[type="submit"]').click();
  await page.waitForURL(/\/ar\/properties\/\?.*type=villa/);
  const types = await visibleItems();
  assert.ok(types.length > 0 && types.every((t) => t === 'villa'), `only villas: ${types}`);
});

await step('quick links filter by feature in Arabic too (sea view)', async () => {
  await page.goto(`${base}/ar/`, { waitUntil: 'networkidle' });
  await page.locator('.cp-tags a[href*="sea_view"]').click();
  await page.waitForURL(/q=sea_view/);
  const count = (await visibleItems()).length;
  assert.equal(count, 3, `three sea-view homes, got ${count}`);
});

await step('a featured card opens its property page with gallery and viewing form', async () => {
  await page.goto(`${base}/ar/`, { waitUntil: 'networkidle' });
  const href = await page.locator('#featured .card__link').first().getAttribute('href');
  await page.goto(base + href, { waitUntil: 'networkidle' });
  assert.match(page.url(), /\/ar\/properties\/[a-z-]+\/$/);
  assert.equal(await page.locator('h1').count(), 1);
  assert.ok(await page.locator('#viewing form').count(), 'viewing form');
});

const text = async (locator) => ((await locator.textContent()) ?? '').replace(/\s/g, ' ');

await step('the valuation calculator estimates live and sends the estimate to the ERP bridge', async () => {
  leads.length = 0;
  await page.goto(`${base}/en/sell/#valuation`, { waitUntil: 'networkidle' });
  const calc = page.locator('#valuation [data-valuator]');
  const cities = await calc.locator('[data-calc="city"] option').allTextContents();
  assert.deepEqual(cities, ['Riyadh', 'Jeddah', 'Al Khobar']);
  await calc.locator('[data-calc="city"]').selectOption('Jeddah');
  const districts = await calc.locator('[data-calc="district"] option').allTextContents();
  assert.deepEqual(districts, ['Obhur Al Shamaliyah', 'Al Shati', 'Al Rawdah'], 'districts follow the city');
  await calc.locator('[data-calc="district"]').selectOption('Al Shati');
  await calc.locator('[data-calc="type"]').selectOption('villa');
  await calc.locator('[data-calc="area"]').fill('500');
  await calc.locator('[data-calc="finish"]').selectOption('luxury');
  // 8,100 × 1.2 = 9,720 SAR/m² × 500 = 4.86 M, ± 8% → 4.47 M – 5.25 M
  assert.equal(await text(calc.locator('[data-out="rate"]')), 'SAR 9,720');
  assert.equal(await text(calc.locator('[data-out="min"]')), 'SAR 4,470,000');
  assert.equal(await text(calc.locator('[data-out="max"]')), 'SAR 5,250,000');
  assert.match(await calc.locator('[data-out="confidence"]').textContent(), /^Good/);
  assert.equal(
    await calc.locator('.cp-calc__range').evaluate((el) => getComputedStyle(el).fontVariantNumeric),
    'lining-nums tabular-nums',
  );
  await calc.locator('.cp-calc__purpose label').nth(1).click();
  assert.equal(await calc.locator('[data-out="label"]').textContent(), 'Estimated annual rent');
  assert.equal(await calc.locator('[data-calc="finish"]').isDisabled(), false);
  await calc.locator('[data-calc="type"]').selectOption('land');
  assert.equal(await calc.locator('[data-calc="finish"]').isDisabled(), true, 'finish does not apply to land');
  await calc.locator('.cp-calc__purpose label').nth(0).click();
  await calc.locator('[data-calc="type"]').selectOption('villa');
  assert.equal(await calc.locator('textarea[name="details"]').isVisible(), false, 'the estimate travels hidden');

  const form = calc.locator('form');
  await form.locator('[name="name"]').fill('Valuation QA');
  await form.locator('[name="phone"]').fill('+966500000002');
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(800);
  assert.equal(leads.length, 1, 'one lead');
  assert.equal(leads[0].form, 'valuation');
  assert.equal(leads[0].fields.phone, '+966500000002');
  assert.match(
    leads[0].fields.details.replace(/[^\S\n]/g, ' '),
    /^Jeddah · Al Shati · Villa · 500 m² · Luxury \/ upgraded · Sale\nSAR 4,470,000 – SAR 5,250,000/,
  );

  // The contact page's #valuation is the same calculator, in Arabic too.
  await page.goto(`${base}/ar/contact/#valuation`, { waitUntil: 'networkidle' });
  assert.match((await page.locator('#valuation [data-out="min"]').textContent()) ?? '', /\d/);
  assert.equal(await page.locator('#valuation [data-out="min"]').evaluate((el) => el.tagName), 'BDI');
});

await step(
  'the home finance calculator computes live in both languages and sends the estimate to the ERP bridge',
  async () => {
    leads.length = 0;
    // Figures ease to their new value over 0.35 s (and the bar over 0.6 s): read them once they have settled.
    const settle = () => page.waitForTimeout(700);
    await page.goto(`${base}/en/neighbourhoods/#mortgage`, { waitUntil: 'networkidle' });
    const calc = page.locator('#mortgage [data-finance]');
    // Defaults: 2.4 M, 20% down, 5.5%, 25 years → 1.92 M financed, 11,790 a month.
    assert.equal(await text(calc.locator('[data-out="monthly"]')), 'SAR 11,790');
    assert.equal(await text(calc.locator('[data-out="loan"]')), 'SAR 1,920,000');
    assert.equal(await calc.locator('[name="price"]').inputValue(), '2,400,000');
    assert.equal(await calc.locator('[name="down_amount"]').inputValue(), '480,000');
    assert.equal(await calc.locator('[data-out="monthly"]').evaluate((el) => el.tagName), 'BDI');
    assert.equal(
      await calc.locator('.cp-finance__monthly bdi').evaluate((el) => getComputedStyle(el).fontVariantNumeric),
      'lining-nums tabular-nums',
    );
    // Controls and the live panel side by side on a desktop.
    const [controls, panel] = await Promise.all(
      ['.cp-finance__controls', '.cp-finance__panel'].map((s) => calc.locator(s).boundingBox()),
    );
    assert.ok(panel.x > controls.x + controls.width - 2, 'the panel sits beside the controls');
    // Typing the down payment in SAR moves the slider; the rate field and term field update the figures.
    await calc.locator('[name="down_amount"]').fill('720000');
    assert.equal(await calc.locator('[name="down"]').inputValue(), '30');
    await calc.locator('[name="rate"]').fill('4.5');
    await calc.locator('[name="years_input"]').fill('20');
    assert.equal(await calc.locator('[name="years"]').inputValue(), '20', 'the term slider follows the field');
    await settle();
    // 1.68 M at 4.5% over 20 years → 10,628.51 a month; total 2,550,842; principal 66%
    assert.equal(await text(calc.locator('[data-out="monthly"]')), 'SAR 10,629');
    assert.equal(await text(calc.locator('[data-out="total"]')), 'SAR 2,550,842');
    assert.equal(await calc.locator('[data-out="principal"]').textContent(), '66%');
    const share = await calc
      .locator('[data-share] span')
      .evaluate((el) => el.getBoundingClientRect().width / el.parentElement.getBoundingClientRect().width);
    assert.ok(Math.abs(share - 0.6586) < 0.02, `the bar shows the principal share (${share})`);
    // Year by year: one row a year, the balance falling to nothing.
    await calc.getByRole('tab', { name: 'Year by year' }).click();
    const rows = calc.locator('[data-schedule] tr');
    assert.equal(await rows.count(), 20);
    assert.equal(await rows.last().locator('td').last().textContent(), '0');
    assert.equal(await calc.locator('[data-view="summary"]').isVisible(), false);
    await calc.getByRole('tab', { name: 'Summary' }).click();
    // A preset sets price, down payment and term, and shows as pressed.
    await calc.locator('[data-preset]').first().click();
    assert.equal(await calc.locator('[name="price"]').inputValue(), '1,200,000');
    assert.equal(await calc.locator('[data-preset]').first().getAttribute('aria-pressed'), 'true');

    // The adviser form opens over the page with the estimate, and sends it.
    assert.equal(await calc.locator('form').isVisible(), false, 'the form waits in a dialog');
    await calc.locator('[data-finance-open]').click();
    const dialog = page.locator('#mortgage dialog');
    await dialog.locator('[name="name"]').waitFor();
    assert.match(await text(dialog.locator('[data-out="recap"]')), /SAR 1,200,000 .* → SAR 6,003 \/ month$/);
    assert.equal(await dialog.locator('textarea[name="details"]').isVisible(), false, 'the estimate travels hidden');
    await dialog.locator('[name="name"]').fill('Finance QA');
    await dialog.locator('[name="phone"]').fill('+966500000003');
    await dialog.locator('button[type="submit"]').click();
    await page.waitForTimeout(800);
    assert.equal(leads.length, 1, 'one lead');
    assert.equal(leads[0].form, 'financing');
    assert.match(
      leads[0].fields.details.replace(/[^\S\n]/g, ' '),
      /^SAR 1,200,000 · Down payment 10% \(SAR 120,000\) · 25 years · Profit rate 4\.5%\nSAR 6,003 \/ month\nFinancing amount SAR 1,080,000 · Total repaid SAR 1,800,/,
    );
    await page.keyboard.press('Escape');
    assert.equal(await dialog.evaluate((el) => el.open), false);

    // A neighbourhood card opens the calculator on that neighbourhood, in Arabic too; the bar fills from the right.
    await page.goto(`${base}/ar/neighbourhoods/`, { waitUntil: 'networkidle' });
    await page.locator('a[href*="area=obhur"]').first().click();
    await page.waitForURL('**/ar/neighbourhoods/?area=obhur#mortgage');
    const ar = page.locator('#mortgage [data-finance]');
    await ar.locator('[data-out="monthly"]').filter({ hasText: /\d/ }).waitFor();
    await settle();
    assert.equal(await ar.locator('[name="price"]').inputValue(), '4,200,000');
    assert.equal((await text(ar.locator('[data-out="monthly"]'))).replace(/\u200f/g, ''), '20,633 ر.س.');
    const [bar, fill] = await ar
      .locator('[data-share] span')
      .evaluate((el) => [el.parentElement.getBoundingClientRect(), el.getBoundingClientRect()].map((r) => r.right));
    assert.ok(Math.abs(bar - fill) < 1, 'in Arabic the bar fills from the right');
    const [arControls, arPanel] = await Promise.all(
      ['.cp-finance__controls', '.cp-finance__panel'].map((s) => ar.locator(s).boundingBox()),
    );
    assert.ok(arControls.x > arPanel.x, 'in Arabic the controls are on the right');
    // The flag keeps the neighbourhood.
    await page.locator('[data-menu-trigger]').click();
    await page.locator('#cp-lang-list a[hreflang="en"]').click();
    await page.waitForURL('**/en/neighbourhoods/?area=obhur');
    assert.equal(await page.locator('#mortgage [name="area"]').inputValue(), 'Obhur Al Shamaliyah');

    // It stays compact and inside the screen on a desktop, a tablet and a phone, in both languages.
    for (const [width, most] of [
      [1440, 950],
      [768, 1150],
      [390, 1400],
    ]) {
      for (const lang of ['en', 'ar']) {
        const view = await browser.newPage({ viewport: { width, height: 900 } });
        await view.goto(`${base}/${lang}/neighbourhoods/#mortgage`, { waitUntil: 'networkidle' });
        const height = await view.locator('#mortgage').evaluate((el) => el.getBoundingClientRect().height);
        assert.ok(height <= most, `${lang} ${width}px: the calculator is ${Math.round(height)} px tall`);
        assert.equal(
          await view.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          `${lang} ${width}px fits`,
        );
        await view.close();
      }
    }
  },
);

await step(
  'every menu item opens its own page, marked current, in the drawer too, and the flag keeps the page',
  async () => {
    const expectations = [
      ['sell', 'Sell'],
      ['neighbourhoods', 'Neighbourhoods'],
      ['agents', 'Agents'],
      ['journal', 'Journal'],
    ];
    for (const [path, label] of expectations) {
      await page.goto(`${base}/en/`, { waitUntil: 'networkidle' });
      await page.locator('#site-nav').getByRole('link', { name: label, exact: true }).click();
      await page.waitForURL(`**/en/${path}/`);
      const current = page.locator('#site-nav a[aria-current="page"]');
      assert.equal(await current.textContent(), label, `${label} is current`);
      assert.equal((await page.locator(`main section`).count()) > 1, true, `${path} has its own sections`);
    }
    await page.goto(`${base}/en/properties/?purpose=rent`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('#site-nav a[aria-current="page"]').textContent(), 'Rent');
    // The language flag opens the same page with the same filter.
    await page.locator('[data-menu-trigger]').click();
    await page.locator('a[data-lang-switch]').click();
    await page.waitForURL('**/ar/properties/?purpose=rent');
    assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
    assert.equal(await page.locator('#site-nav a[aria-current="page"]').textContent(), 'إيجار');
    await page.goto(`${base}/ar/journal/`, { waitUntil: 'networkidle' });
    await page.locator('[data-menu-trigger]').click();
    await page.locator('a[data-lang-switch]').click();
    await page.waitForURL('**/en/journal/');
    // Phone drawer.
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await phone.goto(`${base}/ar/`, { waitUntil: 'networkidle' });
    await phone.locator('[data-nav-toggle]').click();
    await phone.locator('#site-nav').getByRole('link', { name: 'الأحياء', exact: true }).click();
    await phone.waitForURL('**/ar/neighbourhoods/');
    assert.equal(await phone.locator('#site-nav a[aria-current="page"]').textContent(), 'الأحياء');
    await phone.close();
    // The footer: no oversized wordmark, the columns and the bottom line stay.
    assert.equal(await page.locator('.cp-footer__mark').count(), 0);
    assert.equal(await page.locator('.cp-footer__grid h2').count(), 4);
    assert.equal(await page.locator('.cp-footer__bottom .cp-footer__top').count(), 1);
  },
);

await step('the newsletter sends name and email', async () => {
  leads.length = 0;
  const form = page.locator('#newsletter form');
  await form.locator('[name="name"]').fill('QA');
  await form.locator('[name="email"]').fill('qa@example.com');
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(800);
  assert.equal(leads.length, 1);
  assert.ok(JSON.stringify(leads[0]).includes('qa@example.com'));
});

await step('the reviews carousel moves with its arrows and dots, autoplays and can be paused', async () => {
  await page.goto(`${base}/ar/`, { waitUntil: 'networkidle' });
  const carousel = page.locator('#reviews [data-carousel]');
  await carousel.scrollIntoViewIfNeeded();
  const current = () =>
    carousel.locator('.carousel-dot').evaluateAll((d) => d.findIndex((x) => x.getAttribute('aria-current') === 'true'));
  assert.equal(await carousel.locator('.carousel-dot').count(), 4);
  // Two slides further on a desktop with three in view: the last dot is reached by the dots.
  await carousel.locator('.carousel-dot').nth(1).click();
  await page.waitForTimeout(900);
  assert.equal(await current(), 1, 'the second dot moved the track');
  await page.mouse.move(5, 5);
  assert.equal(await carousel.evaluate((el) => el.classList.contains('is-playing')), true, 'autoplay runs in view');
  await carousel.hover();
  assert.equal(await carousel.evaluate((el) => el.classList.contains('is-playing')), false, 'hover pauses');
  await page.mouse.move(5, 5);
  await carousel.locator('[data-carousel-toggle]').click();
  await page.mouse.move(5, 5);
  assert.equal(await carousel.locator('[data-carousel-toggle]').getAttribute('aria-pressed'), 'true');
  assert.equal(
    await carousel.evaluate((el) => el.classList.contains('is-playing')),
    false,
    'the pause button stops it',
  );
  await carousel.locator('[data-carousel-prev]').click();
  await page.waitForTimeout(900);
  assert.equal(await current(), 0, 'the previous arrow went back');
});

await step('sections fade up in turn: 0.8 s on the luxury curve, cards 100 ms apart, photos as JPEG', async () => {
  await page.goto(`${base}/ar/`, { waitUntil: 'networkidle' });
  const cards = page.locator('#districts .cp-district');
  const before = await cards.first().evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      opacity: cs.opacity,
      transform: cs.transform,
      timing: cs.transitionTimingFunction,
      duration: cs.transitionDuration,
    };
  });
  assert.equal(before.opacity, '0', 'hidden until it scrolls into view');
  assert.match(before.transform, /matrix\(1, 0, 0, 1, 0, 24\)/, 'starts 24 px lower');
  assert.match(before.timing, /cubic-bezier\(0\.22, 1, 0\.36, 1\)/);
  assert.match(before.duration, /^0\.8s, 0\.85s/);
  await cards.first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const delays = await cards.evaluateAll((els) => els.slice(0, 3).map((el) => el.style.transitionDelay));
  assert.deepEqual(delays, ['', '100ms', '200ms'], `staggered: ${delays}`);
  await page.waitForTimeout(1400);
  assert.equal(await cards.nth(2).evaluate((el) => el.style.transitionDelay), '', 'the delay is gone once shown');
  const pictures = await page.locator('main img').evaluateAll((imgs) => imgs.map((i) => i.currentSrc || i.src));
  const photos = pictures.filter((src) => /\.jpg$/.test(src));
  assert.ok(
    photos.length >= 15 && pictures.every((src) => !/(hero|districts|listings|journal|team)\/.*\.svg$/.test(src)),
    'photographic plates',
  );
});

await step('motion: figures count up from zero and cards tilt under the pointer', async () => {
  await page.goto(`${base}/ar/`, { waitUntil: 'networkidle' });
  const figure = page.locator('#numbers [data-count-to="3.2"]');
  await figure.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1800);
  assert.equal((await figure.textContent())?.trim(), '3.2', 'the count ends on 3.2');
  const card = page.locator('#featured .cp-prop').first();
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.move(box.x + 40, box.y + 30);
  await page.waitForTimeout(200);
  assert.notEqual(await card.evaluate((el) => el.style.getPropertyValue('--tilt-x')), '', 'tilt follows the pointer');
});

await step('with reduced motion there is no autoplay, tilt or count-up', async () => {
  const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const p = await reduced.newPage();
  await p.goto(`${base}/ar/`, { waitUntil: 'networkidle' });
  await p.locator('#reviews').scrollIntoViewIfNeeded();
  assert.equal(await p.locator('#reviews [data-carousel-toggle]').isHidden(), true, 'no pause button without autoplay');
  assert.equal(
    await p.locator('#reviews [data-carousel]').evaluate((el) => el.classList.contains('is-playing')),
    false,
  );
  await p.locator('#numbers').scrollIntoViewIfNeeded();
  assert.equal((await p.locator('#numbers [data-count-to="97"]').textContent())?.trim(), '97', 'figures shown as is');
  await reduced.close();
});

await step('team rows open their adviser’s own page; the team CTA stays a general enquiry', async () => {
  await page.goto(`${base}/en/agents/`, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.cp-team .cp-member--link').count(), 4, 'four linked advisers');
  const cta = page.locator('.cp-team').getByRole('link', { name: /Talk to an adviser/ });
  assert.equal(await cta.getAttribute('href'), '/en/contact/');
  // The whole row is the link's target, not only the name.
  const row = page.locator('.cp-member--link').nth(1);
  const box = (await row.boundingBox()) ?? assert.fail('row box');
  await Promise.all([
    page.waitForURL(/\/en\/agents\/reem-al-harbi\/$/),
    row.click({ position: { x: 20, y: box.height / 2 } }),
  ]);
  assert.equal((await page.locator('h1').innerText()).trim(), 'Reem Al-Harbi');
  assert.equal(await page.locator('.site-nav a[aria-current="page"]').getAttribute('href'), '/en/agents/');
  await page.goto(`${base}/ar/agents/`, { waitUntil: 'networkidle' });
  await Promise.all([
    page.waitForURL(/\/ar\/agents\/omar-bakr\/$/),
    page.locator('.cp-member__link', { hasText: 'عمر بكر' }).click(),
  ]);
  assert.equal(await page.locator('h1 bdi').innerText(), 'عمر بكر');
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
});

await step(
  'an agent page shows the adviser’s details, figures, listings and neighbourhoods, all images loaded',
  async () => {
    for (const lang of ['en', 'ar']) {
      await page.goto(`${base}/${lang}/agents/faisal-al-otaibi/`, { waitUntil: 'networkidle' });
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 40));
        }
      });
      await page.waitForLoadState('networkidle');
      // Every image address answers; every image a visitor can see has decoded (lazy ones offscreen may wait).
      const srcs = await page
        .locator('img')
        .evaluateAll((imgs) => [...new Set(imgs.map((img) => img.currentSrc || img.src))]);
      const broken = [];
      for (const src of srcs) if (!(await page.request.get(src)).ok()) broken.push(src);
      broken.push(
        ...(await page
          .locator('main img')
          .evaluateAll((imgs) =>
            imgs
              .filter((img) => img.checkVisibility() && (!img.complete || img.naturalWidth === 0))
              .map((img) => img.currentSrc || img.src),
          )),
      );
      assert.deepEqual(broken, [], `${lang}: every image loads`);
      assert.equal(
        await page.locator('.cp-agent__media img').evaluate((el) => getComputedStyle(el).objectFit),
        'cover',
      );
      assert.equal(await page.locator('.cp-agent__stat').count(), 4, `${lang}: four figures`);
      assert.match(
        await page
          .locator('.cp-agent__stat dd')
          .first()
          .evaluate((el) => getComputedStyle(el).fontVariantNumeric),
        /tabular-nums/,
      );
      assert.equal(await page.locator('.cp-badge--licence').isVisible(), true, `${lang}: licence badge`);
      assert.equal((await page.locator('.cp-agent-listings .c-card, .cp-agent-listings li').count()) > 0, true);
      assert.equal(await page.locator('.cp-agent-areas .cp-district').count(), 3, `${lang}: three neighbourhoods`);
      const area = await page.locator('.cp-agent-areas a').first().getAttribute('href');
      assert.match(area, new RegExp(`^/${lang}/properties/\\?q=`));
    }
    // A listing card opens the listing; a neighbourhood card opens the listings there.
    await page.goto(`${base}/en/agents/faisal-al-otaibi/`, { waitUntil: 'networkidle' });
    await Promise.all([
      page.waitForURL(/\/en\/properties\/villa-hittin\/$/),
      page.locator('.cp-agent-listings a[href="/en/properties/villa-hittin/"]').first().click(),
    ]);
    await page.goto(`${base}/en/agents/faisal-al-otaibi/`, { waitUntil: 'networkidle' });
    await Promise.all([
      page.waitForURL(/\/en\/properties\/\?q=Hittin$/),
      page.locator('.cp-agent-areas a').first().click(),
    ]);
    assert.equal((await visibleItems()).length > 0, true, 'the neighbourhood shows its homes');
  },
);

await step('the agent page’s form sends the lead with the agent, addressed to them', async () => {
  await page.goto(`${base}/en/agents/noura-al-dossary/`, { waitUntil: 'networkidle' });
  const form = page.locator('.cp-agent-contact form');
  assert.match(await page.locator('.cp-agent-contact__to').innerText(), /To\s+Noura Al-Dossary/);
  leads.length = 0;
  await form.locator('[name="name"]').fill('Agent QA');
  await form.locator('[name="phone"]').fill('+966500000003');
  await form.locator('[name="message"]').fill('Is the penthouse still available?');
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(800);
  assert.equal(leads.length, 1, 'one lead');
  assert.equal(leads[0].form, 'agent');
  assert.equal(leads[0].fields.agent, 'noura-al-dossary');
  const wa = await page.locator('.cp-agent__actions a[href^="https://wa.me/"]').getAttribute('href');
  assert.match(wa, /^https:\/\/wa\.me\/966500000004\?text=/);
});

await step('on a phone the floating WhatsApp button never covers the agent form’s button', async () => {
  for (const lang of ['en', 'ar']) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 740 } });
    const p = await ctx.newPage();
    await p.goto(`${base}/${lang}/agents/reem-al-harbi/`, { waitUntil: 'networkidle' });
    const submit = p.locator('.cp-agent-contact button[type="submit"]');
    for (const where of ['center', 'end']) {
      await submit.evaluate((el, block) => el.scrollIntoView({ block }), where);
      await p.waitForTimeout(300);
      const [a, b] = [await submit.boundingBox(), await p.locator('.fab-whatsapp').boundingBox()];
      const overlap =
        a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      assert.equal(Boolean(overlap), false, `${lang} (${where}): the WhatsApp button covers the form's button`);
    }
    await ctx.close();
  }
});

await step('no sideways scrolling on phones, tablets and desktops, in both languages', async () => {
  for (const width of [375, 430, 768, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: 860 } });
    const p = await ctx.newPage();
    for (const lang of ['ar', 'en']) {
      for (const path of [
        '',
        'properties/',
        'properties/villa-hittin/',
        'about/',
        'contact/',
        'agents/',
        'agents/omar-bakr/',
      ]) {
        await p.goto(`${base}/${lang}/${path}`, { waitUntil: 'networkidle' });
        const over = await p.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        assert.equal(over, 0, `${width}px /${lang}/${path} scrolls sideways by ${over}px`);
      }
    }
    // The phone menu opens as a drawer and closes again.
    if (width < 1000) {
      await p.goto(`${base}/ar/`, { waitUntil: 'networkidle' });
      await p.locator('[data-nav-toggle]').click();
      await p.waitForTimeout(500);
      assert.equal(await p.locator('#site-nav').isVisible(), true, `${width}px drawer opens`);
      await p.keyboard.press('Escape');
      assert.equal(await p.getAttribute('[data-nav-toggle]', 'aria-expanded'), 'false');
    }
    await ctx.close();
  }
});

assert.deepEqual(errors, [], 'no page errors');
await browser.close();
console.log('\nAll Copper checks passed.');
