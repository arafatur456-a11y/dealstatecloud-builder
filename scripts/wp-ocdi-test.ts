/**
 * The four broker demos through the One Click Demo Import plugin's own panel (Appearance → Import Demo Data), in a
 * browser, on the test site scripts/wordpress-test.sh serves:
 *   npx tsx scripts/wp-ocdi-test.ts --password <admin password> [--shots dir] [design...]
 * Installs the plugin from wordpress.org if it is missing. Every packaged design must be offered with a picture and its filter
 * categories; importing one must end without errors and leave the same site as the theme's own importer: the
 * demo's listings, projects with units, agents, articles and pages once each, their pictures in the media library
 * and every page editable in Elementor. A second import adds nothing twice, and the site's own listing survives.
 * Replaces the demo content of the site it runs on.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const root = join(import.meta.dirname, '..');
const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(name);
  return at < 0 ? undefined : args.splice(at, 2)[1];
};
const password = option('--password');
const shots = option('--shots');
if (!password) throw new Error('usage: wp-ocdi-test.ts --password <admin password> [--shots dir] [design...]');
const all = [
  'agent-houzez-crm-blue',
  'agent-houzez-olive-editorial',
  'agent-houzez-sky-modern',
  'agent-houzez-amber-pro',
];
const designs = args.length ? args : all;
const wp = (...command: string[]) =>
  execFileSync(join(root, '.tmp/wordpress/wp'), command, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const BASE = wp('option', 'get', 'home');

let failed = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failed++;
  console[ok ? 'log' : 'error'](`  ${ok ? '✓' : '✗'} ${label}${!ok && detail ? `\n      ${detail}` : ''}`);
};

const PLUGIN = 'one-click-demo-import';
if (!wp('plugin', 'list', '--field=name').split('\n').includes(PLUGIN)) wp('plugin', 'install', PLUGIN);
wp('plugin', 'activate', PLUGIN);
wp(
  'eval',
  'foreach ( get_posts( array( "post_type" => "property", "name" => "ocdi-own-villa", "post_status" => "any" ) ) as $p ) { wp_delete_post( $p->ID, true ); } DealState\\Content\\Store::save_property( array( "slug" => "ocdi-own-villa", "title" => array( "en" => "My own villa", "ar" => "فيلتي" ), "type" => "villa", "price_sar" => 2500000 ) );',
);

/** The site's own listings: this one, and any that were there before. */
const own = Number(
  wp(
    'eval',
    'echo count( get_posts( array( "post_type" => "property", "post_status" => "any", "posts_per_page" => -1, "fields" => "ids", "meta_key" => "_dsb_demo", "meta_compare" => "NOT EXISTS" ) ) );',
  ),
);

/** What the site holds, by post type, and whether anything still points at the theme's demo files. */
const state = (design: string) =>
  JSON.parse(
    wp(
      'eval',
      `$out = array(); foreach ( array( "property", "dsb_project", "dsb_agent", "dsb_insight", "dsb_page" ) as $type ) { $query = array( "post_type" => $type, "posts_per_page" => -1, "fields" => "ids", "post_status" => "any" ); if ( "dsb_page" === $type ) { $query["meta_key"] = "_dsb_design"; $query["meta_value"] = "${design}"; } $out[ $type ] = count( get_posts( $query ) ); }
$c = DealState\\Content\\Store::site_content(); $s = DealState\\Site\\Settings::config();
$out["slugs"] = array_column( $c["properties"], "slug" ); $out["units"] = array_map( static function ( $p ) { return count( $p["units"] ); }, $c["projects"] );
$out["bundled"] = preg_match_all( "~\\"media/~", wp_json_encode( array( $c, $s ), JSON_UNESCAPED_SLASHES ) ); $out["library"] = preg_match_all( "~\\"wp:[0-9]+\\"~", wp_json_encode( array( $c, $s ), JSON_UNESCAPED_SLASHES ) );
$out["design"] = get_theme_mod( "dealstate_design" ); $out["name"] = get_option( "blogname" ); $out["logo"] = $s["brand"]["logo"]["light"];
$out["elementor"] = 0; foreach ( get_posts( array( "post_type" => "dsb_page", "posts_per_page" => -1, "meta_key" => "_dsb_design", "meta_value" => "${design}" ) ) as $p ) { $d = get_post_meta( $p->ID, "_elementor_data", true ); $out["elementor"] += is_array( json_decode( $d, true ) ) && false === strpos( $d, "your-site.example" ) ? 1 : 0; }
echo wp_json_encode( $out );`,
    ),
  );

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${BASE}/wp-login.php`);
  await page.fill('#user_login', 'admin');
  await page.fill('#user_pass', password);
  await page.click('#wp-submit');
  await page.waitForURL(/wp-admin/);
  const panel = `${BASE}/wp-admin/themes.php?page=${PLUGIN}`;
  await page.goto(panel, { waitUntil: 'networkidle' });
  if (shots) {
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: join(shots, 'panel.png'), fullPage: true });
  }
  const cards = await page.locator('.js-ocdi-gl-item').evaluateAll((els) =>
    els.map((el) => ({
      name: el.querySelector('h4, .ocdi__gl-item-title')?.textContent?.trim() ?? '',
      categories: el.getAttribute('data-categories') ?? '',
      width: el.querySelector('img')?.naturalWidth ?? 0,
      href: el.querySelector<HTMLAnchorElement>('a[href*="import="]')?.href ?? '',
    })),
  );
  check(cards.length === all.length, `the panel offers the ${all.length} demos`, JSON.stringify(cards));
  check(
    cards.every((c) => c.width > 0),
    'each with its picture',
  );
  check(
    cards.every((c) => /broker/.test(c.categories) && /bilingual/.test(c.categories)),
    'and its filter categories',
    cards.map((c) => c.categories).join(' | '),
  );

  for (const design of designs) {
    console.log(design);
    const demo = JSON.parse(readFileSync(join(root, 'packages/templates', design, 'demo/site.json'), 'utf8'));
    const units = demo.content.projects.map((p: { units: unknown[] }) => p.units.length);
    const want = {
      property: demo.content.properties.length + units.reduce((a: number, b: number) => a + b, 0) + own,
      dsb_project: units.length,
      dsb_agent: demo.content.agents.length,
      dsb_insight: (demo.content.insights ?? []).length,
      dsb_page: Object.keys(demo.config.pages).length,
    };
    for (const round of design === designs[0] ? ['imported', 'imported again'] : ['imported']) {
      await page.goto(`${panel}&step=import&import=${all.indexOf(design)}`, { waitUntil: 'networkidle' });
      const start = page.locator('.js-ocdi-start-import, .js-ocdi-install-plugins-before-import').first();
      await start.click();
      await page.locator('.js-ocdi-imported').waitFor({ state: 'visible', timeout: 240_000 });
      const report = (await page.locator('.js-ocdi-imported').innerText()).replace(/\s+/g, ' ');
      if (shots) await page.screenshot({ path: join(shots, `${design}.png`), fullPage: true });
      check(
        /Import Complete/i.test(report) && !/failed|not have imported/i.test(report),
        `${round} without errors`,
        report,
      );
      const is = state(design);
      check(
        Object.entries(want).every(([type, count]) => is[type] === count),
        'every listing, unit, project, agent, article and page is there once',
        JSON.stringify({ want, is }),
      );
      check(is.slugs.includes('ocdi-own-villa'), "the site's own listing is kept");
      check(JSON.stringify(is.units) === JSON.stringify(units), 'the units belong to their projects', String(is.units));
      check(
        is.bundled === 0 && is.library > 30 && /^wp:/.test(is.logo),
        'pictures come from the library',
        JSON.stringify(is),
      );
      check(is.elementor === want.dsb_page, 'every page has its Elementor layout', String(is.elementor));
      check(is.design === design && is.name === demo.config.brand.name.ar, 'the design and brand are applied', is.name);
    }
    for (const path of ['/en/', '/ar/', `/en/properties/${demo.content.properties[0].slug}/`, '/ar/contact/']) {
      const visitor = await browser.newPage();
      const response = await visitor.goto(BASE + path, { waitUntil: 'networkidle' });
      const broken = await visitor.evaluate(async () => {
        const images = [...document.images];
        for (const image of images) image.loading = 'eager';
        await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
        return images.filter((image) => image.src && !image.naturalWidth).map((image) => image.src);
      });
      const html = await visitor.content();
      check(
        response?.status() === 200 && broken.length === 0 && html.includes('/wp-content/uploads/'),
        `${path} shows the imported site`,
        `${response?.status()} ${broken.join(' ')}`,
      );
      await visitor.close();
    }
  }
} finally {
  await browser.close();
  wp('plugin', 'deactivate', PLUGIN);
}
console.log(failed ? `✗ ${failed} check(s) failed` : '✓ the demos import from the One Click Demo Import panel');
process.exit(failed ? 1 : 0);
