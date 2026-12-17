// Drives the projects and listings manager in Chromium (M7 "done when": edits show on the site and in the ERP
// property store). A new site is connected to the mock ERP; then every part of a project (overview, unit types,
// units one by one and in bulk, payment plans, construction updates, a PDF brochure, the masterplan) and a listing
// are edited, and each change is checked in the live preview and in the mock ERP's property store. Then: deletes,
// a conflicting second tab, the ERP sync controls, the scheduled job, access checks, Arabic and a narrow screen.
//   node scripts/qa-content.mjs [--url http://localhost:3000] [--erp http://127.0.0.1:4180] [--shots dir]
// Needs DATABASE_URL and DSB_ENCRYPTION_KEY (to read the new site's ERP key, as the M8 connection will), and
// CRON_SECRET as the platform has it. The platform must run with DSB_ERP_URL set to the mock ERP.
import { createDecipheriv } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', 'http://localhost:3000');
const erp = arg('erp', 'http://127.0.0.1:4180');
const shots = arg('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
for (const name of ['DATABASE_URL', 'DSB_ENCRYPTION_KEY', 'CRON_SECRET'])
  if (!process.env[name]) throw new Error(`${name} is not set`);

const problems = [];
const fail = (message) => {
  problems.push(message);
  console.error(`✗ ${message}`);
};
const check = (ok, message) => (ok ? console.log(`✓ ${message}`) : fail(message));

const browser = await chromium.launch();
const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const watch = (p, expected = []) => {
  p.on('console', (m) => {
    // Answers the test provokes on purpose (a conflict, invalid data) are logged by the browser as errors.
    if (m.type() !== 'error' || expected.some((code) => m.text().includes(String(code)))) return;
    fail(`console error on ${p.url()}: ${m.text()}`);
  });
  p.on('pageerror', (e) => fail(`page error on ${p.url()}: ${e.message}`));
  p.on(
    'requestfailed',
    (r) =>
      r.failure()?.errorText !== 'net::ERR_ABORTED' && fail(`request failed: ${r.url()} ${r.failure()?.errorText}`),
  );
  p.on('response', (r) => r.status() >= 500 && fail(`HTTP ${r.status()} ${r.url()}`));
};
watch(page, [422]);
const shot = async (name, target = page) => shots && (await target.screenshot({ path: `${shots}/${name}.png` }));

/* ---------- the mock ERP ---------- */

const erpState = async () => (await fetch(`${erp}/__mock/state`)).json();
let erpSiteId = '';
const storeOf = async () => (await erpState()).properties[erpSiteId] ?? [];

/** Waits until the ERP's copy of the site's properties passes the test. */
async function erpHas(test, message, timeout = 20_000) {
  const end = Date.now() + timeout;
  let store = [];
  while (Date.now() < end) {
    store = await storeOf();
    if (test(store)) return check(true, message);
    await new Promise((r) => setTimeout(r, 300));
  }
  fail(`${message} (ERP has ${store.length} properties)`);
}

function decrypt(sealed) {
  const [, iv, tag, data] = sealed.split('.');
  const key = Buffer.from(process.env.DSB_ENCRYPTION_KEY, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

/* ---------- account and site ---------- */

await page.goto(`${base}/sign-up`);
await page.getByLabel('Your name').fill('Content QA');
await page.getByLabel('Email').fill(`content-${Date.now()}@example.com`);
await page.getByLabel('Password').fill('correct horse battery');
await page.getByRole('button', { name: 'Create account', exact: true }).click();
await page.waitForURL('**/onboarding');
await page.getByText('Real estate developer').click();
await page.getByRole('button', { name: 'Next', exact: true }).click();
await page.getByRole('heading', { name: 'Choose a design' }).waitFor();
await page.getByText('Skyline', { exact: true }).click();
await page.getByRole('button', { name: 'Next', exact: true }).click();
await page.getByLabel('Name in English').fill('Noura Homes');
await page.getByLabel('Name in Arabic').fill('نورة هومز');
await page.getByRole('button', { name: 'Next', exact: true }).click();
await page.getByLabel('Mobile number').fill('0551234567');
await page.getByRole('button', { name: 'Create my website', exact: true }).click();
await page.waitForURL('**/dashboard?created=*');
const siteId = new URL(page.url()).searchParams.get('created');
await page.locator(`[data-site-id="${siteId}"] [data-manage-content]`).click();
await page.waitForURL(`**/sites/${siteId}/content`);
await page.locator('[data-manager]').waitFor();

const sync = page.locator('[data-erp-state]');
check(
  (await sync.getAttribute('data-erp-state')) === 'pending' && (await sync.getAttribute('data-erp-pending')) === '24',
  'a new site waits with its 24 starter units for the ERP',
);

// The ERP learns the site and its key (in production: the connection of M8).
const db = await mysql.createConnection(process.env.DATABASE_URL);
const [[row]] = await db.query('SELECT erp_site_id, secret_enc FROM sites WHERE id = ?', [siteId]);
await db.end();
erpSiteId = row.erp_site_id;
await fetch(`${erp}/__mock/sites`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ id: erpSiteId, secret: decrypt(row.secret_enc), name: 'Noura Homes' }),
});
await page.locator('[data-erp-send]').click();
await page.waitForFunction(
  () => document.querySelector('[data-erp-state]')?.getAttribute('data-erp-state') === 'synced',
);
await erpHas((s) => s.length === 24, '"Send now" delivers the 24 units to the ERP property store');
await shot('01-manager');

/* ---------- helpers ---------- */

const frameHtml = () =>
  page.evaluate(
    () => document.querySelector('[data-preview-frame=front]')?.contentDocument?.documentElement.outerHTML ?? '',
  );

/** Saves the open item and waits until the preview shows the saved version. */
async function save() {
  const before = Number(
    await page
      .locator('[data-preview]')
      .getAttribute('data-version')
      .catch(() => '0'),
  );
  await page.locator('[data-save]').click();
  await page.waitForFunction(
    () =>
      ['saved', 'invalid', 'error', 'conflict'].includes(
        document.querySelector('[data-save-state]')?.getAttribute('data-save-state'),
      ),
    null,
    { timeout: 20_000 },
  );
  const state = await page.locator('[data-save-state]').getAttribute('data-save-state');
  if (state !== 'saved') return state;
  if (await page.locator('[data-preview]').count()) {
    await page.waitForFunction(
      (v) => {
        const preview = document.querySelector('[data-preview]');
        const frame = document.querySelector('[data-preview-frame=front]');
        return (
          Number(preview?.getAttribute('data-version')) > v &&
          frame?.contentDocument?.readyState === 'complete' &&
          frame.contentWindow.location.href !== 'about:blank'
        );
      },
      before,
      { timeout: 20_000 },
    );
  }
  return state;
}

const field = (path) => page.locator(`[data-field="${path}"]`);
const tab = (id) => page.locator(`[data-project-tab=${id}]`).click();

/* ---------- a project ---------- */

await page.locator('[data-item-key="noor-heights"]').click();
await page.locator('[data-preview-frame=front]').waitFor();
await page.waitForFunction(() =>
  document
    .querySelector('[data-preview-frame=front]')
    ?.contentWindow?.location.pathname.includes('/projects/noor-heights/'),
);
check(true, 'a project opens with a preview of its page');

// Overview: names in both languages, summary, stage, price, amenities, unit types.
await field('name').locator('[data-lang=en]').fill('Noor Heights Park');
await field('name').locator('[data-lang=ar]').fill('حدائق مرتفعات النور');
await field('summary').locator('[data-lang=en]').fill('Townhouses and villas around a central park');
await field('status').locator('select').selectOption('under-construction');
await field('starting_price_sar').locator('input').fill('1250000');
await field('amenities').locator('input').fill('rooftop terrace');
await field('amenities').locator('input').press('Enter');
await field('unitTypes').locator('[data-add-item]').click();
const newType = field('unitTypes').locator('[data-item]').last();
await newType.locator('[data-field="unitTypes.5.id"] input').fill('penthouse');
await newType.locator('[data-field="unitTypes.5.label"] [data-lang=en]').fill('Sky penthouse');
await newType.locator('[data-field="unitTypes.5.label"] [data-lang=ar]').fill('بنتهاوس السماء');
await newType.locator('[data-field="unitTypes.5.bedrooms"] input').fill('4');
check((await save()) === 'saved', 'the overview saves');
let html = await frameHtml();
check(
  html.includes('Noor Heights Park') && html.includes('Townhouses and villas around a central park'),
  'the preview shows the new name and summary',
);
check(html.includes('Under construction'), 'the preview shows the new stage');
await erpHas(
  (s) =>
    s.filter((p) => p.property_title.startsWith('Noor Heights Park · حدائق مرتفعات النور – ')).length === 24 &&
    s.every((p) => p.status.includes('Under construction · تحت الإنشاء')),
  'the ERP has every unit with the new project name and stage',
);

// Units: one edit inline, one new unit, ten in bulk, a bulk status change and a delete.
await tab('units');
const t01 = page.locator('[data-unit="T-01"]');
await t01.locator('[data-cell=price]').fill('2600000');
await t01.locator('[data-cell=status]').selectOption('reserved');
await page.locator('[data-add-unit]').click();
await page.locator('[data-unit="A-205"] [data-cell=price]').fill('6100000');
await page.getByRole('button', { name: 'Add many' }).click();
await page.locator('[data-bulk=prefix]').fill('P-');
await page.locator('[data-bulk=count]').fill('10');
await page.locator('[data-bulk=type]').selectOption('penthouse');
await page.locator('[data-bulk=area_sqm]').fill('280');
await page.locator('[data-bulk=price_sar]').fill('4200000');
await page.locator('[data-bulk-create]').click();
check((await page.locator('[data-unit-summary]').textContent()).startsWith('35 units'), 'bulk add makes 35 units');
await page.locator('[data-unit="P-09"] input[type=checkbox]').check();
await page.locator('[data-unit="P-10"] input[type=checkbox]').check();
await page.locator('[data-bulk-status]').selectOption('sold');
await page.locator('[data-unit="T-02"]').getByRole('button', { name: 'Remove unit' }).click();
check((await save()) === 'saved', 'the units save');
check(
  (await page.locator('[data-unit="P-01"] [data-cell=erp]').textContent()) !== 'on save',
  'new units get their ERP ids when saved',
);
await erpHas((s) => {
  const t1 = s.find((p) => p.property_title.endsWith('– T-01'));
  const p9 = s.find((p) => p.property_title.endsWith('– P-09'));
  return (
    s.length === 34 &&
    t1?.price_sar === 2_600_000 &&
    t1.status.includes('Reserved') &&
    p9?.status.includes('Sold') &&
    p9.type === 'Sky penthouse · بنتهاوس السماء' &&
    p9.bedrooms === 4 &&
    !s.some((p) => p.property_title.endsWith('– T-02'))
  );
}, 'the ERP has the edited, added, sold and removed units');
html = await frameHtml();
check(html.includes('Sky penthouse') && html.includes('P-10'), 'the preview lists the new unit type and units');
await shot('02-units');

// Page through the units.
check((await page.locator('tbody tr').count()) === 34, 'all units fit on one page of 50');

// Payment plans: a wrong total is refused with the reason, then fixed.
await tab('plans');
await page.locator('[data-plan="0"] [data-percent]').first().fill('15');
check(
  (await page.locator('[data-plan="0"] [data-plan-total]').getAttribute('data-plan-total')) === '105',
  'the plan shows its running total',
);
check((await save()) === 'invalid', 'a plan that does not add up to 100% is not saved');
check((await page.locator('[data-plan="0"] [data-problems]').count()) > 0, 'the plan says what is wrong');
await page.locator('[data-plan="0"] [data-percent]').nth(1).fill('20');
await page.locator('[data-add-plan]').click();
await page.locator('[data-field="paymentPlans.2.name"] [data-lang=en]').fill('Cash 100');
check((await save()) === 'saved', 'the plans save once they add up');
html = await frameHtml();
check(
  html.includes('Cash 100') && html.includes('"percent":15'),
  'the preview has the new plan and the changed payment',
);

// Construction updates.
await tab('progress');
await page.locator('[data-field="progress"] [data-add-item]').click();
const update = page.locator('[data-field="progress"] [data-item]').last();
await update.locator('[data-field="progress.3.percent"] input').fill('71');
await update.locator('[data-field="progress.3.caption"] [data-lang=en]').fill('Facades going up on the park side');
await update.locator('[data-field="progress.3.caption"] [data-lang=ar]').fill('تركيب الواجهات على جهة الحديقة');
check((await save()) === 'saved', 'a construction update saves');
check((await frameHtml()).includes('Facades going up on the park side'), 'the preview shows the construction update');

// A brochure: a PDF uploaded through the library's PDF mode.
await tab('brochures');
await page.locator('[data-add-brochure]').click();
await page.locator('[data-field="brochures.1.label"] [data-lang=en]').fill('Price list');
await page.locator('[data-field="brochures.1.label"] [data-lang=ar]').fill('قائمة الأسعار');
await page.locator('[data-brochure="1"]').getByRole('button', { name: 'Choose PDF' }).first().click();
const pdf = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);
await page
  .locator('dialog[open] [data-upload]')
  .setInputFiles({ name: 'price-list.pdf', mimeType: 'application/pdf', buffer: pdf });
await page.locator('dialog[open] [data-media$="-price-list.pdf"]').click();
check(
  (await page.locator('[data-brochure="1"] [data-pdf]').first().getAttribute('data-pdf')).endsWith('-price-list.pdf'),
  'a PDF uploads and is chosen for the brochure',
);
check((await save()) === 'saved', 'the brochure saves');
check((await frameHtml()).includes('Price list'), 'the preview offers the new brochure');
const brochure = await page.locator('[data-brochure="1"] [data-pdf]').first().getAttribute('data-pdf');
const download = await page.request.get(`${base}/api/sites/${siteId}/media/${brochure}`);
check(
  download.status() === 200 &&
    download.headers()['content-type'] === 'application/pdf' &&
    download.headers()['content-disposition']?.startsWith('attachment'),
  'the PDF is served as a download, never shown on the platform',
);

// Masterplan: a zone drawn for a new unit by clicking its corners.
await tab('masterplan');
await page.locator('[data-zone-unit]').selectOption('P-01');
await page
  .locator('[data-masterplan] img')
  .evaluate((img) => img.complete || new Promise((resolve) => img.addEventListener('load', resolve)));
const canvas = page.locator('[data-zone-canvas]');
const box = await canvas.boundingBox();
for (const [x, y] of [
  [0.8, 0.8],
  [0.9, 0.8],
  [0.9, 0.9],
  [0.8, 0.9],
])
  await canvas.click({ position: { x: box.width * x, y: box.height * y } });
await page.locator('[data-zone-close]').click();
check((await page.locator('[data-zone="P-01"]').count()) === 1, 'a zone is drawn for a unit');
check((await save()) === 'saved', 'the masterplan saves');
check((await frameHtml()).includes('data-unit="P-01"'), 'the preview masterplan has the new zone');
await shot('03-masterplan');

// A new address: the preview follows, the builder's lists keep pointing to the project.
await tab('overview');
await page.locator('[data-slug]').fill('noor-heights-park');
check((await save()) === 'saved', 'the project address changes');
await page.waitForFunction(() =>
  document
    .querySelector('[data-preview-frame=front]')
    ?.contentWindow?.location.pathname.includes('/projects/noor-heights-park/'),
);
check(true, 'the preview moves to the new address');
const projectsPage = await page.request.get(`${base}/preview/${siteId}/en/projects/`);
check(
  (await projectsPage.text()).includes('/projects/noor-heights-park/'),
  'the projects page links to the new address',
);

/* ---------- a listing ---------- */

await page.locator('[data-list-tab=properties]').click();
await page.locator('[data-add=properties]').click();
await field('title').locator('[data-lang=en]').fill('Corner villa in Al Malqa');
await field('title').locator('[data-lang=ar]').fill('فيلا زاوية في الملقا');
await field('slug').locator('input').fill('malqa-corner-villa');
await field('price_sar').locator('input').fill('3200000');
await field('type').locator('select').selectOption('villa');
await field('district').locator('[data-lang=en]').fill('Al Malqa');
await field('district').locator('[data-lang=ar]').fill('الملقا');
await field('bedrooms').locator('input').fill('5');
await field('bathrooms').locator('input').fill('6');
await field('area_sqm').locator('input').fill('450');
await field('features').locator('input').fill('pool');
await field('features').locator('input').press('Enter');
await field('project').locator('select').selectOption('noor-heights-park');
check((await save()) === 'saved', 'a new listing saves');
const listingId = Number(await page.locator('[data-erp-id]').getAttribute('data-erp-id'));
check(listingId > 24, `the listing gets the next free ERP id (${listingId})`);
await erpHas(
  (s) =>
    s.some(
      (p) =>
        p.property_id === listingId &&
        p.type === 'Villa · فيلا' &&
        p.price_sar === 3_200_000 &&
        p.district === 'Al Malqa · الملقا' &&
        p.bedrooms === 5 &&
        p.features === 'pool',
    ),
  'the ERP has the listing with type, price, district, rooms and features',
);
await field('purpose').locator('select').selectOption('rent');
await field('price_sar').locator('input').fill('180000');
check((await save()) === 'saved', 'the listing changes to rent (with a yearly period)');
await erpHas(
  (s) =>
    s.some((p) => p.property_id === listingId && p.status.startsWith('For rent · للإيجار') && p.price_sar === 180_000),
  'the ERP sees the listing for rent',
);
await shot('04-listing');

/* ---------- a second tab saving first ---------- */

const other = await context.newPage();
watch(other);
await other.goto(`${base}/sites/${siteId}/content`);
await other.locator('[data-item-key="noor-heights-park"]').click();
await other.locator('[data-field="name"] [data-lang=en]').fill('Noor Heights Gardens');
await other.locator('[data-save]').click();
await other.waitForFunction(
  () => document.querySelector('[data-save-state]')?.getAttribute('data-save-state') === 'saved',
);
await page.locator('[data-list-tab=projects]').click();
await page.locator('[data-item-key="noor-heights-park"]').click();
await field('district').locator('[data-lang=en]').fill('Malqa');
page.removeAllListeners('console');
watch(page, [409, 422]);
check((await save()) === 'conflict', 'a save over a version changed in another tab is refused');
check(
  await page.getByRole('alert').getByText('changed in another tab').isVisible(),
  'the editor explains the conflict',
);
await other.close();
await page.reload();
await page.locator('[data-manager]').waitFor();

/* ---------- deletes ---------- */

page.once('dialog', (d) => d.accept());
await page.locator('[data-list-tab=properties]').click();
await page.locator(`[data-item-key="${listingId}"]`).click();
await page.locator('[data-delete]').click();
await page.locator(`[data-item-key="${listingId}"]`).waitFor({ state: 'detached' });
await erpHas((s) => !s.some((p) => p.property_id === listingId), 'a deleted listing leaves the ERP');

page.once('dialog', (d) => d.accept());
await page.locator('[data-list-tab=projects]').click();
await page.locator('[data-item-key="the-crest"]').click();
await page.locator('[data-delete]').click();
await page.locator('[data-item-key="the-crest"]').waitFor({ state: 'detached' });
check(
  !(await (await page.request.get(`${base}/preview/${siteId}/en/projects/`)).text()).includes('/projects/the-crest/'),
  'a deleted project leaves the site',
);

/* ---------- ERP controls, the scheduled job, access ---------- */

await page.evaluate(() => (window.confirm = () => true));
const pushes = (await erpState()).pushes.length;
const resent = page.waitForResponse((r) => r.url().endsWith('/erp-sync') && r.request().method() === 'POST');
await page.locator('[data-erp-resend]').click();
check((await (await resent).json()).state === 'synced', 'the ERP sync says "up to date" after sending');
check((await erpState()).pushes.length > pushes, '"Send all again" sends every record again');

const cronDenied = await page.request.get(`${base}/api/cron/erp-sync`);
const cron = await page.request.get(`${base}/api/cron/erp-sync`, {
  headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
});
check(cronDenied.status() === 401 && cron.status() === 200, 'the scheduled job runs only with the cron secret');

const stranger = await browser.newContext();
const anonymous = await stranger.request.put(`${base}/api/sites/${siteId}/projects/noor-heights-park`, {
  data: { etag: 'x', project: {} },
  headers: { Origin: base },
});
check(anonymous.status() === 401, 'saving needs a signed-in owner');
const forged = await page.request.post(`${base}/api/sites/${siteId}/properties`, {
  data: { property: {} },
  headers: { Origin: 'https://evil.example' },
});
check(forged.status() === 403, 'saves from another origin are refused');
await stranger.close();

/* ---------- Arabic, narrow screen ---------- */

await context.addCookies([{ name: 'dsb_lang', value: 'ar', url: base }]);
await page.reload();
await page.locator('[data-manager]').waitFor();
check((await page.locator('html').getAttribute('dir')) === 'rtl', 'the manager works in Arabic (right to left)');
await page.locator('[data-item-key="noor-heights-park"]').click();
check(await page.getByRole('button', { name: 'حفظ' }).isVisible(), 'the manager speaks Arabic');
await shot('05-arabic');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
const overflow = await page.evaluate(() => {
  const root = document.querySelector('[data-manager]');
  return root.scrollWidth - root.clientWidth;
});
check(overflow <= 1, `no sideways scrolling at 390 px (${overflow}px)`);
await shot('06-phone');

await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('\nContent manager QA passed');
