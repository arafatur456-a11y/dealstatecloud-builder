/**
 * Every field of a design, edited in Elementor (the theme's widgets, W4), on the test WordPress started with
 * WP_ELEMENTOR and WP_ADMIN_PASS (scripts/wordpress-test.sh):
 *
 *   node scripts/qa-elementor.mjs [http://127.0.0.1:8090] --design dev-skyline --password <admin password> [--shots dir]
 *
 * Imports the design's demo content, makes every page editable (Appearance → Site pages) and, page by page, in
 * the Elementor editor: gives every control of every DealState widget a new value through Elementor's own
 * commands (texts get markers such as "Q3f2e" in English and "Q3f2a" in Arabic, "①e" in short fields, list rows
 * included; numbers,
 * choices, switches, colours, images, galleries, items and forms change too), then checks that
 * - the preview shows the new texts as the editor types them (in the preview language, which is switched once),
 *   and the calculators that the editor redrew work again;
 * - after "Publish", the site's page shows them in English and Arabic, with the sections' new ids;
 * - the page's stored sections hold every value that was set.
 * Fails on PHP warnings, script errors or failed requests. Exits 1 on any failure.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:8090').replace(/\/$/, '');
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const design = option('design') ?? 'dev-skyline';
const password = option('password') ?? process.env.WP_ADMIN_PASS;
const shots = option('shots');
if (!password) throw new Error('--password or WP_ADMIN_PASS is needed');
if (shots) mkdirSync(shots, { recursive: true });

const root = resolve(import.meta.dirname, '..');
const wp = (...a) =>
  execFileSync(join(root, '.tmp/wordpress/wp'), a, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
const php = (code) => JSON.parse(wp('eval', code).split('\n').pop());

const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
  console.log(`${ok ? '✓' : '✗'} ${message}`);
};

// The design, its demo content, and its pages made editable (as "Make every page editable" does).
wp('theme', 'mod', 'set', 'dealstate_design', design);
wp('eval-file', 'wordpress/dealstate-theme/tests/content-roundtrip.php', design);
const pages = php(`
  foreach ( get_posts( array( 'post_type' => 'dsb_page', 'post_status' => 'any', 'posts_per_page' => -1, 'fields' => 'ids' ) ) as $id ) { wp_delete_post( $id, true ); }
  delete_metadata( 'user', 0, 'dsb_edit_lang', '', true );
  $out = array();
  foreach ( array_keys( DealState\\Site\\Pages::active() ) as $key ) {
    $sample = DealState\\Editor\\Elementor::sample_page( $key );
    $out[] = array( 'key' => $key, 'id' => DealState\\Site\\Pages::create( '${design}', $key ), 'path' => $sample['path'] );
  }
  echo wp_json_encode( $out );
`);
const main = php(`echo wp_json_encode( DealState\\Site\\Settings::main_lang() );`);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
// The editor reaches out to Elementor's and WordPress's services (templates, news); the test needs none of it.
const local = new URL(base).host;
await context.route(
  (url) => url.host !== local,
  (route) => route.fulfill({ status: 204, body: '' }),
);
const page = await context.newPage();
const problems = [];
// WordPress's login check in the editor throws on its own when the editor frame changes; it is not the theme's.
page.on('pageerror', (err) => !/wp-auth-check/.test(err.stack ?? '') && problems.push(`pageerror: ${err.message}`));
page.on('response', (res) => res.status() >= 500 && problems.push(`HTTP ${res.status()}: ${res.url()}`));

// An image for the image and gallery fields: a picture of the login page, put in the media library.
await page.goto(`${base}/wp-login.php`);
const folder = mkdtempSync(join(tmpdir(), 'dsb-elementor-'));
const png = join(folder, 'dsb-test-image.png');
writeFileSync(png, await page.screenshot({ clip: { x: 0, y: 0, width: 640, height: 400 } }));
const image = php(`
  $id = (int) WP_CLI::runcommand( 'media import ${png} --porcelain', array( 'return' => true ) );
  echo wp_json_encode( array( 'id' => $id, 'url' => wp_get_attachment_url( $id ) ) );
`);

await page.fill('#user_login', 'admin');
await page.fill('#user_pass', password);
await Promise.all([page.waitForURL(/wp-admin/), page.click('#wp-submit')]);

// The Site pages screen lists every page as edited.
await page.goto(`${base}/wp-admin/themes.php?page=dealstate-pages`);
const rows = await page.locator('tr[data-page]').count();
check(
  rows === pages.length && (await page.getByRole('link', { name: 'Edit with Elementor' }).count()) === pages.length,
  `${design}: Site pages lists ${pages.length} pages, each with "Edit with Elementor"`,
);

const preview = () => page.frameLocator('#elementor-preview-iframe');
const openEditor = async (id) => {
  await page.goto(`${base}/wp-admin/post.php?post=${id}&action=elementor`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.$e && window.elementor?.documents?.getCurrent?.()?.container, null, {
    timeout: 120000,
  });
  await preview().locator('[data-widget_type^="dsb-"]').first().waitFor({ timeout: 60000 });
};

/**
 * In the editor: every DealState widget's content controls get new values (the function runs in the page).
 */
function editEverything({ image, tag }) {
  const widgets = [];
  const walk = (container) => {
    if ((container.model.get('widgetType') ?? '').startsWith('dsb-')) widgets.push(container);
    for (const child of container.children ?? []) walk(child);
  };
  walk(window.elementor.documents.getCurrent().container);
  const expected = [];
  let short = 0;
  const valueFor = (name, control, current, marker, controls) => {
    switch (control.type) {
      case 'text':
      case 'textarea':
        if (name.endsWith('__href')) return `/m-${marker.toLowerCase()}`;
        if (name.endsWith('__filter')) return 'status=available';
        // A text the field allows (dsb_max, the manifest's length): short fields get a one-character marker.
        if (control.dsb_max && marker.length + 1 > control.dsb_max) {
          short += 1;
          return `${String.fromCodePoint(0x2460 + short)}${name.endsWith('__ar') ? 'a' : 'e'}`.slice(-control.dsb_max);
        }
        return `${marker}${name.endsWith('__ar') ? 'a' : 'e'}`;
      case 'number': {
        if (name.endsWith('__limit')) return Math.min(2, control.max || 2);
        const min = control.min ?? 0;
        const max = control.max ?? min + 1000;
        let value = Math.min(max, min + 3);
        if (Number(current) === value) value = Math.max(min, value - 1);
        return value;
      }
      case 'select': {
        const keys = Object.keys(control.options).filter((key) => key !== '' && key !== current);
        return keys[keys.length - 1] ?? current;
      }
      case 'select2':
        // A field that shows one item takes one.
        return Object.keys(control.options).slice(
          0,
          Math.min(2, controls[name.replace(/__ids$/, '__limit')]?.max || 2),
        );
      case 'switcher':
        return current === 'yes' ? '' : 'yes';
      case 'color':
        return '#123456';
      case 'media':
        return { id: image.id, url: image.url };
      case 'gallery':
        return [{ id: image.id, url: image.url }];
      default:
        return undefined;
    }
  };
  const fill = (container, controls, current, prefix, path) => {
    const settings = {};
    let n = 0;
    for (const [name, control] of Object.entries(controls)) {
      if (control.section && control.section !== 'dsb_content') continue;
      if (['section', 'raw_html', 'repeater', 'tab', 'tabs'].includes(control.type) || name.startsWith('_')) continue;
      n += 1;
      const value = valueFor(name, control, current[name], `${prefix}f${n}`, controls);
      if (value === undefined) continue;
      settings[name] = value;
      expected.push({ path: `${path}${name}`, type: control.type, value });
    }
    window.$e.run('document/elements/settings', { container, settings, options: { external: true } });
  };
  widgets.forEach((container, index) => {
    const controls = container.settings.controls;
    const prefix = `${tag}${index + 1}`;
    fill(container, controls, container.settings.attributes, prefix, `${index}.`);
    for (const [name, control] of Object.entries(controls)) {
      if (control.type !== 'repeater' || control.section !== 'dsb_content') continue;
      let rows = container.repeaters[name].children;
      if (!rows.length) {
        window.$e.run('document/repeater/insert', { container, name, model: {} });
        rows = container.repeaters[name].children;
      }
      rows.forEach((row, r) => {
        const inner = Object.fromEntries(
          control.fields.map ? control.fields.map((f) => [f.name, f]) : Object.entries(control.fields),
        );
        fill(row, inner, row.settings.attributes, `${prefix}r${r + 1}`, `${index}.${name}.${r}.`);
      });
    }
    window.$e.run('document/elements/settings', {
      container,
      settings: { dsb_uid: `sec-${prefix.toLowerCase()}` },
      options: { external: true },
    });
  });
  return { expected, widgets: widgets.map((w) => w.model.get('widgetType')) };
}

let total = 0;
for (const [index, target] of pages.entries()) {
  await openEditor(target.id);
  const tag = `Q${index + 1}`;
  const { expected, widgets } = await page.evaluate(editEverything, { image, tag });
  total += expected.length;
  const texts = expected
    .filter((e) => (e.type === 'text' || e.type === 'textarea') && !/__(href|filter)$/.test(e.path))
    .map((e) => e.value);
  // The preview redraws each widget as it changes; the texts in the preview language show.
  const lang =
    index === 0 ? main : await page.evaluate(() => window.elementor.settings.page.model.get('dsb_preview_lang'));
  const shown = (l) => texts.filter((t) => t.endsWith(l === 'ar' ? 'a' : 'e'));
  const waitPreview = async (l) => {
    const want = shown(l);
    const deadline = Date.now() + 60000;
    let missing = want;
    while (Date.now() < deadline) {
      const html = await preview().locator('body').innerHTML();
      missing = want.filter((t) => !html.includes(t));
      if (!missing.length) break;
      await page.waitForTimeout(1000);
    }
    return missing;
  };
  let missing = await waitPreview(lang);
  check(
    !missing.length,
    `${design} ${target.key}: ${widgets.length} widgets, ${expected.length} fields set; the preview shows the ${shown(lang).length} ${lang} texts${missing.length ? ` (missing ${missing.slice(0, 8).join(', ')})` : ''}`,
  );
  // Widgets the editor drew again start their scripts (window.dsb.refresh): the calculators fill in their figures.
  // The refresh comes just after the redraw, so poll for up to 10 s rather than read once.
  const readLive = () =>
    preview()
      .locator('body')
      .evaluate((body) => [
        ...[...body.querySelectorAll('[data-payment-plan]')].map((el) =>
          /\d/.test(el.querySelector('[data-out="total"]')?.textContent ?? ''),
        ),
        ...[...body.querySelectorAll('[data-mortgage]')].map((el) =>
          [...el.querySelectorAll('[data-out]')].some((o) => /\d/.test(o.textContent ?? '')),
        ),
      ]);
  let live = await readLive();
  for (let i = 0; i < 20 && !live.every(Boolean); i += 1) {
    await page.waitForTimeout(500);
    live = await readLive();
  }
  if (live.length) {
    check(
      live.every(Boolean),
      `${design} ${target.key}: ${live.length} calculator(s) work again after the editor redrew them`,
    );
  }
  if (index === 0) {
    // The preview language, from the page settings: the preview reloads in the other language.
    const other = lang === 'ar' ? 'en' : 'ar';
    await page.evaluate((l) => window.elementor.settings.page.model.set('dsb_preview_lang', l), other);
    await page.waitForTimeout(1500);
    missing = await waitPreview(other);
    const dir = await preview().locator('html').getAttribute('dir');
    check(
      !missing.length && dir === (other === 'ar' ? 'rtl' : 'ltr'),
      `${design} ${target.key}: switching the preview language to ${other} shows the ${other} texts (dir ${dir})${missing.length ? ` (missing ${missing.slice(0, 8).join(', ')})` : ''}`,
    );
  }
  if (shots) await page.screenshot({ path: join(shots, `${design}-${target.key}-editor.png`) });

  await page.evaluate(() => window.$e.run('document/save/publish'));
  await page.waitForFunction(
    () => !window.elementor.saver?.isSaving && !window.elementor.documents.getCurrent().editor.isChanged,
    null,
    { timeout: 60000 },
  );

  // The site's page, both languages.
  for (const l of ['en', 'ar']) {
    const url = `${base}/${l}/${target.path ? `${target.path}/` : ''}`;
    const res = await fetch(url);
    const html = await res.text();
    const want = texts.filter((t) => t.endsWith(l === 'ar' ? 'a' : 'e'));
    const gone = want.filter((t) => !html.includes(t));
    const ids = widgets.map((_, i) => `id="sec-${tag.toLowerCase()}${i + 1}"`).filter((id) => !html.includes(id));
    const warning = html.match(/(Warning|Notice|Deprecated|Fatal error)<\/b>: .{0,160}/);
    check(
      res.status === 200 && !gone.length && !ids.length && !warning,
      `${design} ${target.key} /${l}/${target.path}: ${want.length} texts and ${widgets.length} section ids on the site${gone.length ? ` (missing ${gone.slice(0, 8).join(', ')})` : ''}${ids.length ? ` (no ${ids.join(', ')})` : ''}${warning ? ` (${warning[0]})` : ''}`,
    );
  }

  // What was stored: every value set, as the section data has it.
  const stored = php(`echo get_post_meta( ${target.id}, '_dsb_sections', true );`);
  const wrong = [];
  for (const e of expected) {
    const [w, ...rest] = e.path.split('.');
    const section = stored[Number(w)];
    let name = rest.pop();
    let data = section?.data;
    if (rest.length) data = data?.[rest[0]]?.[Number(rest[1])];
    const lang = name.match(/__(en|ar)$/)?.[1];
    if (lang) name = name.slice(0, -4);
    let value;
    if (name.endsWith('__label')) value = data?.[name.slice(0, -7)]?.label;
    else if (name.endsWith('__href')) value = data?.[name.slice(0, -6)]?.href;
    else if (/__(ids|filter|sort|limit)$/.test(name)) {
      const [key, part] = name.split('__');
      value = data?.[key]?.[part];
    } else value = data?.[name];
    if (lang && value && typeof value === 'object') value = value[lang];
    const want =
      e.type === 'switcher'
        ? e.value === 'yes'
        : e.type === 'media'
          ? `wp:${image.id}`
          : e.type === 'gallery'
            ? [`wp:${image.id}`]
            : name.endsWith('__filter')
              ? { status: 'available' }
              : e.value;
    if (JSON.stringify(value) !== JSON.stringify(want))
      wrong.push(`${e.path}=${JSON.stringify(value)} (set ${JSON.stringify(want)})`);
  }
  check(
    !wrong.length,
    `${design} ${target.key}: the stored sections hold all ${expected.length} values${wrong.length ? ` — ${wrong.slice(0, 6).join('; ')}` : ''}`,
  );
}

check(
  !problems.length,
  `${design}: no script errors or failed requests${problems.length ? ` (${problems.slice(0, 5).join(' | ')})` : ''}`,
);
await browser.close();
console.log(`${failures.length ? '✗' : '✓'} ${design}: ${total} fields on ${pages.length} pages edited in Elementor`);
process.exit(failures.length ? 1 : 0);
