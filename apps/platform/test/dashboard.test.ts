/** The site dashboard: filters, files in and out, and its changes to a stored site (against MariaDB/MySQL). */
import { createHmac } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type mysql from 'mysql2/promise';
import { loadBuilderTemplate, loadTemplate } from '@dsb/renderer';
import { validateSite, type Property, type SiteConfig, type SiteContent } from '@dsb/schema';
import { registerUser } from '../lib/auth';
import { saveConfig } from '../lib/builder';
import { newSection } from '../lib/builder-model';
import {
  bulkProperties,
  changePlace,
  deleteAgency,
  importProperties,
  saveAgency,
  saveTaxonomies,
  taxonomiesEtag,
} from '../lib/dashboard/content-ops';
import { TEXTS } from '../lib/dashboard/i18n';
import {
  filterProperties,
  names,
  parseCsv,
  placeRows,
  showcases,
  showcaseSection,
  toCsv,
} from '../lib/dashboard/model';
import { invoiceTotal, isOverdue } from '../lib/dashboard/records';
import {
  addSamples,
  changeLeads,
  countView,
  deletePackage,
  listInvoices,
  listLeads,
  listPackages,
  receiveLeads,
  saveInvoice,
  saveLead,
  savePackage,
  siteNumbers,
} from '../lib/dashboard/store';
import {
  backup,
  phpUnserialize,
  propertiesCsv,
  propertiesFromCsv,
  propertiesFromWxr,
  sectionsFromElementor,
} from '../lib/dashboard/transfer';
import { addWebhook, listWebhooks, notify, setWebhookActive } from '../lib/dashboard/webhooks';
import { customizerDat, elementorTemplate, phpSerialize, wxr } from '../lib/dashboard/wp-export';
import { createDb, type Db } from '../lib/db/index';
import { migrate } from '../lib/db/migrate';
import { renderPreview } from '../lib/preview';
import { createSite, onboardingSchema, siteForOwner, siteMediaFiles } from '../lib/sites';

process.env.DSB_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
process.env.DSB_ALLOW_PRIVATE_HOSTS = '1';
const url = `${process.env.DSB_TEST_DATABASE_URL ?? 'mysql://dsb:dsb@127.0.0.1:3306/dsb_test'}_builder`;
const designsRoot = resolve(import.meta.dirname, '../../../wordpress/dealstate-theme/dist/designs');
const read = (...path: string[]) => readFileSync(join(designsRoot, ...path), 'utf8');
const demo = (id: string) => {
  const { manifest } = loadTemplate(id);
  const checked = validateSite(JSON.parse(read(id, 'demo', 'site.json')), manifest, 'draft');
  if (!checked.ok) throw new Error(JSON.stringify(checked.problems));
  return { manifest, ...checked.value };
};
const CREATED = '2026-01-10T00:00:00.000Z';

describe('listing filters', () => {
  const list = demo('agent-houzez-crm-blue').content.properties.map((p, i) => ({
    ...p,
    created_at: `2026-02-${String(i + 1).padStart(2, '0')}T08:00:00.000Z`,
  }));
  const ids = (filter: Parameters<typeof filterProperties>[1]) =>
    filterProperties(list, filter, CREATED).map((p) => p.property_id);

  it('finds by id, city, type, status, offer, featured and words in either language', () => {
    const first = list[0]!;
    expect(ids({ id: String(first.property_id) })).toEqual([first.property_id]);
    for (const [filter, test] of [
      [{ city: first.city.en }, (p: Property) => p.city.en === first.city.en],
      [{ type: 'apartment' }, (p: Property) => p.type === 'apartment'],
      [{ status: 'reserved' }, (p: Property) => p.status === 'reserved'],
      [{ purpose: 'rent' }, (p: Property) => p.purpose === 'rent'],
      [{ featured: 'yes' }, (p: Property) => p.featured],
      [{ q: first.district.ar }, (p: Property) => p.district.ar.includes(first.district.ar)],
    ] as const) {
      const wanted = list.filter(test as (p: Property) => boolean).map((p) => p.property_id);
      expect(wanted.length, JSON.stringify(filter)).toBeGreaterThan(0);
      expect(ids(filter).sort(), JSON.stringify(filter)).toEqual(wanted.sort());
    }
  });

  it('finds by the day added, both ends included, and counts undated ones from the site’s first day', () => {
    expect(ids({ from: '2026-02-02', to: '2026-02-03' })).toHaveLength(2);
    const { created_at: _none, ...undated } = list[0]!;
    expect(filterProperties([undated], { to: '2026-01-10' }, CREATED)).toHaveLength(1);
    expect(filterProperties([undated], { from: '2026-01-11' }, CREATED)).toHaveLength(0);
  });

  it('sorts by date, price and title', () => {
    expect(ids({})[0]).toBe(list.at(-1)!.property_id);
    const prices = filterProperties(list, { sort: 'price-asc' }, CREATED).map((p) => p.price_sar);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('a base type also finds the site’s own types built on it', () => {
    const own = [{ ...list[0]!, type: 'villa' as const, subtype: 'beach_house' }];
    expect(filterProperties(own, { type: 'villa' }, CREATED)).toHaveLength(1);
    expect(filterProperties(own, { type: 'beach_house' }, CREATED)).toHaveLength(1);
    const all = names({ types: [{ key: 'beach_house', base: 'villa', label: { en: 'Beach', ar: 'شاطئ' } }] });
    expect(all.types.find((x) => x.key === 'beach_house')).toMatchObject({ own: true, base: 'villa' });
  });
});

describe('texts and money', () => {
  it('every text is there in English and Arabic, with the same places to fill in', () => {
    for (const [key, [en, ar]] of Object.entries(TEXTS as Record<string, readonly [string, string]>)) {
      const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(en && ar, key).toBeTruthy();
      expect(holes(ar), key).toEqual(holes(en));
    }
  });
  it('adds VAT to the halala and knows what is late', () => {
    expect(invoiceTotal({ amountSar: 199, vatPercent: 15 })).toEqual({ vat: 29.85, total: 228.85 });
    expect(isOverdue({ status: 'sent', dueOn: '2026-03-01' }, '2026-03-02')).toBe(true);
    expect(isOverdue({ status: 'sent', dueOn: '2026-03-02' }, '2026-03-02')).toBe(false);
    expect(isOverdue({ status: 'paid', dueOn: '2026-03-01' }, '2026-03-02')).toBe(false);
  });
});

describe('CSV', () => {
  it('reads back quotes, commas, line breaks and Arabic', () => {
    const rows = [['a "quoted", text', 'سطر\nثانٍ', '', '5']];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it('writes text a spreadsheet would run as a formula so that it stays text', () => {
    expect(parseCsv(toCsv([['=HYPERLINK("x")', '+1+cmd', '@x', '+966500000000', -5]]))).toEqual([
      ['\'=HYPERLINK("x")', "'+1+cmd", "'@x", '+966500000000', '-5'],
    ]);
  });
  it('listings come back the same', () => {
    const { properties } = demo('agent-houzez-crm-blue').content;
    const rows = propertiesFromCsv(propertiesCsv(properties))!;
    const clean = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
    rows.forEach((row, i) => expect(clean({ ...properties[i], ...row })).toEqual(clean(properties[i])));
    expect(propertiesFromCsv('one,two\r\n1,2')).toBeNull();
  });
});

describe('WordPress and Elementor files', () => {
  const designs = readdirSync(designsRoot).filter((id) => {
    try {
      return Boolean(read(id, 'demo-import', 'content.xml'));
    } catch {
      return false;
    }
  });

  it('PHP values survive the round trip', () => {
    const value = { a: ['نص', 1, 2.5, true, null], b: { c: 'x"y;z' } };
    expect(phpUnserialize(phpSerialize(value))).toEqual(value);
  });

  it.each(designs)('%s: Elementor templates equal the theme’s own, and come back as the same sections', (id) => {
    const { config, manifest } = demo(id);
    // The theme's files name the design's images by their address there; the export is told to do the same.
    const theme = (page: string) => JSON.parse(read(id, 'elementor', `${page}.json`)) as { content: unknown };
    for (const page of Object.keys(config.pages)) {
      const file = theme(page);
      const base = /(https?:[^"]*?\/)media\//.exec(JSON.stringify(file).replaceAll('\\/', '/'))?.[1] ?? '';
      const made = elementorTemplate(config, manifest, page, (ref) => `${base}${ref}`);
      expect(JSON.parse(JSON.stringify(made)), `${id} ${page}`).toEqual(file);
      const back = sectionsFromElementor(file, manifest);
      expect(back.skipped).toBe(0);
      const sections = config.pages[page as 'home']!.sections;
      expect(back.sections.map((s) => [s.uid, s.type, s.enabled])).toEqual(
        sections.map((s) => [s.uid, s.type, s.enabled]),
      );
    }
  });

  it.each(designs)('%s: content.xml and customizer.dat equal the theme’s demo package', (id) => {
    const { config, content, manifest } = demo(id);
    const theirs = read(id, 'demo-import', 'content.xml');
    const mine = wxr({
      config,
      content,
      manifest,
      media: (ref) => ref,
      elementorMedia: (ref) =>
        `https://your-site.example/wp-content/themes/dealstate-theme/dist/designs/${id}/demo/${ref}`,
      url: 'https://example.com',
    });
    const posts = (xml: string) =>
      (xml.match(/<item>[\s\S]*?<\/item>/g) ?? []).map((item) => {
        const one = (tag: string) =>
          new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)
            .exec(item)?.[1]
            ?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
        const metas = [
          ...item.matchAll(/<wp:meta_key>([\s\S]*?)<\/wp:meta_key>\s*<wp:meta_value>([\s\S]*?)<\/wp:meta_value>/g),
        ]
          .map(([, k = '', v = '']) => [k, v].map((x) => x.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')))
          .filter(([k]) => !k!.startsWith('_dsb_demo'))
          // PHP writes an empty object as [], and reads both as the same empty array.
          .map(([k, v]) => [k, k === '_dsb_sections' ? v!.replaceAll('{}', '[]') : v]);
        return {
          type: one('wp:post_type'),
          slug: one('wp:post_name'),
          title: one('title'),
          terms: [...item.matchAll(/<category domain="([^"]+)" nicename="([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}`),
          metas,
        };
      });
    const [a, b] = [posts(mine), posts(theirs)];
    expect(a.map((p) => `${p.type}/${p.slug}`)).toEqual(b.map((p) => `${p.type}/${p.slug}`));
    a.forEach((post, i) => expect(post, `${id} ${post.slug}`).toEqual(b[i]));
    expect(phpUnserialize(customizerDat(config, id))).toEqual(
      phpUnserialize(read(id, 'demo-import', 'customizer.dat')),
    );
  });

  it('listings of a WordPress export come back with both languages', () => {
    const id = 'agent-houzez-crm-blue';
    const { content } = demo(id);
    const rows = propertiesFromWxr(read(id, 'demo-import', 'content.xml'));
    expect(rows).toHaveLength(content.properties.length);
    rows.forEach((row, i) => {
      const p = content.properties[i]!;
      expect(row).toMatchObject({
        title: p.title,
        city: p.city,
        price_sar: p.price_sar,
        type: p.type,
        purpose: p.purpose,
        status: p.status,
        bedrooms: p.bedrooms,
        gallery: p.gallery,
        featured: p.featured,
      });
    });
  });
});

describe('reviews and partners', () => {
  it('every design can show both', () => {
    const root = resolve(import.meta.dirname, '../../../packages/templates');
    for (const id of readdirSync(root).filter((d) => /^(agent|dev)-/.test(d))) {
      const { manifest } = loadBuilderTemplate(id);
      for (const what of ['reviews', 'partners'] as const)
        expect(showcaseSection(manifest, what), `${id} ${what}`).toBeTruthy();
    }
  });
});

describe('a stored site', () => {
  let db: Db;
  let pool: mysql.Pool;
  let ownerId: number;
  let id: string;
  const site = async () => (await siteForOwner(db, id, ownerId))!;
  const preview = async (path: string) =>
    String((await renderPreview({ ...(await site()), media: () => siteMediaFiles(db, id) })).get(path));
  const content = async () => (await site()).content as SiteContent;
  const good = async (result: Promise<{ ok: boolean }>) => {
    const done = await result;
    expect(done, JSON.stringify(done)).toMatchObject({ ok: true });
  };

  beforeAll(async () => {
    ({ db, pool } = createDb(url));
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    const [tables] = await pool.query<mysql.RowDataPacket[]>('SHOW TABLES');
    for (const row of tables) await pool.query(`DROP TABLE IF EXISTS \`${Object.values(row)[0]}\``);
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    await migrate(pool, join(import.meta.dirname, '../migrations'));
    const user = await registerUser(db, {
      name: 'Dash',
      email: 'dash@example.com',
      password: 'long enough password',
      lang: 'en',
    });
    if (!user.ok) throw new Error('user');
    ownerId = user.user.id;
    const made = await createSite(
      db,
      ownerId,
      onboardingSchema.parse({
        category: 'agent',
        templateId: 'agent-houzez-crm-blue',
        nameEn: 'Noura Homes',
        nameAr: 'نورة هومز',
        phone: '0551234567',
        email: 'sales@noura.example',
      }),
    );
    if (!made.ok) throw new Error(JSON.stringify(made));
    id = made.id;
  });
  afterAll(async () => pool?.end());

  it('changes many listings at once, and the preview shows it', async () => {
    const [a, b] = (await content()).properties;
    const ids = [a!.property_id, b!.property_id];
    await good(bulkProperties(db, await site(), ids, { action: 'status', value: 'sold' }));
    await good(bulkProperties(db, await site(), ids, { action: 'featured', value: false }));
    for (const p of (await content()).properties.filter((x) => ids.includes(x.property_id)))
      expect(p).toMatchObject({ status: 'sold', featured: false });
    const page = await preview(`en/properties/${a!.slug}/index.html`);
    expect(page).toMatch(/Sold/);
    await good(bulkProperties(db, await site(), [b!.property_id], { action: 'delete' }));
    expect((await content()).properties.some((p) => p.property_id === b!.property_id)).toBe(false);
    expect(await bulkProperties(db, await site(), [999_999], { action: 'delete' })).toMatchObject({ ok: false });
  });

  it('keeps own names, refuses a stale save, and takes removed ones off the listings', async () => {
    const etag = taxonomiesEtag(await content());
    const taxonomies = {
      statuses: [{ key: 'coming_soon', base: 'reserved', label: { en: 'Coming soon', ar: 'قريباً' } }],
      labels: [{ key: 'hot', label: { en: 'Hot', ar: 'مميز' } }],
    };
    await good(saveTaxonomies(db, await site(), etag, taxonomies, []));
    expect(await saveTaxonomies(db, await site(), etag, {}, [])).toMatchObject({ ok: false, reason: 'conflict' });
    const target = (await content()).properties[0]!.property_id;
    await good(bulkProperties(db, await site(), [target], { action: 'status', value: 'coming_soon' }));
    await good(bulkProperties(db, await site(), [target], { action: 'label', value: 'hot' }));
    expect((await content()).properties[0]).toMatchObject({
      status: 'reserved',
      substatus: 'coming_soon',
      labels: ['hot'],
    });
    await good(saveTaxonomies(db, await site(), taxonomiesEtag(await content()), {}, []));
    const after = (await content()).properties[0]!;
    expect(after.status).toBe('reserved');
    expect(after).not.toHaveProperty('substatus');
    expect(after).not.toHaveProperty('labels');
  });

  it('renames a city wherever it is used', async () => {
    const used = placeRows(await content()).find((r) => r.kind === 'city' && r.used)!;
    await good(changePlace(db, await site(), 'city', used.name.en, { en: 'Newtown', ar: 'المدينة الجديدة' }));
    const now = await content();
    expect(now.properties.filter((p) => p.city.en === 'Newtown')).toHaveLength(used.used);
    expect(JSON.stringify(now.properties)).not.toContain(`"${used.name.en}"`);
  });

  it('agencies: renaming carries along, deleting leaves agents and listings', async () => {
    const north = { slug: 'north', name: { en: 'North', ar: 'الشمال' } };
    await good(saveAgency(db, await site(), null, null, north));
    const before = await content();
    before.agents[0]!.agency = 'north';
    await pool.query('UPDATE sites SET content = ? WHERE id = ?', [JSON.stringify(before), id]);
    const { etagOf } = await import('../lib/content');
    const etag = etagOf((await content()).agencies![0]!);
    await good(saveAgency(db, await site(), 'north', etag, { ...north, slug: 'northern' }));
    expect((await content()).agents[0]!.agency).toBe('northern');
    await good(deleteAgency(db, await site(), 'northern'));
    expect((await content()).agents[0]).not.toHaveProperty('agency');
    expect((await content()).agents).toHaveLength(before.agents.length);
  });

  it('imports a file whole or not at all', async () => {
    const before = await content();
    const first = before.properties[0]!;
    const csv = (price: string) =>
      propertiesFromCsv(
        `property_id,title_en,title_ar,price_sar,city_en,city_ar,district_en,district_ar,description_en,description_ar,area_sqm\r\n${first.property_id},${first.title.en},${first.title.ar},777000\r\n,New villa,فيلا جديدة,${price},Riyadh,الرياض,Olaya,العليا,Text,نص,300`,
      )!;
    // The first row has fewer cells than the header: what is empty there is empty in the listing.
    const bad = await importProperties(db, await site(), csv('-5'));
    expect(bad).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await content()).toEqual(before);
  });

  it('a CSV of the site changes prices and adds listings', async () => {
    const before = await content();
    const rows = parseCsv(propertiesCsv(before.properties));
    const price = rows[0]!.indexOf('price_sar');
    rows[1]![price] = '777000';
    const added = [...rows[1]!];
    added[rows[0]!.indexOf('property_id')] = '';
    added[rows[0]!.indexOf('title_en')] = 'Copied villa';
    await good(importProperties(db, await site(), propertiesFromCsv(toCsv([...rows, added]))!));
    const after = await content();
    expect(after.properties).toHaveLength(before.properties.length + 1);
    expect(after.properties[0]!.price_sar).toBe(777_000);
    const slugs = after.properties.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('reviews live in the pages: what the dashboard adds is a block of the builder', async () => {
    const { manifest } = loadBuilderTemplate('agent-houzez-crm-blue');
    const row = await site();
    const config = structuredClone(row.config) as SiteConfig;
    const def = manifest.sections.find((s) => s.type === showcaseSection(manifest, 'partners'))!;
    const section = newSection(def, config.pages.home!.sections, config);
    const list = Object.entries(def.fields).find(([, f]) => f.kind === 'list')![0];
    section.data = {
      ...section.data,
      [list]: [{ logo: config.brand.logo.dark, name: { en: 'Partner One', ar: 'الشريك الأول' } }],
    };
    config.pages.home!.sections.splice(-1, 0, section);
    const saved = await saveConfig(db, row, row.revision, config);
    expect(saved, JSON.stringify(saved)).toMatchObject({ ok: true });
    const found = showcases((await site()).config as SiteConfig, manifest, 'partners');
    expect(found.some((p) => p.page === 'home' && p.type === def.type)).toBe(true);
    expect(await preview('en/index.html')).toContain('Partner One');
  });

  it('a backup holds the whole site', async () => {
    const row = await site();
    const saved = JSON.parse(
      JSON.stringify(backup({ config: row.config as SiteConfig, content: row.content as SiteContent })),
    );
    expect(saved).toMatchObject({
      kind: 'dealstate-site',
      config: { site: { template: { id: 'agent-houzez-crm-blue' } } },
    });
    expect(saved.content).toEqual(row.content);
  });

  it('enquiries: from the site once each, by hand checked, in the numbers', async () => {
    const sent = [
      {
        id: 7,
        lead: {
          at: Math.floor(Date.now() / 1000),
          lang: 'en',
          purpose: 'contact',
          contact: { name: 'Sara', phone: '+966500000001', email: '' },
          answers: [{ name: 'message', kind: 'textarea', label: { en: 'Message', ar: 'رسالة' }, value: 'Hello' }],
          context: { property: '1' },
          page: 'https://noura.example/en/properties/x/',
        },
      },
    ];
    expect(await receiveLeads(db, id, sent)).toHaveLength(1);
    expect(await receiveLeads(db, id, sent)).toHaveLength(0);
    expect(await listLeads(db, id)).toEqual([
      expect.objectContaining({ name: 'Sara', message: 'Hello', propertyId: 1, status: 'new', source: 'website' }),
    ]);
    expect(await saveLead(db, id, null, { name: '', phone: '' })).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await saveLead(db, id, null, { name: 'Omar', phone: '0550000000' })).toMatchObject({ ok: true });
    await countView(db, id, '/en/');
    await countView(db, id, '/en/');
    expect(await siteNumbers(db, id)).toMatchObject({
      views: 2,
      leads: 2,
      newLeads: 2,
      top: [{ path: '/en/', views: 2 }],
    });
    const all = await listLeads(db, id);
    await changeLeads(
      db,
      'another-site',
      all.map((l) => l.id),
      'delete',
    );
    expect(await listLeads(db, id)).toHaveLength(2);
    await changeLeads(
      db,
      id,
      all.map((l) => l.id),
      { status: 'won' },
    );
    expect((await siteNumbers(db, id)).newLeads).toBe(0);
  });

  it('packages and invoices: numbers in order, none twice, invoices outlive their package', async () => {
    await addSamples(db, id, 'billing');
    const [pack] = await listPackages(db, id);
    expect(pack).toBeTruthy();
    const year = new Date().getUTCFullYear();
    const make = (more: object = {}) =>
      saveInvoice(db, id, null, {
        customer: 'Omar',
        amountSar: 100,
        issuedOn: `${year}-03-01`,
        status: 'sent',
        packageId: pack!.id,
        ...more,
      });
    expect(await make()).toMatchObject({ ok: true });
    const numbers = (await listInvoices(db, id)).map((i) => i.number).sort();
    expect(numbers).toEqual([`INV-${year}-0001`, `INV-${year}-0002`]);
    expect(await make({ number: numbers[0] })).toMatchObject({ ok: false, errors: { number: 'taken' } });
    expect(await savePackage(db, id, null, { nameEn: '', nameAr: '', priceSar: -1 })).toMatchObject({ ok: false });
    await deletePackage(db, id, pack!.id);
    expect(await listInvoices(db, id)).toHaveLength(2);
  });

  describe('webhooks', () => {
    let server: Server;
    let address = '';
    const got: { headers: Record<string, unknown>; body: string }[] = [];
    beforeAll(async () => {
      server = createServer((request, response) => {
        let body = '';
        request.on('data', (part) => (body += part));
        request.on('end', () => {
          got.push({ headers: request.headers, body });
          response.writeHead(got.length > 1 ? 500 : 200).end();
        });
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      address = `http://127.0.0.1:${(server.address() as { port: number }).port}/hook`;
    });
    afterAll(() => void server?.close());

    it('are signed, only for the events asked, and show how the last one went', async () => {
      const added = await addWebhook(db, id, { url: address, events: ['lead.created'] });
      if (!added.ok) throw new Error(added.code);
      await notify(db, id, 'property.created', {});
      expect(got).toHaveLength(0);
      await notify(db, id, 'lead.created', { name: 'Sara' });
      expect(got).toHaveLength(1);
      const { headers, body } = got[0]!;
      expect(JSON.parse(body)).toMatchObject({ event: 'lead.created', data: { name: 'Sara' } });
      const signature = createHmac('sha256', added.secret)
        .update(`${headers['x-dealstate-timestamp']}.${body}`)
        .digest('hex');
      expect(String(headers['x-dealstate-signature'])).toContain(signature);
      expect(await listWebhooks(db, id)).toMatchObject([{ lastStatus: 200, lastError: null }]);
      expect(JSON.stringify(await listWebhooks(db, id))).not.toContain(added.secret);
      await notify(db, id, 'lead.created', {});
      expect(await listWebhooks(db, id)).toMatchObject([{ lastStatus: 500, lastError: 'HTTP 500' }]);
      await setWebhookActive(db, id, added.id, false);
      await notify(db, id, 'lead.created', {});
      expect(got).toHaveLength(2);
    });

    it('refuse unsafe addresses', async () => {
      delete process.env.DSB_ALLOW_PRIVATE_HOSTS;
      try {
        for (const bad of ['http://example.com/x', 'ftp://example.com', 'https://user:pass@example.com', 'nope'])
          expect(await addWebhook(db, id, { url: bad, events: ['lead.created'] }), bad).toMatchObject({ code: 'url' });
        const inside = await addWebhook(db, id, { url: 'https://127.0.0.1/x', events: ['lead.created'] });
        if (inside.ok) {
          const before = got.length;
          await notify(db, id, 'lead.created', {});
          expect(got).toHaveLength(before);
          expect((await listWebhooks(db, id)).at(-1)!.lastError).toBeTruthy();
        }
      } finally {
        process.env.DSB_ALLOW_PRIVATE_HOSTS = '1';
      }
    });
  });
});
