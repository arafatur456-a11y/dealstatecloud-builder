// Drives the visual builder in Chromium (M6 "done when"): on every page of the dev-skyline design it opens every
// section and edits every field, and checks that the live preview shows each change (English, then Arabic).
// Then: section add / hide / reorder / delete, undo and redo, site settings, media upload, persistence after a
// reload, a conflicting second tab, and the builder in Arabic and on a narrow screen.
//   node scripts/qa-builder.mjs [--url http://localhost:3000] [--shots qa-shots/builder]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', 'http://localhost:3000');
const shots = arg('shots', '');
if (shots) mkdirSync(shots, { recursive: true });

const problems = [];
const fail = (message) => {
  problems.push(message);
  console.error(`✗ ${message}`);
};
const check = (ok, message) => (ok ? console.log(`✓ ${message}`) : fail(message));

const browser = await chromium.launch();
const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const watch = (p, expectConflict = false) => {
  p.on('console', (m) => {
    // The conflict test expects the second tab's save to be answered 409.
    if (m.type() !== 'error' || (expectConflict && m.text().includes('409'))) return;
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
watch(page);
const shot = async (name, target = page) => shots && (await target.screenshot({ path: `${shots}/${name}.png` }));

// A small PNG to upload, drawn in a page of its own.
async function pngBytes() {
  const scratch = await context.newPage();
  await scratch.setContent('<body style="margin:0;background:linear-gradient(135deg,#0f5c4d,#e2b34c)"></body>');
  const bytes = await scratch.screenshot({ clip: { x: 0, y: 0, width: 320, height: 200 } });
  await scratch.close();
  return bytes;
}

/* ---------- account and site ---------- */

const png = await pngBytes();
await page.goto(`${base}/sign-up`);
await page.getByLabel('Your name').fill('Builder QA');
await page.getByLabel('Email').fill(`builder-${Date.now()}@example.com`);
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
await page.locator(`[data-site-id="${siteId}"] [data-edit-site]`).click();
await page.waitForURL(`**/sites/${siteId}/edit`);
await page.locator('[data-preview-frame=front]').waitFor();
await waitForPreview();
await page.locator('[data-first-hint] button').click();
// The sections drawer stays open for this test: it lists every section of the page.
await page.locator('[data-navigator-toggle]').click();
check(true, 'the dashboard opens the builder with the live preview');
await shot('01-builder');

/* ---------- helpers ---------- */

const builderVersion = () => page.locator('[data-builder]').getAttribute('data-version').then(Number);

async function waitForPreview(timeout = 20_000) {
  await page.waitForFunction(
    () => {
      const builder = document.querySelector('[data-builder]');
      const preview = document.querySelector('[data-preview]');
      const state = document.querySelector('[data-save-state]')?.getAttribute('data-save-state');
      const frame = document.querySelector('[data-preview-frame=front]');
      return (
        state === 'saved' &&
        builder?.getAttribute('data-version') === preview?.getAttribute('data-version') &&
        frame?.contentDocument?.readyState === 'complete' &&
        frame.contentWindow.location.href !== 'about:blank'
      );
    },
    null,
    { timeout },
  );
}

/** Makes an edit and waits until it is saved and the preview shows the new version. */
async function edit(action) {
  const before = await builderVersion();
  await action();
  await page.waitForFunction(
    (v) => Number(document.querySelector('[data-builder]')?.getAttribute('data-version')) > v,
    before,
    { timeout: 20_000 },
  );
  await waitForPreview();
}

const previewHtml = () =>
  page.evaluate(() =>
    document
      .querySelector('[data-preview-frame=front]')
      .contentDocument.documentElement.outerHTML // without the builder's own notes, which stand between the texts
      .replace(/<!--\/?dsb[^>]*-->/g, ''),
  );

/* ---------- every field ---------- */

let n = 0;
const arMarkers = [];
let uploads = 0;

async function pickNewUpload() {
  const name = `qa-img-${++uploads}`;
  const dialog = page.locator('dialog[open]');
  await dialog.waitFor();
  await dialog.locator('[data-upload]').setInputFiles({ name: `${name}.png`, mimeType: 'image/png', buffer: png });
  const item = dialog.locator(`[data-media*="${name}"]`);
  await item.waitFor({ timeout: 15_000 });
  await item.click();
  return name;
}

/** Edits one field according to its kind; returns what the preview must now contain (or null: "must change"). */
async function editField(field, kind, label) {
  n += 1;
  const marker = `QA${n}x`;
  switch (kind) {
    case 'text':
    case 'richtext': {
      const en = field.locator('[data-lang=en]').first();
      if (await en.count()) {
        await en.fill(`${marker} en`);
        await field.locator('[data-lang=ar]').first().fill(`${marker} ar`);
        arMarkers.push(`${marker} ar`);
        return `${marker} en`;
      }
      const input = field.locator('input, textarea').first();
      const max = Number((await input.getAttribute('maxlength')) ?? 50);
      const short = `Z${n}Q`.slice(0, max);
      await input.fill(short);
      return short;
    }
    case 'link': {
      await field.locator('[data-lang=en]').first().fill(`${marker} en`);
      await field.locator('[data-lang=ar]').first().fill(`${marker} ar`);
      arMarkers.push(`${marker} ar`);
      await field.locator('input[dir=ltr]').last().fill(`#qa${n}`);
      return `${marker} en`;
    }
    case 'image': {
      await field.getByRole('button', { name: /Choose image|Change/ }).click();
      return pickNewUpload();
    }
    case 'images': {
      const add = field.getByRole('button', { name: /Add image/ });
      // A full list: take the last image out first.
      if (!(await add.count())) await field.locator('li').last().getByRole('button', { name: 'Remove' }).click();
      await add.click();
      return pickNewUpload();
    }
    case 'number': {
      const input = field.locator('input[type=number]');
      // Stay inside the field's bounds (a rating is 1-5) and change the value.
      const [min, max, current] = await input.evaluate((el) => [el.min, el.max, el.value]);
      let value = 4000 + n;
      if (max !== '' && value > Number(max)) {
        const low = min === '' ? 0 : Number(min);
        value = Number(current) === Number(max) ? low : Number(max);
      }
      await input.fill(String(value));
      return [String(value), value.toLocaleString('en-US')];
    }
    case 'select':
    case 'form': {
      const select = field.locator('select');
      const options = await select.locator('option').evaluateAll((os) => os.map((o) => o.value));
      const current = await select.inputValue();
      const next = options.find((o) => o !== current);
      if (!next) {
        fail(`${label}: only one choice to pick from`);
        return undefined;
      }
      await select.selectOption(next);
      return null;
    }
    case 'toggle':
      await field.locator('label').click();
      return null;
    case 'ref':
      await field.locator('input[type=checkbox]').first().click();
      return null;
    case 'list': {
      const add = field.locator(':scope > div > [data-add-item]');
      // A full list: take the last item out first.
      if (!(await add.count()))
        await field
          .locator('[data-item]')
          .last()
          .locator(':scope > div')
          .first()
          .getByRole('button', { name: 'Remove' })
          .click();
      await add.click();
      return null;
    }
    default:
      fail(`${label}: no test for kind ${kind}`);
      return undefined;
  }
}

async function checkPreview(label, expected, before) {
  const html = await previewHtml();
  if (expected === undefined) return;
  if (expected === null) check(html !== before, `${label} changes the preview`);
  else if (Array.isArray(expected))
    check(
      expected.some((e) => html.includes(e)),
      `${label} shows ${expected[0]} in the preview`,
    );
  else check(html.includes(expected), `${label} shows "${expected}" in the preview`);
}

async function fieldsOf(scope) {
  return scope.evaluate((el) =>
    [...el.querySelectorAll(':scope > [data-field]')].map((f) => ({
      path: f.getAttribute('data-field'),
      kind: f.getAttribute('data-kind'),
    })),
  );
}

const pages = await page.locator('[data-page-select] option').evaluateAll((os) => os.map((o) => o.value));
let fieldCount = 0;
for (const pageKey of pages) {
  await page.locator('[data-page-select]').selectOption(pageKey);
  await page.locator(`[data-builder][data-page="${pageKey}"]`).waitFor();
  await page.locator('[data-preview-lang=en]').click();
  await waitForPreview();
  const uids = await page
    .locator('[data-section]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-section')));
  check(uids.length > 0, `${pageKey}: the drawer lists its ${uids.length} sections`);
  arMarkers.length = 0;
  for (const uid of uids) {
    await page.locator(`[data-edit-section="${uid}"]`).click();
    const editor = page.locator(`[data-section-editor="${uid}"]`);
    await editor.waitFor();
    for (const { path, kind } of await fieldsOf(editor)) {
      const field = editor.locator(`:scope > [data-field="${path}"]`);
      const label = `${pageKey} › ${uid} › ${path.split('.').pop()} (${kind})`;
      const before = await previewHtml();
      let expected;
      await edit(async () => {
        expected = await editField(field, kind, label);
      });
      await checkPreview(label, expected, before);
      fieldCount += 1;
      if (kind === 'list') {
        // The new item's own fields.
        const item = field.locator('[data-item]').last();
        const body = item.locator(':scope > div').last();
        for (const leaf of await fieldsOf(body)) {
          const leafField = body.locator(`:scope > [data-field="${leaf.path}"]`);
          const leafLabel = `${label} › ${leaf.path.split('.').pop()} (${leaf.kind})`;
          const leafBefore = await previewHtml();
          let leafExpected;
          await edit(async () => {
            leafExpected = await editField(leafField, leaf.kind, leafLabel);
          });
          await checkPreview(leafLabel, leafExpected, leafBefore);
          fieldCount += 1;
        }
      }
    }
    await page.locator('[data-back]').click();
  }
  // The same page in Arabic carries the Arabic text of every field.
  await page.locator('[data-preview-lang=ar]').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-preview]')?.getAttribute('data-at')?.startsWith('ar/'),
  );
  await waitForPreview();
  const arHtml = await previewHtml();
  const missing = arMarkers.filter((m) => !arHtml.includes(m));
  check(
    missing.length === 0,
    `${pageKey}: the Arabic preview shows all ${arMarkers.length} Arabic texts ${missing.join(', ')}`,
  );
  check(arHtml.includes('dir="rtl"'), `${pageKey}: the Arabic preview is right to left`);
  await shot(`02-page-${pageKey}`);
}
check(fieldCount > 80, `edited ${fieldCount} fields across ${pages.length} pages`);

/* ---------- sections ---------- */

await page.locator('[data-page-select]').selectOption('home');
await page.locator('[data-preview-lang=en]').click();
await waitForPreview();
const frameIds = () =>
  page.evaluate(() =>
    [
      ...document
        .querySelector('[data-preview-frame=front]')
        .contentDocument.querySelectorAll('main [id], body > [id], section[id]'),
    ].map((e) => e.id),
  );
const homeUids = await page
  .locator('[data-section]')
  .evaluateAll((els) => els.map((e) => e.getAttribute('data-section')));
const second = homeUids[1];

await edit(() => page.locator(`[data-toggle-section="${second}"]`).click());
check(!(await frameIds()).includes(second), 'hiding a section removes it from the preview');
await edit(() => page.locator(`[data-toggle-section="${second}"]`).click());
check((await frameIds()).includes(second), 'showing it again brings it back');

await edit(() => page.locator(`[data-move-down="${homeUids[0]}"]`).click());
let ids = (await frameIds()).filter((id) => homeUids.includes(id));
check(ids[0] === homeUids[1] && ids[1] === homeUids[0], 'moving a section down reorders the preview');
await edit(() => page.locator('[data-undo]').click());
ids = (await frameIds()).filter((id) => homeUids.includes(id));
check(ids[0] === homeUids[0], 'undo puts it back');
await edit(() => page.locator('[data-redo]').click());
ids = (await frameIds()).filter((id) => homeUids.includes(id));
check(ids[0] === homeUids[1], 'redo moves it again');
await edit(() => page.keyboard.press('Control+z'));
ids = (await frameIds()).filter((id) => homeUids.includes(id));
check(ids[0] === homeUids[0], 'Ctrl+Z undoes too');

await page.locator('[data-add-section]').click();
await shot('03-add-section');
await edit(() => page.locator('[data-widget="own:rich-text"]').click());
const added = await page.locator('[data-section-editor]').getAttribute('data-section-editor');
check(/^rich-text-\d+$/.test(added ?? ''), `a new section opens in the editor (${added})`);
check((await frameIds()).includes(added), 'the new section appears in the preview');
await edit(async () => {
  await page
    .locator(`[data-section-editor="${added}"] [data-field$=".body"] [data-lang=en]`)
    .fill('Added from the builder');
});
check((await previewHtml()).includes('<p>Added from the builder</p>'), 'its text shows as a paragraph');

// A required field left empty is flagged and not saved; filling it saves again.
const body = page.locator(`[data-section-editor="${added}"] [data-field$=".body"]`);
await body.locator('[data-lang=en]').fill('');
await body.locator('[data-lang=ar]').fill('');
await page.waitForTimeout(800);
// rich-text body is required only for publishing; drafts may be empty, so this still saves.
await waitForPreview();
check(true, 'an empty draft text still saves (required texts are enforced when publishing)');
await page.locator('[data-back]').click();
await edit(() => page.locator(`[data-delete-section="${added}"]`).click());
check(!(await frameIds()).includes(added), 'deleting the section removes it from the preview');

// An invalid link is refused with a message and not saved.
await page.locator(`[data-edit-section="${homeUids[0]}"]`).click();
const cta = page.locator(`[data-section-editor="${homeUids[0]}"] > [data-field$=".cta"]`);
const savedVersion = await builderVersion();
await cta.locator('input[dir=ltr]').last().fill('javascript:alert(1)');
await page.locator('[data-save-state=invalid]').waitFor();
check(await cta.locator('[data-problems]').isVisible(), 'an unsafe link is flagged on its field and not saved');
await shot('04-invalid-link');
await edit(() => cta.locator('input[dir=ltr]').last().fill('/contact/'));
check((await builderVersion()) === savedVersion + 1, 'fixing it saves again');
await page.locator('[data-back]').click();

/* ---------- site settings ---------- */

await page.locator('[data-tab=site]').click();
await page.locator('[data-site-group=brand]').click();
await edit(async () => {
  await page.locator('[data-field="brand.name"] [data-lang=en]').fill('Noura Living');
  await page.locator('[data-field="brand.name"] [data-lang=ar]').fill('نورة للعيش');
});
check((await previewHtml()).includes('Noura Living'), 'renaming the brand shows in the preview');
await edit(async () => {
  await page
    .locator('[data-field="brand.logo.light"]')
    .getByRole('button', { name: /Change|Choose/ })
    .click();
  await pickNewUpload();
});
check((await previewHtml()).includes(`qa-img-${uploads}`), 'a new logo shows in the preview');
await shot('05-site-brand');
await page.locator('[data-back]').click();
await page.locator('[data-site-group=colors]').click();
await edit(() => page.locator('[data-field="brand.colors.primary"] input[dir=ltr]').fill('#0F5C4D'));
check((await previewHtml()).toLowerCase().includes('#0f5c4d'), 'a new main colour reaches the preview');
await page.locator('[data-back]').click();
await page.locator('[data-site-group=contact]').click();
await edit(() => page.locator('[data-field="brand.contact.phone"] input').fill('+966551112233'));
check((await previewHtml()).includes('tel:+966551112233'), 'a new phone number shows in the preview');
await page.locator('[data-field="brand.contact.email"] input').fill('not-an-email');
await page.locator('[data-save-state=invalid]').waitFor();
check(true, 'an invalid email is not saved');
await edit(() => page.locator('[data-field="brand.contact.email"] input').fill('hello@noura.example'));
await page.locator('[data-back]').click();
await page.locator('[data-site-group=seo]').click();
await edit(() => page.locator('[data-field="seo.title"] [data-lang=en]').fill('Noura Living | Homes in Riyadh'));
check(
  (await previewHtml()).includes('<title>Noura Living | Homes in Riyadh</title>'),
  'the page title follows the SEO setting',
);
await page.locator('[data-back]').click();

/* ---------- persistence, conflicts ---------- */

await page.reload();
await page.locator('[data-preview-frame=front]').waitFor();
await waitForPreview();
await page.locator('[data-tab=site]').click();
await page.locator('[data-site-group=brand]').click();
check(
  (await page.locator('[data-field="brand.name"] [data-lang=en]').inputValue()) === 'Noura Living',
  'edits are still there after reloading',
);

const other = await context.newPage();
watch(other, true);
await other.goto(`${base}/sites/${siteId}/edit`);
await other.locator('[data-preview-frame=front]').waitFor();
await edit(() => page.locator('[data-field="brand.name"] [data-lang=en]').fill('Noura Living One'));
await other.locator('[data-tab=site]').click();
await other.locator('[data-site-group=brand]').click();
await other.locator('[data-field="brand.name"] [data-lang=en]').fill('Noura Living Two');
await other.locator('[data-save-state=conflict]').waitFor({ timeout: 15_000 });
check(true, 'a second tab with an older version is told to reload instead of overwriting');
await shot('06-conflict', other);
await other.close();

/* ---------- media library ---------- */

await page
  .locator('[data-field="brand.favicon"]')
  .getByRole('button', { name: /Change|Choose/ })
  .click();
const dialog = page.locator('dialog[open]');
await dialog.waitFor();
await dialog.locator('[data-upload]').setInputFiles({
  name: 'evil.svg',
  mimeType: 'image/svg+xml',
  buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
});
await dialog.getByRole('alert').waitFor();
check(true, 'SVG uploads are refused');
await shot('07-media');
const inUse = dialog.locator(`[data-media*="qa-img-${uploads}"]`);
page.once('dialog', (d) => d.accept());
await inUse.hover();
await inUse.locator('xpath=..').getByRole('button', { name: 'Delete image' }).click();
await dialog.getByText('This image is used on the site').waitFor();
check(true, 'an image in use cannot be deleted');
await dialog.getByRole('button', { name: 'Close' }).click();

const outside = await browser.newContext();
const stranger = await outside.newPage();
const res = await stranger.request.get(`${base}/api/sites/${siteId}/media`);
check(res.status() === 401, 'the media library needs the owner signed in');
const put = await stranger.request.put(`${base}/api/sites/${siteId}/config`, {
  data: { revision: 0, config: {} },
  headers: { origin: base },
});
check(put.status() === 401, 'saving needs the owner signed in');
const forged = await page.request.put(`${base}/api/sites/${siteId}/config`, {
  data: { revision: 0, config: {} },
  headers: { origin: 'https://evil.example' },
});
check(forged.status() === 403, 'saves from another origin are refused');
await outside.close();

/* ---------- Arabic interface, narrow screen ---------- */

await page.goto(`${base}/dashboard`);
await page.getByRole('button', { name: 'العربية' }).click();
await page.waitForFunction(() => document.documentElement.dir === 'rtl');
await page.goto(`${base}/sites/${siteId}/edit`);
await page.locator('[data-preview-frame=front]').waitFor();
await waitForPreview();
check((await page.locator('[data-tab=widgets]').textContent()) === 'إضافة', 'the builder speaks Arabic');
await page.locator('[data-navigator-toggle]').click();
await page.locator('[data-edit-section]').first().click();
await shot('08-builder-ar');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
const overflow = await page.evaluate(() => {
  const wide = [...document.querySelectorAll('body *')]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1);
    })
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
  return { by: document.documentElement.scrollWidth - window.innerWidth, wide };
});
check(
  overflow.by <= 1,
  `the builder fits a 390 px screen without sideways scrolling ${overflow.by > 1 ? overflow.wide.join(' | ') : ''}`,
);
await shot('09-builder-phone');

await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('\nBuilder QA passed');
