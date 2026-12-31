// Accessibility check of the platform's own screens with axe-core (WCAG 2.1 A and AA), in English and Arabic:
// home, sign-up, sign-in, every onboarding step, dashboard, builder, content manager (list and an editor) and
// publish. Each screen must have no violations. The published sites are checked by qa-site.mjs and Lighthouse.
//   node scripts/qa-a11y.mjs [--url http://localhost:3000] [--shots qa-shots/a11y]
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', 'http://localhost:3000');
const shots = arg('shots', '');
if (shots) mkdirSync(shots, { recursive: true });

const problems = [];
const browser = await chromium.launch();

async function audit(page, name) {
  await page.waitForLoadState('networkidle');
  // Let entrance transitions settle so colours are measured as people see them.
  await page.waitForTimeout(400);
  await page.evaluate(axeSource);
  const result = await page.evaluate(() =>
    // eslint-disable-next-line no-undef
    axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }),
  );
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  if (!result.violations.length) {
    console.log(`✓ ${name}: no violations (${result.passes.length} rules pass)`);
    return;
  }
  for (const v of result.violations) {
    const where = v.nodes
      .slice(0, 4)
      .map(
        (n) =>
          `${n.target.join(' ')}${n.failureSummary ? ` — ${n.failureSummary.split('\n').slice(1, 2).join('').trim()}` : ''}`,
      )
      .join('\n    ');
    const message = `${name}: ${v.id} (${v.impact}) ${v.help} ×${v.nodes.length}\n    ${where}`;
    problems.push(message);
    console.error(`✗ ${message}`);
  }
}

let session;
// Both languages at once, each in its own browser session.
await Promise.all(
  ['en', 'ar'].map(async (lang) => {
    const context = await browser.newContext({
      locale: lang === 'en' ? 'en-US' : 'ar-SA',
      viewport: { width: 1280, height: 900 },
    });
    await context.addCookies([{ name: 'dsb_lang', value: lang, url: base }]);
    const page = await context.newPage();
    const t = (en, ar) => (lang === 'en' ? en : ar);
    const next = () => page.getByRole('button', { name: t('Next', 'التالي'), exact: true }).click();

    await page.goto(`${base}/`);
    await audit(page, `${lang}-home`);
    for (const path of [
      '/products',
      '/products/erp',
      '/products/themes',
      '/templates',
      '/templates/dev-skyline',
      '/pricing',
    ]) {
      await page.goto(base + path);
      await audit(page, `${lang}-${path.slice(1).replaceAll('/', '-')}`);
    }
    await page.goto(`${base}/sign-in`);
    await audit(page, `${lang}-sign-in`);
    await page.goto(`${base}/sign-up`);
    await audit(page, `${lang}-sign-up`);

    // Errors shown on the form must be announced and tied to their fields too.
    await page.locator('input[type=password]').fill('short');
    await page.locator('form button.btn').click();
    await page.locator('.field-error, [role=alert]').first().waitFor();
    await audit(page, `${lang}-sign-up-errors`);

    // One account for both passes (sign-ups are rate limited per address): the Arabic pass reuses its session.
    if (!session) {
      await page.locator('input[name=name]').fill('Noura Al-Harbi');
      await page.locator('input[type=email]').fill(`a11y-${lang}-${Date.now()}@example.com`);
      await page.locator('input[type=password]').fill('correct horse battery');
      await page.locator('form button.btn').click();
      await page.waitForURL('**/onboarding');
      session = (await context.cookies()).find((c) => c.name === 'dsb_session');
    } else {
      await context.addCookies([session]);
      await page.goto(`${base}/onboarding`);
    }

    await audit(page, `${lang}-onboarding-1-category`);
    await page.locator('input[name=category][value=developer]').check({ force: true });
    await next();
    await page.locator('input[name=templateId][value=dev-skyline]').check({ force: true });
    await audit(page, `${lang}-onboarding-2-design`);
    await next();
    await audit(page, `${lang}-onboarding-3-brand`);
    await page.locator('#nameEn').fill('Aurum Developments');
    await page.locator('#nameAr').fill('أوروم للتطوير');
    await next();
    await audit(page, `${lang}-onboarding-4-contact`);
    await page.locator('#phone').fill('+966501234567');
    await page.locator('#email').fill('sales@aurum.example');
    await page.getByRole('button', { name: t('Create my website', 'أنشئ موقعي') }).click();
    await page.waitForURL(/\/dashboard/);
    await audit(page, `${lang}-dashboard`);

    const siteId = await page.evaluate(() => {
      return new URL(location.href).searchParams.get('created') ?? '';
    });
    if (!siteId) throw new Error('no site on the dashboard');

    await page.goto(`${base}/sites/${siteId}/edit`);
    await page.locator('iframe').first().waitFor();
    await audit(page, `${lang}-builder`);
    await page.locator('[data-navigator-toggle]').click();
    await audit(page, `${lang}-builder-sections`);
    // Open the first section, so its field editors (text, bilingual pairs, links, images, lists) are checked.
    await page.locator('[data-edit-section]').first().click();
    await page.locator('[data-section-editor] [data-field]').first().waitFor();
    await audit(page, `${lang}-builder-fields`);
    await page.locator('[data-inspector-tab=style]').click();
    for (const group of await page.locator('[data-style-group] summary').all()) await group.click();
    await audit(page, `${lang}-builder-style`);
    await page.locator('[data-inspector-tab=advanced]').click();
    await audit(page, `${lang}-builder-advanced`);
    await page.locator('[data-design-switcher]').click();
    await audit(page, `${lang}-builder-designs`);

    await page.goto(`${base}/sites/${siteId}/content`);
    await audit(page, `${lang}-content`);
    const editor = page.locator('button[data-item-key]').first();
    if (await editor.count()) {
      await editor.click();
      await page.waitForLoadState('networkidle');
      await audit(page, `${lang}-content-editor`);
    }

    await page.goto(`${base}/sites/${siteId}/publish`);
    await audit(page, `${lang}-publish`);

    await page.goto(`${base}/dashboard`);
    await audit(page, `${lang}-sites`);
    // This design starts with projects only: the listings screens need a listing.
    const added = await page.request.post(`${base}/api/sites/${siteId}/properties`, {
      headers: { Origin: base },
      data: {
        property: {
          slug: `a11y-villa-${lang}`,
          title: { en: 'Villa', ar: 'فيلا' },
          description: { en: 'A villa.', ar: 'فيلا.' },
          purpose: 'sale',
          price_sar: 1500000,
          rent_period: null,
          type: 'villa',
          status: 'available',
          city: { en: 'Riyadh', ar: 'الرياض' },
          district: { en: 'Al Narjis', ar: 'النرجس' },
          bedrooms: 4,
          bathrooms: 3,
          area_sqm: 300,
          features: [],
          gallery: [],
          floorplans: [],
          featured: false,
        },
      },
    });
    if (!added.ok()) throw new Error(`no listing: ${added.status()} ${await added.text()}`);
    await page.goto(`${base}/sites/${siteId}/dashboard/properties`);
    const listing = await page.locator('[data-row]').first().getAttribute('data-row');
    for (const screen of [
      '',
      '/properties',
      `/properties/${listing}`,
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
    ]) {
      await page.goto(`${base}/sites/${siteId}/dashboard${screen}`);
      await page.locator('[data-page]').waitFor();
      await audit(page, `${lang}-dashboard${screen.replace(/\W+/g, '-')}`);
    }
    await context.close();
  }),
);

await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('\nAccessibility QA passed');
