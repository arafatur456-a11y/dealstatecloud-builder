/**
 * The demo importer (W6): each design imported on a fresh WordPress gives the same site as its static demo
 * (Format A). Needs the test WordPress running (scripts/wordpress-test.sh) and the theme fixtures
 * (npm run build:theme): it reinstalls WordPress (same admin password, Elementor kept if active) before each design.
 *
 *   npx tsx scripts/wp-import-test.ts --password <admin password> [--shots dir] [design...]
 *
 * For each design (default all ten): a fresh install, `wp dealstate import <design>`, then every page of the
 * static demo in both languages (and the 404 page) is fetched from WordPress and compared with the page the Node
 * renderer made: the whole body byte for byte (WordPress may only add scripts after it), and the head's language,
 * title, description, canonical and hreflang links, Open Graph and Twitter tags and JSON-LD. Before comparing,
 * the site's address, the media library's file addresses (the importer's map back to media/…), the form endpoint
 * and the copyright year are put in the static site's terms. Also checked: the media are library attachments,
 * the pages are editable site pages with an Elementor layout, the listings and projects and the brand settings
 * are the demo's, and importing again duplicates nothing. Then, on one design, the import from
 * Appearance → Import a demo in a browser, importing a second design over it (the first demo's listings go, the
 * site's own listing stays) and removing the demo content.
 */
import { readFileSync, mkdirSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { root, wp } from './wp-plugin';

const BASE = process.env.WP_URL ?? 'http://127.0.0.1:8090';
const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1]! : '';
};
const password = option('--password');
const shots = option('--shots');
if (!password) throw new Error('usage: wp-import-test.ts --password <admin password> [--shots dir] [design...]');
const designs = args.length
  ? args
  : [
      'dev-skyline',
      'dev-oasis',
      'dev-meridian',
      'dev-vertex',
      'dev-lumiere',
      'agent-noir',
      'agent-coast',
      'agent-atelier',
      'agent-metro',
      'agent-heritage',
      'agent-copper',
      'agent-compass-door',
      'dev-emarat-floors',
      'dev-heritage-estates',
      'agent-houzez-crm-blue',
      'agent-houzez-olive-editorial',
      'agent-houzez-sky-modern',
      'agent-houzez-amber-pro',
    ];
const fixtures = join(root, 'out/theme-fixtures');
const STATIC = 'https://www.example.com';

let failed = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (ok) console.log(`  ✓ ${label}`);
  else {
    failed++;
    console.error(`  ✗ ${label}${detail ? `\n      ${detail}` : ''}`);
  }
};

const elementor = await wp('plugin', 'is-active', 'elementor').then(
  () => true,
  () => false,
);

/** A fresh WordPress: empty database and uploads, the theme (and Elementor, if it was active) activated. */
async function freshInstall() {
  await wp('db', 'reset', '--yes', '--quiet');
  await wp(
    'core',
    'install',
    `--url=${BASE}`,
    '--title=DealState theme test',
    '--admin_user=admin',
    `--admin_password=${password}`,
    '--admin_email=admin@example.test',
    '--skip-email',
    '--quiet',
  );
  await wp('option', 'update', 'siteurl', BASE, '--quiet');
  await wp('option', 'update', 'home', BASE, '--quiet');
  rmSync(join(root, '.tmp/wordpress/core/wp-content/uploads'), { recursive: true, force: true });
  await wp('theme', 'activate', 'dealstate-theme', '--quiet');
  if (elementor) {
    await wp('plugin', 'activate', 'elementor', '--quiet');
    for (const [name, value] of [
      ['elementor_onboarded', '1'],
      ['elementor_tracker_notice', '1'],
      ['elementor_allow_tracking', 'no'],
    ])
      await wp('option', 'update', name, value, '--quiet');
  }
  await wp('rewrite', 'structure', '/%postname%/', '--quiet');
}

const count = async (php: string) => Number(await wp('eval', `echo (int) (${php});`));

/**
 * The static site's terms: its address, media/… paths, its form endpoint, one year, and the listings' reference
 * numbers in WhatsApp messages (in WordPress a listing's reference is its post id, the number the ERP knows it by;
 * the static demo numbers them 1001, 1002 …).
 */
function normalize(html: string, map: Record<string, { url: string }>, refs: Map<string, string> = new Map()) {
  html = html.replace(/(\?text=[^"]*?%20)(\d+)(\))/g, (all, a: string, id: string, b: string) =>
    refs.has(id) ? a + refs.get(id) + b : all,
  );
  // Longest first, so no address is a prefix of another that is replaced before it.
  for (const [ref, { url }] of Object.entries(map).sort((a, b) => b[1].url.length - a[1].url.length))
    html = html.split(url).join('/' + ref);
  return html
    .split(BASE)
    .join(STATIC)
    .split(`${STATIC}/media/`)
    .join('/media/')
    .split('/wp-json/dealstate/v1/lead')
    .join('/erp-bridge/index.php?route=lead')
    .replace(/© [0-9٠-٩]{4}/g, '© YEAR');
}

const body = (html: string) => html.slice(html.indexOf('>', html.indexOf('<body')) + 1, html.lastIndexOf('</body>'));
const head = (html: string) => {
  const part = html.slice(0, html.indexOf('</head>'));
  const tags = [
    ...(part.match(/<html[^>]*>/) ?? []),
    ...(part.match(/<title>[^<]*<\/title>/g) ?? []),
    ...(part.match(/<meta (?:name|property)="(?:description|og:[^"]+|twitter:[^"]+)"[^>]*>/g) ?? []),
    // WordPress writes the robots tag itself (wp_robots), in its own form: only noindex matters.
    ...(/<meta name=["']robots["'] content=["'][^"']*noindex/.test(part) ? ['robots: noindex'] : []),
    // The language versions; WordPress's own feed links (automatic-feed-links) have no static counterpart.
    ...(part.match(/<link rel="(?:canonical|alternate)"(?![^>]*application\/rss\+xml)[^>]*>/g) ?? []),
    ...(part.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) ?? []),
  ];
  return tags.map((t) => t.replace(/\s+/g, ' '));
};
const firstDiff = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return `at ${i}:\n      static: ${JSON.stringify(a.slice(Math.max(0, i - 60), i + 100))}\n      wp:     ${JSON.stringify(b.slice(Math.max(0, i - 60), i + 100))}`;
};

const out = mkdtempSync(join(tmpdir(), 'dsb-import-'));
for (const design of designs) {
  console.log(design);
  await freshInstall();
  const mapFile = join(out, `${design}.json`);
  await wp('dealstate', 'import', design, `--map=${mapFile}`);
  const map = JSON.parse(readFileSync(mapFile, 'utf8')) as Record<string, { id: number; url: string }>;
  const fixture = JSON.parse(readFileSync(join(fixtures, `${design}.pages.json`), 'utf8')) as {
    site: { config: { pages: Record<string, unknown> }; content: { projects: unknown[]; properties: unknown[] } };
    pages: Record<string, string>;
  };

  // What the import made.
  const refs = Object.keys(map);
  check(
    refs.length > 0 && Object.values(map).every((m) => m.url.includes('/wp-content/uploads/')),
    `${refs.length} media files in the library`,
  );
  const pageKeys = Object.keys(fixture.site.config.pages);
  const pages = await count(
    `count( get_posts( array( "post_type" => "dsb_page", "post_status" => "publish", "posts_per_page" => -1, "fields" => "ids", "meta_query" => array( array( "key" => "_elementor_data", "compare" => "EXISTS" ) ) ) ) )`,
  );
  check(pages === pageKeys.length, `${pageKeys.length} site pages with an Elementor layout`, `${pages}`);
  const projects = await count(
    'count( get_posts( array( "post_type" => "dsb_project", "posts_per_page" => -1, "fields" => "ids" ) ) )',
  );
  const listings = await count('count( DealState\\Content\\Store::site_content()["properties"] )');
  check(
    projects === fixture.site.content.projects.length && listings === fixture.site.content.properties.length,
    `${projects} projects and ${listings} listings`,
  );
  check(
    (await wp('eval', 'echo get_theme_mod( "dealstate_design" );')) === design &&
      (await count(
        '(int) ( get_theme_mod( "dealstate_brand" )["logo"] ?? 0 ) > 0 && "attachment" === get_post_type( get_theme_mod( "dealstate_brand" )["logo"] )',
      )) === 1,
    'the design and brand settings, with the logo from the library',
  );
  const html = await count('substr_count( wp_json_encode( DealState\\Site\\Settings::config() ), "media/" )');
  check(html === 0, "nothing of the site points at the theme's demo files any more", `${html} references`);

  // Every page against the static demo.
  const postIds = JSON.parse(
    await wp(
      'eval',
      'echo wp_json_encode( array_column( DealState\\Content\\Store::site_content()["properties"], "property_id", "slug" ) );',
    ),
  ) as Record<string, number>;
  const refsMap = new Map(
    (fixture.site.content.properties as { slug: string; property_id: number }[]).map((p) => [
      String(postIds[p.slug]),
      String(p.property_id),
    ]),
  );
  let same = 0;
  const total = Object.keys(fixture.pages).length;
  for (const [file, staticHtml] of Object.entries(fixture.pages)) {
    const is404 = file.endsWith('404.html');
    const path = is404 ? `/${file.slice(0, 2)}/no-such-page/` : '/' + file.replace(/index\.html$/, '');
    const response = await fetch(BASE + path);
    const wpHtml = normalize(await response.text(), map, refsMap);
    const want = normalize(staticHtml, {});
    const problems: string[] = [];
    if (response.status !== (is404 ? 404 : 200)) problems.push(`status ${response.status}`);
    const [a, b] = [body(want), body(wpHtml)];
    const rest = b.startsWith(a)
      ? b
          .slice(a.length)
          .replace(/<script\b[\s\S]*?<\/script>/g, '')
          .trim()
      : null;
    if (rest === null) problems.push(`body differs ${firstDiff(a, b)}`);
    else if (rest !== '') problems.push(`WordPress adds more than scripts after the body: ${rest.slice(0, 200)}`);
    const [ha, hb] = [head(want), head(wpHtml)];
    const missing = ha.filter((t) => !hb.includes(t));
    const extra = hb.filter((t) => !ha.includes(t));
    if (missing.length || extra.length)
      problems.push(`head tags: missing ${JSON.stringify(missing)}; extra ${JSON.stringify(extra)}`);
    if (problems.length) check(false, `${path}`, problems.join('\n      '));
    else same++;
  }
  check(same === total, `${same} of ${total} pages (EN/AR, 404s) the same as the static demo`);

  // Importing again duplicates nothing.
  await wp('dealstate', 'import', design);
  const again = await count(
    'count( get_posts( array( "post_type" => array( "attachment", "dsb_page", "dsb_project", "property" ), "post_status" => "any", "posts_per_page" => -1, "fields" => "ids" ) ) )',
  );
  const expected =
    refs.length +
    pageKeys.length +
    projects +
    (await count(
      'count( get_posts( array( "post_type" => "property", "post_status" => "any", "posts_per_page" => -1, "fields" => "ids" ) ) )',
    ));
  check(again === expected, 'importing again adds no duplicates', `${again} posts, ${expected} expected`);
}

// The admin screen, a second design over the first, the site's own listing, and removing the demo content.
console.log('Appearance → Import a demo');
await freshInstall();
const own = await wp(
  'eval',
  'echo DealState\\Content\\Store::save_property( array( "slug" => "my-own-villa", "title" => array( "en" => "My own villa", "ar" => "فيلتي" ), "purpose" => "sale", "type" => "villa", "status" => "available", "price" => 2500000, "city" => array( "en" => "Riyadh", "ar" => "الرياض" ), "district" => array( "en" => "Hittin", "ar" => "حطين" ), "area" => 400, "images" => array(), "features" => array() ) );',
);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/wp-login.php`);
  await page.fill('#user_login', 'admin');
  await page.fill('#user_pass', password);
  await page.click('#wp-submit');
  await page.waitForURL(/wp-admin/);
  await page.goto(`${BASE}/wp-admin/themes.php?page=dealstate-import`);
  check((await page.locator('[data-import]').count()) === 18, 'the eighteen designs are offered');
  for (const design of ['agent-noir', 'dev-oasis']) {
    page.once('dialog', (d) => d.accept());
    await page.click(`[data-import="${design}"]`);
    await page.locator('.dsb-import__view').waitFor({ timeout: 120_000 });
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: join(shots, `import-${design}.png`), fullPage: true });
    }
    check(
      (await wp('eval', 'echo get_theme_mod( "dealstate_design" );')) === design,
      `${design} imported from the screen`,
    );
    const demo = JSON.parse(readFileSync(join(fixtures, `${design}.pages.json`), 'utf8')).site.content;
    const titles = JSON.parse(
      await wp(
        'eval',
        'echo wp_json_encode( array_map( static function ( $p ) { return $p["slug"]; }, DealState\\Content\\Store::site_content()["properties"] ) );',
      ),
    ) as string[];
    const want = [...demo.properties.map((p: { slug: string }) => p.slug), 'my-own-villa'];
    check(
      titles.length === want.length && want.every((s) => titles.includes(s)),
      `the listings are ${design}'s and the site's own`,
      titles.join(', '),
    );
    await page.goto(`${BASE}/wp-admin/themes.php?page=dealstate-import`);
  }
  const home = await (await fetch(`${BASE}/en/`)).text();
  check(home.includes('/wp-content/uploads/') && !home.includes('/demo/media/'), 'the home page shows library images');
  page.once('dialog', (d) => d.accept());
  await page.click('form [type=submit]:has-text("Remove the demo")');
  await page.waitForURL(/removed=/);
  const left = JSON.parse(
    await wp(
      'eval',
      'echo wp_json_encode( array_map( static function ( $p ) { return $p["slug"]; }, DealState\\Content\\Store::site_content()["properties"] ) );',
    ),
  ) as string[];
  check(
    left.length === 1 &&
      left[0] === 'my-own-villa' &&
      (await count('count( get_posts( array( "post_type" => "dsb_project", "posts_per_page" => -1 ) ) )')) === 0,
    "removing the demo content keeps only the site's own listing",
    left.join(', '),
  );
  check(Number(own) > 0, 'the own listing was saved');
  check(errors.length === 0, 'no script errors', errors.join(' | '));
} finally {
  await browser.close();
  rmSync(out, { recursive: true, force: true });
}
console.log(failed ? `✗ ${failed} check(s) failed` : '✓ every design imports as its static demo');
process.exit(failed ? 1 : 0);
