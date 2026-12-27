/**
 * Browser test of the theme's listing and project editors in wp-admin, on the test WordPress
 * (scripts/wordpress-test.sh started with WP_ADMIN_PASS):
 *
 *   node scripts/qa-wp-admin.mjs [http://127.0.0.1:8090] --password <admin password> [--shots dir]
 *
 * Imports dev-skyline's demo content first (tests/content-roundtrip.php). Then, as an editor would:
 * - a new listing in English and Arabic is published and reads back as entered;
 * - a rental without a rent period stays a draft and the editor says why;
 * - a unit added to a project in the units table becomes a property post of its own, and removing it deletes it;
 * - a new agent (profile page content) in English and Arabic reads back as entered, with a neighbourhood, and a
 *   listing assigned to the agent keeps the agent's address.
 * Then the theme's own admin markup is checked with axe-core (WCAG 2.1 A and AA), with the admin in English and
 * in Arabic: the listing and project editor boxes, "Site pages", "Import a demo" and an agent's profile fields.
 * (WordPress's own screens around them are WordPress's.)
 * Fails on PHP warnings, console errors or failed requests. Exits 1 on any failure.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:8090').replace(/\/$/, '');
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const password = option('password') ?? process.env.WP_ADMIN_PASS;
const shots = option('shots');
if (!password) throw new Error('--password or WP_ADMIN_PASS is needed');
if (shots) mkdirSync(shots, { recursive: true });

const root = resolve(import.meta.dirname, '..');
const wp = (...a) => execFileSync(join(root, '.tmp/wordpress/wp'), a, { cwd: root, encoding: 'utf8' }).trim();
const php = (code) => JSON.parse(wp('eval', code));
wp('eval-file', 'wordpress/dealstate-theme/tests/content-roundtrip.php', 'dev-skyline');

const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
  console.log(`${ok ? '✓' : '✗'} ${message}`);
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
// wp-admin loads avatars and news from the internet; the test needs none of it (and CI may not reach it).
const local = new URL(base).host;
await context.route(
  (url) => url.host !== local,
  (route) => route.fulfill({ status: 204, body: '' }),
);
const page = await context.newPage();
const problems = [];
page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
page.on('console', (msg) => msg.type() === 'error' && problems.push(`console: ${msg.text()}`));
page.on('response', (res) => res.status() >= 500 && problems.push(`HTTP ${res.status()}: ${res.url()}`));
const noWarnings = async (label) => {
  const text = await page.locator('body').innerText();
  const warning = text.match(/(Warning|Notice|Deprecated|Fatal error): .{0,160}/);
  check(!warning, `${label}: no PHP warnings${warning ? ` (${warning[0]})` : ''}`);
};
const shot = async (name) => shots && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });

await page.goto(`${base}/wp-login.php`);
await page.fill('#user_login', 'admin');
await page.fill('#user_pass', password);
await Promise.all([page.waitForURL(/wp-admin/), page.click('#wp-submit')]);

// 1. A new listing, both languages.
await page.goto(`${base}/wp-admin/post-new.php?post_type=property`);
await noWarnings('new listing');
const f = (name) => page.locator(`[name="dsb[${name}]"]`);
await f('title][en').fill('Garden villa in Al Malqa');
await f('title][ar').fill('فيلا بحديقة في الملقا');
await f('description][en').fill('Corner villa with a private garden.\nTwo living rooms.');
await f('description][ar').fill('فيلا على زاوية بحديقة خاصة.');
await f('type').selectOption('villa');
await f('price_sar').fill('3,250,000');
await f('area_sqm').fill('410');
await f('bedrooms').fill('5');
await f('bathrooms').fill('6');
await f('garage').fill('2');
await f('city][en').fill('Riyadh');
await f('city][ar').fill('الرياض');
await f('district][en').fill('Al Malqa');
await f('district][ar').fill('الملقا');
await f('geo').fill('24.8121, 46.6117');
await page.locator('[name="dsb[features][]"][value="garden"]').check();
await page.locator('[name="dsb[features][]"][value="pool"]').check();
await f('features_extra').fill('solar_panels');
await shot('listing-new');
await Promise.all([page.waitForURL(/post\.php\?post=\d+&action=edit/), page.click('#publish')]);
await noWarnings('listing saved');
const listingId = Number(new URL(page.url()).searchParams.get('post'));
const listing = php(
  `echo wp_json_encode( array( get_post_status( ${listingId} ), DealState\\Content\\Store::property( ${listingId} ) ) );`,
);
check(listing[0] === 'publish', `listing published (${listing[0]})`);
const p = listing[1];
check(
  p.title.en === 'Garden villa in Al Malqa' && p.title.ar === 'فيلا بحديقة في الملقا',
  'listing title in both languages',
);
check(p.description.en.includes('\n'), 'description keeps its line break');
check(p.price_sar === 3250000 && p.bedrooms === 5 && p.garage === 2 && p.type === 'villa', 'listing numbers and type');
check(p.city.ar === 'الرياض' && p.district.en === 'Al Malqa', 'listing city and district');
// Checked boxes in the form's order, then the typed keys.
check(JSON.stringify(p.features) === JSON.stringify(['pool', 'garden', 'solar_panels']), `features ${p.features}`);
check(p.slug === 'garden-villa-in-al-malqa', `slug from the English title (${p.slug})`);
check(p.geo && p.geo.lat === 24.8121, 'map position');
check((await f('title][ar').getAttribute('dir')) === 'rtl', 'Arabic fields are right-to-left');

// 2. An invalid listing stays a draft.
await page.goto(`${base}/wp-admin/post-new.php?post_type=property`);
await f('title][en').fill('Flat for rent');
await f('purpose').selectOption('rent');
await f('price_sar').fill('85000');
await f('area_sqm').fill('120');
await Promise.all([page.waitForURL(/post\.php\?post=\d+&action=edit/), page.click('#publish')]);
const draftId = Number(new URL(page.url()).searchParams.get('post'));
check(
  wp('post', 'get', String(draftId), '--field=post_status') === 'draft',
  'a rental without a rent period stays a draft',
);
check(await page.locator('.dsb-errors').getByText('rent_period').isVisible(), 'the editor says what to fix');
await shot('listing-invalid');

// 2b. A new agent, then a listing assigned to them.
await page.goto(`${base}/wp-admin/post-new.php?post_type=dsb_agent`);
await noWarnings('new agent');
await f('name][en').fill('Huda Al-Shehri');
await f('name][ar').fill('هدى الشهري');
await f('role][en').fill('Senior adviser');
await f('role][ar').fill('مستشارة أولى');
await f('region][en').fill('Riyadh');
await f('region][ar').fill('الرياض');
await f('bio][en').fill('Huda sells family homes in north Riyadh.\nShe answers within the hour.');
await f('bio][ar').fill('تبيع هدى المنازل العائلية شمال الرياض.');
await f('fal').fill('1100000999');
await f('phone').fill('+966 50 000 0099');
await f('email').fill('huda@example.com');
await f('years').fill('6');
await f('closed_sar').fill('48,000,000');
await f('response_minutes').fill('20');
await f('photo').evaluate((input) => (input.value = 'media/team/1.jpg'));
await page.locator('#dsb-agent-areas .dsb-row-add').click();
await page.locator('[name="dsb[areas][n0][name][en]"]').fill('Al Malqa');
await page.locator('[name="dsb[areas][n0][name][ar]"]').fill('الملقا');
await shot('agent-new');
await Promise.all([page.waitForURL(/post\.php\?post=\d+&action=edit/), page.click('#publish')]);
await noWarnings('agent saved');
const agentPostId = Number(new URL(page.url()).searchParams.get('post'));
const agentBack = php(
  `echo wp_json_encode( array( get_post_status( ${agentPostId} ), DealState\\Content\\Store::agent( ${agentPostId} ) ) );`,
);
const a = agentBack[1];
check(agentBack[0] === 'publish', `agent published (${agentBack[0]})`);
check(a.slug === 'huda-al-shehri' && a.name.ar === 'هدى الشهري', `agent slug and names (${a.slug})`);
check(a.bio.en.includes('\n') && a.role.ar === 'مستشارة أولى', 'agent biography and role');
check(a.phone === '+966500000099' && a.fal === '1100000999', `agent phone and licence (${a.phone})`);
check(a.closed_sar === 48000000 && a.years === 6 && a.response_minutes === 20, 'agent figures');
check(a.areas.length === 1 && a.areas[0].name.ar === 'الملقا', 'agent neighbourhood');
await page.goto(`${base}/wp-admin/post.php?post=${listingId}&action=edit`);
await f('agent').selectOption('huda-al-shehri');
await Promise.all([page.waitForURL(/post\.php\?post=\d+&action=edit/), page.click('#publish')]);
check(
  php(`echo wp_json_encode( DealState\\Content\\Store::property( ${listingId} )['agent'] ?? null );`) ===
    'huda-al-shehri',
  'the listing keeps its agent',
);

// 3. A unit added in a project's units table, then removed.
const projectId = Number(
  wp(
    'post',
    'list',
    '--post_type=dsb_project',
    '--orderby=menu_order',
    '--order=ASC',
    '--field=ID',
    '--posts_per_page=1',
  ),
);
const unitsBefore = php(`echo wp_json_encode( count( DealState\\Content\\Store::unit_posts( ${projectId} ) ) );`);
await page.goto(`${base}/wp-admin/post.php?post=${projectId}&action=edit`);
await noWarnings('project editor');
const units = page.locator('#dsb-units .dsb-repeater').nth(1);
await units.locator('.dsb-row-add').click();
const row = units.locator('tbody tr').last();
const type = await page.locator('[name="dsb[unitTypes][0][id]"]').inputValue();
await row.locator('[name$="[id]"]').fill('QA-901');
await row.locator('[name$="[type]"]').fill(type);
await row.locator('[name$="[floor]"]').fill('9');
await row.locator('[name$="[area_sqm]"]').fill('140');
await row.locator('[name$="[price_sar]"]').fill('1,990,000');
await shot('project-units');
await Promise.all([page.waitForURL(/post\.php\?post=\d+&action=edit/), page.click('#publish')]);
await noWarnings('project saved');
const added = php(
  `$p = DealState\\Content\\Store::project( ${projectId} ); $u = array_values( array_filter( $p['units'], function ( $u ) { return 'QA-901' === $u['id']; } ) ); echo wp_json_encode( array( count( $p['units'] ), $u, get_post_status( ${projectId} ) ) );`,
);
check(added[2] === 'publish', `project still published (${added[2]})`);
check(added[0] === unitsBefore + 1 && added[1].length === 1, `unit added (${unitsBefore} → ${added[0]})`);
check(added[1][0]?.price_sar === 1990000 && added[1][0]?.floor === 9, 'unit fields');
const unitPost = added[1][0]?.property_id;
check(wp('post', 'get', String(unitPost), '--field=post_type') === 'property', 'the unit is a property post');

await page.goto(`${base}/wp-admin/edit.php?post_type=property`);
const listed = await page.locator('#the-list').innerText();
check(!listed.includes('QA-901'), 'units are not in the properties list');

await page.goto(`${base}/wp-admin/post.php?post=${projectId}&action=edit`);
await page
  .locator(`#dsb-units [name$="[id]"][value="QA-901"]`)
  .locator('xpath=ancestor::tr')
  .locator('.dsb-row-remove')
  .click();
await Promise.all([page.waitForURL(/post\.php\?post=\d+&action=edit/), page.click('#publish')]);
check(php(`echo wp_json_encode( null === get_post( ${unitPost} ) );`), 'removing the unit deletes its post');

// 4. Accessibility of the theme's admin markup, English and Arabic admin.
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const audit = async (label, url, include) => {
  await page.goto(`${base}${url}`, { waitUntil: 'networkidle' });
  await page.evaluate(axeSource);
  const result = await page.evaluate(
    ([selectors]) =>
      // eslint-disable-next-line no-undef
      axe.run(
        { include: selectors.filter((s) => document.querySelector(s)).map((s) => [s]) },
        { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } },
      ),
    [include],
  );
  const found = await page.evaluate((selectors) => selectors.filter((s) => document.querySelector(s)), include);
  const issues = result.violations.map(
    (v) => `${v.id} (${v.impact}) ${v.help} ×${v.nodes.length}: ${v.nodes[0].target.join(' ')}`,
  );
  check(
    found.length === include.length && issues.length === 0,
    `${label}: axe WCAG 2.1 AA on ${found.length}/${include.length} theme parts${issues.length ? `: ${issues.join('; ')}` : ''}`,
  );
};
const agentId = php(
  "$u = get_user_by( 'login', 'qa-agent' ); echo $u ? $u->ID : wp_insert_user( array( 'user_login' => 'qa-agent', 'user_email' => 'qa-agent@example.com', 'user_pass' => wp_generate_password(), 'role' => 'houzez_agent' ) );",
);
const adminId = wp('user', 'get', 'admin', '--field=ID');
const editors = ['#dsb-listing', '#dsb-listing-media', '#dsb-people'];
const projectBoxes = ['#dsb-project', '#dsb-units', '#dsb-plans', '#dsb-masterplan', '#dsb-people'];
for (const locale of ['en_US', 'ar']) {
  wp('user', 'meta', 'update', adminId, 'locale', locale);
  const lang = locale === 'ar' ? 'ar' : 'en';
  await audit(`${lang} new listing`, '/wp-admin/post-new.php?post_type=property', editors);
  await audit(`${lang} project`, `/wp-admin/post.php?post=${projectId}&action=edit`, projectBoxes);
  await audit(`${lang} agent`, `/wp-admin/post.php?post=${agentPostId}&action=edit`, [
    '#dsb-agent',
    '#dsb-agent-areas',
  ]);
  await audit(`${lang} site pages`, '/wp-admin/themes.php?page=dealstate-pages', ['#wpbody-content .wrap']);
  await audit(`${lang} import a demo`, '/wp-admin/themes.php?page=dealstate-import', ['#wpbody-content .wrap']);
  await audit(`${lang} agent profile fields`, `/wp-admin/user-edit.php?user_id=${agentId}`, ['#dsb-profile']);
}
wp('user', 'meta', 'delete', adminId, 'locale');

check(problems.length === 0, `no browser errors${problems.length ? `: ${problems.slice(0, 3).join('; ')}` : ''}`);
await browser.close();
if (failures.length) {
  console.error(`${failures.length} failure(s)`);
  process.exit(1);
}
