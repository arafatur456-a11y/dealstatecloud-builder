/**
 * Search and profiles (W7). Needs the test WordPress running (scripts/wordpress-test.sh) and the built theme.
 *
 *   npx tsx scripts/wp-search-test.ts --password <admin password> [--shots dir]
 *
 * Search, on agent designs: for each filter of the listings page (every type, city, purpose, bedroom and price
 * option, every sort, words of the listings in both languages, unknown and broken values) and a set of mixed
 * ones, in English and Arabic, the page WordPress sends must already show what the browser script shows: the same
 * listings, in the same order, the others hidden, the same count, empty state and form values; the script must
 * then change nothing. The results are also checked against the runtime's own matches() and compare(), and a page
 * without JavaScript shows them too. WordPress's ?s= goes to the listings search.
 *
 * Profiles: agent accounts on agent-noir and a developer on dev-oasis. The profile fields are filled on the
 * account screen and the agent chosen in the listing editor (wp-admin, in a browser); then the profile pages in
 * both languages (heading, licence, contact links, listings or projects, JSON-LD), the links from the property
 * and project pages (with the agent's phone and WhatsApp), the sitemap, and that profiles which are not public,
 * wait for approval or are asked for under the other kind are not found and not linked.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { compare, matches, type ListingItem } from '../packages/runtime/src/modules/listings';
import { wp } from './wp-plugin';

const BASE = process.env.WP_URL ?? 'http://127.0.0.1:8090';
const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1]! : '';
};
const password = option('--password');
const shots = option('--shots');
if (!password) throw new Error('usage: wp-search-test.ts --password <admin password> [--shots dir]');
if (shots) mkdirSync(shots, { recursive: true });

let failures = 0;
let passed = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (ok) passed += 1;
  else {
    failures += 1;
    console.log(`  ✗ ${label}${detail ? `: ${detail}` : ''}`);
  }
};
const note = (label: string) => console.log(`  ✓ ${label}`);

const KEYS = ['purpose', 'type', 'city', 'beds', 'price', 'area', 'feature', 'q', 'sort'] as const;
type Filter = Partial<Record<(typeof KEYS)[number], string>>;

interface ServerGrid {
  order: string[];
  visible: string[];
  count: string;
  empty: boolean;
  selected: Record<string, string>;
  q: string;
}

const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** The filterable grid of a listings page, as WordPress sent it. */
function serverGrid(html: string): ServerGrid {
  const start = html.indexOf('data-listings');
  const box = html.slice(start, html.indexOf('</ul>', start));
  const form = box.slice(box.indexOf('<form'), box.indexOf('</form>'));
  const order: string[] = [];
  const visible: string[] = [];
  for (const m of box.matchAll(
    /<li class="c-listing(?: [^"]*)?"( hidden)? data-item[\s\S]*?href="[^"]*\/properties\/([^/"]+)\/"/g,
  )) {
    order.push(m[2]!);
    if (!m[1]) visible.push(m[2]!);
  }
  const selected: Record<string, string> = {};
  for (const m of form.matchAll(/<select[^>]*name="(\w+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    selected[m[1]!] = /<option value="([^"]*)" selected>/.exec(m[2]!)?.[1] ?? '';
  }
  const empty = /data-empty hidden>|data-empty>/.exec(html.slice(start))?.[0] === 'data-empty>';
  return {
    order,
    visible,
    count: decode(/data-results-count[^>]*>([^<]*)</.exec(box)?.[1] ?? ''),
    empty,
    selected: Object.fromEntries(Object.entries(selected).map(([k, v]) => [k, decode(v)])),
    q: decode(/name="q" type="search"(?: value="([^"]*)")?/.exec(form)?.[1] ?? ''),
  };
}

/** The same grid after the browser script ran. */
async function browserGrid(page: Page) {
  return page.evaluate(() => {
    const box = document.querySelector('[data-listings]')!;
    const items = [...box.querySelectorAll<HTMLElement>('[data-item]')];
    const slug = (el: Element) => /\/properties\/([^/]+)\//.exec(el.querySelector('a')!.getAttribute('href')!)![1]!;
    const form = box.querySelector('form')!;
    const selected: Record<string, string> = {};
    for (const s of form.querySelectorAll('select')) selected[s.name] = s.value;
    return {
      order: items.map(slug),
      visible: items.filter((el) => !el.hidden).map(slug),
      count: box.querySelector('[data-results-count]')!.textContent ?? '',
      empty: !(box.querySelector<HTMLElement>('[data-empty]')?.hidden ?? true),
      selected,
      q: (form.elements.namedItem('q') as HTMLInputElement).value,
    };
  });
}

const query = (f: Filter) => {
  const p = new URLSearchParams();
  for (const k of KEYS) if (f[k] !== undefined) p.set(k, f[k]!);
  const s = p.toString();
  return s ? `?${s}` : '';
};

async function searchTests(page: Page, design: string) {
  await wp('dealstate', 'import', design);
  const langs = (await wp('eval', 'echo implode( ",", DealState\\Site\\Settings::languages() );')).split(',');
  let cases = 0;
  for (const lang of langs) {
    const url = `${BASE}/${lang}/properties/`;
    await page.goto(url);
    // The listings and the form's options, unfiltered.
    const base = await page.evaluate(() => {
      const box = document.querySelector('[data-listings]')!;
      const items = [...box.querySelectorAll<HTMLElement>('[data-item]')].map((el, order) => ({
        slug: /\/properties\/([^/]+)\//.exec(el.querySelector('a')!.getAttribute('href')!)![1]!,
        purpose: el.dataset.purpose ?? '',
        type: el.dataset.type ?? '',
        city: el.dataset.city ?? '',
        beds: Number(el.dataset.beds ?? 0),
        price: Number(el.dataset.price ?? 0),
        area: Number(el.dataset.area ?? 0),
        features: (el.dataset.features ?? '').split(' ').filter(Boolean),
        order,
        text: (el.textContent ?? '').toLowerCase(),
        title: el.querySelector('.card__title')?.textContent?.trim() ?? '',
      }));
      const options: Record<string, string[]> = {};
      for (const s of box.querySelectorAll('select'))
        options[s.name] = [...s.options].map((o) => o.value).filter(Boolean);
      return { items, options };
    });
    check(base.items.length > 0, `${design} ${lang}: the listings page has listings`);

    const filters: Filter[] = [{}];
    for (const [key, values] of Object.entries(base.options)) for (const v of values) filters.push({ [key]: v });
    const words = [...new Set(base.items.flatMap((i) => i.title.split(/\s+/).filter((w) => w.length > 3)))].slice(0, 6);
    for (const w of words) filters.push({ q: w }, { q: w.toUpperCase() }, { q: `  ${w} ` });
    filters.push(
      { q: 'zzzz-nothing' },
      { type: 'castle' },
      { purpose: 'lease' },
      { beds: '9' },
      { price: '123' },
      { area: '77' },
      { feature: 'moat' },
      { sort: 'random' },
      { city: '<script>alert(1)</script>' },
      { q: '"><img src=x onerror=alert(1)>' },
    );
    // Mixed filters, the same every run.
    let seed = 7;
    const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
    const pool = Object.entries(base.options);
    for (let i = 0; i < 24; i += 1) {
      const f: Filter = {};
      for (const [key, values] of pool) if (rand(3) === 0) f[key as keyof Filter] = values[rand(values.length)]!;
      if (rand(4) === 0 && words.length) f.q = words[rand(words.length)]!.slice(0, 4);
      filters.push(f);
    }

    for (const filter of filters) {
      cases += 1;
      const q = query(filter);
      const html = await (await fetch(url + q)).text();
      const server = serverGrid(html);
      await page.goto(url + q);
      const client = await browserGrid(page);
      const label = `${design} ${lang} ${q || '(none)'}`;
      check(
        JSON.stringify(server.order) === JSON.stringify(client.order),
        `${label}: the script keeps the order`,
        `${server.order} / ${client.order}`,
      );
      check(
        JSON.stringify(server.visible) === JSON.stringify(client.visible),
        `${label}: same listings shown`,
        `${server.visible} / ${client.visible}`,
      );
      check(server.count === client.count, `${label}: same count`, `${server.count} / ${client.count}`);
      check(server.empty === client.empty, `${label}: same empty state`);
      check(server.q === client.q, `${label}: same search words`, `${server.q} / ${client.q}`);
      for (const [name, value] of Object.entries(client.selected)) {
        check(
          (server.selected[name] ?? '') === value,
          `${label}: ${name} chosen as the script chooses`,
          `${server.selected[name]} / ${value}`,
        );
      }
      // The runtime's own rules on the unfiltered listings.
      const f = {
        purpose: client.selected.purpose ?? '',
        type: client.selected.type ?? '',
        city: client.selected.city ?? '',
        beds: Number(client.selected.beds) || 0,
        price: Number(client.selected.price) || 0,
        area: Number(client.selected.area) || 0,
        feature: client.selected.feature ?? '',
        q: client.q,
      };
      const expected = [...(base.items as (ListingItem & { slug: string })[])]
        .sort(compare(client.selected.sort ?? ''))
        .filter((i) => matches(i, f))
        .map((i) => i.slug);
      check(
        JSON.stringify(server.visible) === JSON.stringify(expected),
        `${label}: as the runtime's matches/compare`,
        `${server.visible} / ${expected}`,
      );
      check(!html.includes('<script>alert(1)') && !html.includes('<img src=x'), `${label}: values are escaped`);
    }
  }
  // Without JavaScript the results are already there.
  const context = await page.context().browser()!.newContext({ javaScriptEnabled: false });
  const nojs = await context.newPage();
  const lang = langs[0]!;
  await nojs.goto(`${BASE}/${lang}/properties/?sort=price_desc&beds=3`);
  const shown = await nojs.locator('[data-listings] [data-item]:visible').count();
  const server = serverGrid(await (await fetch(`${BASE}/${lang}/properties/?sort=price_desc&beds=3`)).text());
  check(
    shown === server.visible.length && shown > 0,
    `${design}: without JavaScript only the results are visible`,
    `${shown}`,
  );
  if (shots) await nojs.screenshot({ path: join(shots, `search-nojs-${design}.png`), fullPage: true });
  await context.close();
  // The home page's search form leads to the filtered listings.
  const city = (await (await fetch(`${BASE}/${lang}/properties/`)).text()).match(
    /name="city">[\s\S]*?<option value="([^"]+)"/,
  )?.[1];
  if (city) {
    await page.goto(`${BASE}/${lang}/`);
    const form = page.locator('form.c-search').first();
    if (await form.count()) {
      await form.locator('select[name="city"]').selectOption(decode(city));
      await Promise.all([page.waitForURL(/\/properties\/\?/), form.locator('button[type="submit"]').click()]);
      const grid = serverGrid(await (await fetch(page.url())).text());
      check(
        grid.selected.city === decode(city) && grid.visible.length > 0,
        `${design}: the home search opens the filtered listings`,
      );
    }
  }
  const redirect = await fetch(`${BASE}/?s=villa`, { redirect: 'manual' });
  check(
    redirect.status === 302 && /\/properties\/\?q=villa$/.test(redirect.headers.get('location') ?? ''),
    `${design}: ?s= goes to the listings search`,
    `${redirect.status} ${redirect.headers.get('location')}`,
  );
  note(`${design}: ${cases} searches give the same page from the server as from the script`);
}

const userId = async (login: string, role: string, email: string) => {
  const existing = await wp('user', 'list', `--login=${login}`, '--field=ID');
  if (existing) await wp('user', 'delete', existing, '--yes');
  return Number(await wp('user', 'create', login, email, `--role=${role}`, '--porcelain'));
};
const meta = (id: number, key: string, value: string) => wp('user', 'meta', 'update', String(id), key, value);
const status = async (path: string) => (await fetch(BASE + path, { redirect: 'manual' })).status;

async function profileTests(page: Page) {
  check(
    (await wp('eval', 'echo get_role( "houzez_agent" ) && get_role( "houzez_developer" ) ? "yes" : "no";')) === 'yes',
    'the theme adds the website account roles',
  );

  // Agent design.
  await wp('dealstate', 'import', 'agent-noir');
  const sara = await userId('sara', 'houzez_agent', 'sara@example.test');
  const hidden = await userId('hidden-agent', 'houzez_agent', 'hidden@example.test');
  const pending = await userId('pending-agent', 'houzez_agency', 'pending@example.test');
  await meta(pending, 'dsb_profile_public', '1');
  await meta(pending, 'livix_pending_approval', '1');
  // Listings, not a project's units (left by an earlier step's developer design): units take the project's agent.
  const listings = JSON.parse(
    await wp(
      'eval',
      'echo wp_json_encode( array_map( static fn( $p ) => array( $p->ID, $p->post_name ), get_posts( array( "post_type" => "property", "posts_per_page" => 4, "orderby" => "ID", "order" => "ASC", "meta_query" => array( array( "key" => "_dsb_unit_of", "compare" => "NOT EXISTS" ) ) ) ) ) );',
    ),
  ) as [number, string][];
  const photo = await wp(
    'eval',
    'echo get_posts( array( "post_type" => "attachment", "post_mime_type" => "image", "posts_per_page" => 1, "fields" => "ids" ) )[0];',
  );
  await meta(sara, 'dsb_profile_photo', `wp:${photo}`);

  // The account screen: the public profile's fields.
  await page.goto(`${BASE}/wp-admin/user-edit.php?user_id=${sara}`);
  check((await page.locator('#dsb-profile').count()) === 1, 'the account screen has the public profile');
  await page.check('input[name="dsb_profile[public]"]');
  await page.fill('#dsb-profile-name-en', 'Sara Al-Qahtani');
  await page.fill('#dsb-profile-name-ar', 'سارة القحطاني');
  await page.fill('#dsb-profile-title-en', 'Senior agent');
  await page.fill('#dsb-profile-title-ar', 'وسيطة أولى');
  await page.fill('#dsb-profile-bio-en', 'Ten years selling homes in north Riyadh.');
  await page.fill('#dsb-profile-bio-ar', 'عشر سنوات في بيع المنازل شمال الرياض.');
  await page.fill('#dsb-profile-phone', '+966 50 111 2233');
  await page.fill('#dsb-profile-whatsapp', '+966501112244');
  await page.fill('#dsb-profile-fal', '1234567890');
  await page.check('input[name="dsb_profile[show_email]"]');
  if (shots)
    await page
      .locator('#dsb-profile')
      .screenshot({ path: join(shots, 'profile-fields.png') })
      .catch(() => undefined);
  await Promise.all([page.waitForURL(/updated=/), page.click('#submit')]);
  check(
    (await wp('user', 'meta', 'get', String(sara), 'phone')) === '+966501112233',
    'the phone is saved where livix-saas reads it',
  );
  check(
    (await wp('user', 'meta', 'get', String(sara), 'val_number')) === '1234567890',
    'the FAL licence is saved where livix-saas reads it',
  );
  check(
    (await wp('user', 'meta', 'get', String(sara), 'dsb_profile_name_ar')) === 'سارة القحطاني',
    'the Arabic name is saved',
  );

  // The listing editor: choose the agent.
  for (const [id] of listings.slice(0, 2)) {
    await page.goto(`${BASE}/wp-admin/post.php?post=${id}&action=edit`);
    await page.selectOption('#dsb-people-agent', String(sara));
    await Promise.all([page.waitForURL(/message=/), page.click('#publish')]);
  }
  check(
    (await wp('post', 'meta', 'get', String(listings[0]![0]), '_dsb_agent')) === String(sara),
    'the agent chosen in the listing editor is saved',
  );
  await wp('post', 'meta', 'update', String(listings[2]![0]), '_dsb_agent', String(hidden));
  await wp('post', 'meta', 'update', String(listings[3]![0]), '_dsb_agent', String(pending));

  for (const lang of ['en', 'ar']) {
    const res = await fetch(`${BASE}/${lang}/agents/sara/`);
    const html = await res.text();
    check(res.status === 200, `${lang}: the agent's profile page exists`, String(res.status));
    const name = lang === 'en' ? 'Sara Al-Qahtani' : 'سارة القحطاني';
    check(new RegExp(`<h1[^>]*>${name}</h1>`).test(html), `${lang}: the profile's heading is the name`);
    check(html.includes(`<title>${name} | `), `${lang}: the title names the agent`);
    check(html.includes('1234567890'), `${lang}: the FAL licence is shown`);
    check(
      html.includes('href="tel:+966501112233"') && html.includes('https://wa.me/966501112244'),
      `${lang}: call and WhatsApp reach the agent`,
    );
    check(!/c-bio__license[^<]*<bdi class="num">1100000001/.test(html), `${lang}: not the site owner's licence`);
    const cards = [...html.matchAll(/<li class="c-listing(?: [^"]*)?" data-item[\s\S]*?\/properties\/([^/"]+)\//g)].map(
      (m) => m[1],
    );
    check(
      JSON.stringify(cards) === JSON.stringify(listings.slice(0, 2).map((l) => l[1])),
      `${lang}: the profile lists the agent's listings`,
      String(cards),
    );
    check(/"@type":"RealEstateAgent"/.test(html), `${lang}: the profile has RealEstateAgent data`);
    const property = await (await fetch(`${BASE}/${lang}/properties/${listings[0]![1]}/`)).text();
    check(
      property.includes(`class="c-pdetail__agent"`) && property.includes(`href="/${lang}/agents/sara/"`),
      `${lang}: the listing links to its agent`,
    );
    check(property.includes('href="tel:+966501112233"'), `${lang}: the listing's call button reaches its agent`);
    for (const [, slug] of listings.slice(2)) {
      const other = await (await fetch(`${BASE}/${lang}/properties/${slug}/`)).text();
      check(
        !other.includes('c-pdetail__agent'),
        `${lang}: no link to a profile that is not public or waits for approval`,
      );
    }
  }
  check((await status('/en/agents/hidden-agent/')) === 404, 'a profile that is not public is not found');
  check((await status('/en/agents/pending-agent/')) === 404, 'a profile waiting for approval is not found');
  check((await status('/en/developers/sara/')) === 404, 'an agent is not a developer');
  check((await status('/en/agents/nobody/')) === 404, 'an unknown profile is not found');
  const urls = await wp('eval', 'echo implode( "\\n", DealState\\Site\\Router::all_urls() );');
  check(
    urls.includes('/en/agents/sara/') &&
      urls.includes('/ar/agents/sara/') &&
      !urls.includes('hidden-agent') &&
      !urls.includes('pending-agent'),
    'the sitemap lists public profiles only',
  );
  if (shots) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${BASE}/en/agents/sara/`);
    await page.screenshot({ path: join(shots, 'profile-agent-noir-en.png'), fullPage: true });
    await page.goto(`${BASE}/ar/agents/sara/`);
    await page.screenshot({ path: join(shots, 'profile-agent-noir-ar.png'), fullPage: true });
  }

  // Developer design.
  await wp('dealstate', 'import', 'dev-oasis');
  const dar = await userId('dar', 'houzez_developer', 'dar@example.test');
  await meta(dar, 'dsb_profile_public', '1');
  await meta(dar, 'dsb_profile_name_en', 'Dar Al Waha Development');
  await meta(dar, 'dsb_profile_name_ar', 'دار الواحة للتطوير');
  await meta(dar, 'dsb_profile_bio_en', 'Family communities since 2009.');
  const projects = JSON.parse(
    await wp(
      'eval',
      'echo wp_json_encode( array_map( static fn( $p ) => array( $p->ID, $p->post_name ), get_posts( array( "post_type" => "dsb_project", "posts_per_page" => 2, "orderby" => "ID", "order" => "ASC" ) ) ) );',
    ),
  ) as [number, string][];
  await page.goto(`${BASE}/wp-admin/post.php?post=${projects[0]![0]}&action=edit`);
  await page.selectOption('#dsb-people-developer', String(dar));
  await Promise.all([page.waitForURL(/message=/), page.click('#publish')]);
  await wp('post', 'meta', 'update', String(projects[1]![0]), '_dsb_developer', String(dar));
  for (const lang of ['en', 'ar']) {
    const res = await fetch(`${BASE}/${lang}/developers/dar/`);
    const html = await res.text();
    check(res.status === 200, `${lang}: the developer's profile page exists`);
    check(
      html.includes(lang === 'en' ? '>Dar Al Waha Development</h1>' : '>دار الواحة للتطوير</h1>'),
      `${lang}: its heading is the name`,
    );
    for (const [, slug] of projects)
      check(html.includes(`href="/${lang}/projects/${slug}/"`), `${lang}: the profile lists ${slug}`);
    check(/"@type":"Organization"/.test(html), `${lang}: the developer has Organization data`);
    const project = await (await fetch(`${BASE}/${lang}/projects/${projects[0]![1]}/`)).text();
    check(project.includes(`<a href="/${lang}/developers/dar/">`), `${lang}: the project links to its developer`);
  }
  if (shots) {
    await page.goto(`${BASE}/ar/developers/dar/`);
    await page.screenshot({ path: join(shots, 'profile-dev-oasis-ar.png'), fullPage: true });
  }
  note('agent and developer profiles work in both languages, linked from listings and projects');
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // tsx names the functions passed to page.evaluate with a helper the page does not have.
  await page.addInitScript('window.__name = (f) => f;');
  // Hundreds of quick navigations: reduced motion turns off the pages' view transitions, which Chromium reports
  // as aborted when the next navigation interrupts one. Any other page error still fails the test.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const design of ['agent-noir', 'agent-coast', 'agent-metro']) await searchTests(page, design);
  await page.goto(`${BASE}/wp-login.php`);
  await page.fill('#user_login', 'admin');
  await page.fill('#user_pass', password);
  await page.click('#wp-submit');
  await page.waitForURL(/wp-admin/);
  await profileTests(page);
  check(errors.length === 0, 'no script errors', errors.join(' | '));
} finally {
  await browser.close();
}
console.log(`${passed} checks passed, ${failures} failed`);
if (failures) process.exit(1);
console.log('✓ search and profiles work');
