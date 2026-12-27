/** Listings and units in the ERP property store: the records, the outbox and its delivery (against the mock ERP). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type mysql from 'mysql2/promise';
import { eq } from 'drizzle-orm';
import { propertyFromPush, startMockErp, type MockErp } from '@dsb/mock-erp';
import { loadTemplate } from '@dsb/renderer';
import {
  agentSchema,
  projectSchema,
  propertySchema,
  type Agent,
  type Project,
  type Property,
  type SiteConfig,
  type SiteContent,
} from '@dsb/schema';
import { registerUser } from '../lib/auth';
import {
  deleteAgent,
  deleteProject,
  deleteProperty,
  etagOf,
  renameAgentLinks,
  renameRefs,
  saveAgent,
  saveProject,
  saveProperty,
} from '../lib/content';
import { decryptSecret } from '../lib/crypto';
import { createDb, type Db } from '../lib/db/index';
import { migrate } from '../lib/db/migrate';
import { erpOutbox, sites } from '../lib/db/schema';
import { assignUnitIds, bothLanguages, erpChanges, erpRecords, ERP_PLUGIN_VERSION } from '../lib/erp-records';
import {
  agentFields,
  blankAgent,
  blankProject,
  blankProperty,
  bulkUnits,
  filterUnits,
  itemPagePath,
  parsePolygon,
  planTotal,
  polygonText,
  renameUnit,
  slugify,
  uniqueSlug,
  withoutUnits,
} from '../lib/content-model';
import { enqueue, flushOutbox, resyncAll, signPush, syncStatus } from '../lib/erp-sync';
import { buildStarterSite, createSite, onboardingSchema, siteForOwner } from '../lib/sites';

process.env.DSB_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
// Test files run in parallel, so this file has a database of its own: <DSB_TEST_DATABASE_URL>_erp.
const url = `${process.env.DSB_TEST_DATABASE_URL ?? 'mysql://dsb:dsb@127.0.0.1:3306/dsb_test'}_erp`;
const manifest = loadTemplate('dev-skyline').manifest;

const answers = onboardingSchema.parse({
  category: 'developer',
  templateId: 'dev-skyline',
  nameEn: 'Noura Homes',
  nameAr: 'نورة هومز',
  phone: '0551234567',
  email: 'sales@noura.example',
  defaultLang: 'en',
});

function starter() {
  const built = buildStarterSite(answers, 'noura-homes');
  if (!built.ok) throw new Error('starter');
  return built.site;
}

const villa = (overrides: Partial<Property> = {}): Omit<Property, 'property_id'> => ({
  slug: 'malqa-villa',
  title: { en: 'Corner villa in Al Malqa', ar: 'فيلا زاوية في الملقا' },
  description: { en: 'Five bedrooms and a garden.', ar: 'خمس غرف نوم وحديقة.' },
  purpose: 'sale',
  price_sar: 3_200_000,
  rent_period: null,
  type: 'villa',
  status: 'available',
  city: { en: 'Riyadh', ar: 'الرياض' },
  district: { en: 'Al Malqa', ar: 'الملقا' },
  bedrooms: 5,
  bathrooms: 6,
  garage: 2,
  driver_room: 1,
  area_sqm: 450,
  land_area_sqm: 600,
  near_park: true,
  features: ['pool', 'elevator'],
  gallery: [],
  floorplans: [],
  featured: false,
  ...overrides,
});

describe('ERP records', () => {
  it('gives every starter unit an ERP id and maps it like the ERP property store expects', () => {
    const { config, content } = starter();
    const units = content.projects.flatMap((p) => p.units);
    expect(units.length).toBeGreaterThan(0);
    expect(units.map((u) => u.property_id)).toEqual(units.map((_, i) => i + 1));

    const records = erpRecords(config, content, manifest.pages);
    expect(records.size).toBe(units.length);
    const first = records.get(1)!;
    expect(first).toMatchObject({
      property_id: 1,
      property_title: 'Noor Heights · مرتفعات النور – T-01',
      city: 'Riyadh · الرياض',
      district: 'Al Malqa · الملقا',
      type: 'Park townhouse · تاون هاوس الحديقة',
      bedrooms: 4,
      area_sqm: 310,
      price_sar: 2_465_000,
      url: '', // no domain until the site is published
    });
    // Words the ERP's client-request matching looks for, in both languages.
    expect(first.status).toContain('For sale · للبيع');
    expect(first.status).toContain('Off plan · على الخارطة');
    // The ERP keeps every field as sent (nothing too long, nothing dropped).
    for (const record of records.values()) expect(propertyFromPush(record)).toMatchObject(record);
  });

  it('maps listings with their type and status words and a link once the site has a domain', () => {
    const { config, content } = starter();
    const withDomain: SiteConfig = { ...config, site: { ...config.site, domain: 'https://noura.example' } };
    const next: SiteContent = { ...content, properties: [{ property_id: 900, ...villa() } as Property] };
    const record = erpRecords(withDomain, next, manifest.pages).get(900)!;
    expect(record).toMatchObject({
      type: 'Villa · فيلا',
      status: 'For sale · للبيع · Available · متاح',
      near_park: true,
      features: 'pool, elevator',
      garage: 2,
      land_area_sqm: 600,
    });
    // dev-skyline has no listing pages: the link goes to the home page.
    expect(record.url).toBe('https://noura.example/en/');
    expect(propertyFromPush(record)).toMatchObject(record);
  });

  it('lists upserts for new or changed records and deletes for removed ones', () => {
    const { config, content } = starter();
    const before = erpRecords(config, content, manifest.pages);
    const changed = structuredClone(content);
    changed.projects[0]!.units[0]!.price_sar += 1000;
    changed.projects[0]!.units.splice(1, 1);
    const events = erpChanges(before, erpRecords(config, changed, manifest.pages));
    expect(events.map((e) => [e.id, e.action])).toEqual([
      [1, 'upsert'],
      [2, 'delete'],
    ]);
    expect(events[0]!.record).toMatchObject({ price_sar: 2_466_000 });
  });

  it('numbers new units after the highest id in use, listings included', () => {
    const { content } = starter();
    const next = structuredClone(content);
    next.properties.push({ property_id: 50, ...villa() } as Property);
    next.projects[0]!.units.push({ ...next.projects[0]!.units[0]!, id: 'NEW-1', property_id: undefined });
    const assigned = assignUnitIds(next);
    expect(assigned.projects[0]!.units.at(-1)!.property_id).toBe(51);
    expect(assignUnitIds(assigned)).toBe(assigned); // nothing to do: same object
  });

  it('joins both languages, the site language first', () => {
    expect(bothLanguages({ en: 'Riyadh', ar: 'الرياض' }, 'ar', 80)).toBe('الرياض · Riyadh');
    expect(bothLanguages({ en: 'Riyadh', ar: '' }, 'ar', 80)).toBe('Riyadh');
    expect(bothLanguages({ en: 'Same', ar: 'Same' }, 'en', 80)).toBe('Same');
    expect(bothLanguages({ en: 'x'.repeat(100), ar: '' }, 'en', 80)).toHaveLength(80);
  });

  it('follows the same push contract version as the bridge', () => {
    const php = readFileSync(join(import.meta.dirname, '../../../packages/bridge-php/php/lib/version.php'), 'utf8');
    expect(php).toContain(`DSB_BRIDGE_PLUGIN_VERSION = '${ERP_PLUGIN_VERSION}'`);
  });

  it('renames and drops builder references to an item', () => {
    const { config } = starter();
    const ref = { ids: ['noor-heights', 'the-crest'] };
    const withRef = structuredClone(config);
    const section = withRef.pages.projects!.sections.find((s) => s.type === 'projects-grid')!;
    section.data.source = ref;
    const renamed = renameRefs(withRef, manifest, 'projects', 'noor-heights', 'noor-park')!;
    expect(renamed.pages.projects!.sections.find((s) => s.type === 'projects-grid')!.data.source).toEqual({
      ids: ['noor-park', 'the-crest'],
    });
    const dropped = renameRefs(renamed, manifest, 'projects', 'the-crest', null)!;
    expect(dropped.pages.projects!.sections.find((s) => s.type === 'projects-grid')!.data.source).toEqual({
      ids: ['noor-park'],
    });
    expect(renameRefs(config, manifest, 'projects', 'nothing', null)).toBeNull();
  });

  it('renames and clears team rows that link to an agent', () => {
    const copper = loadTemplate('agent-copper').manifest;
    const demo = JSON.parse(
      readFileSync(join(import.meta.dirname, '../../../packages/templates/agent-copper/demo/site.json'), 'utf8'),
    ) as { config: SiteConfig };
    const members = (c: SiteConfig) =>
      (c.pages.agents!.sections.find((s) => s.type === 'cp-team')!.data.members as { agent?: string }[]).map(
        (m) => m.agent,
      );
    const renamed = renameAgentLinks(demo.config, copper, 'omar-bakr', 'omar-bakr-jeddah')!;
    expect(members(renamed)).toContain('omar-bakr-jeddah');
    expect(members(renamed)).not.toContain('omar-bakr');
    const cleared = renameAgentLinks(renamed, copper, 'reem-al-harbi', null)!;
    expect(members(cleared)).toEqual(['faisal-al-otaibi', undefined, 'omar-bakr-jeddah', 'noura-al-dossary']);
    expect(renameAgentLinks(demo.config, copper, 'nobody', null)).toBeNull();
  });
});

describe('content model', () => {
  it('makes slugs and new items the schema accepts once named', () => {
    expect(slugify('  Noor Heights — Phase 2 ')).toBe('noor-heights-phase-2');
    expect(slugify('مرتفعات النور')).toBe('');
    expect(uniqueSlug('Noor Heights', ['noor-heights', 'noor-heights-2'])).toBe('noor-heights-3');
    const { content } = starter();
    expect(projectSchema.safeParse(blankProject(content, 'media/cover.jpg')).success).toBe(true);
    expect(propertySchema.safeParse({ ...blankProperty(content), property_id: 1 }).success).toBe(true);
    expect(blankProject(content).slug).toBe('new-project');
    const agent = blankAgent(content);
    expect(agent.slug).toBe('new-agent');
    // A new agent needs a biography and a portrait before it saves.
    expect(agentSchema.safeParse(agent).success).toBe(false);
    const named: Agent = { ...agent, bio: { en: 'Twenty years in Riyadh.', ar: '' }, photo: 'media/team/1.jpg' };
    expect(agentSchema.safeParse(named).success).toBe(true);
    expect(agentFields.map((f) => f.key)).toEqual(expect.arrayContaining(['name', 'slug', 'photo', 'fal', 'areas']));
  });

  it('adds units in bulk without reusing codes, and keeps zones with their units', () => {
    const project = starter().content.projects[0]!;
    const units = bulkUnits(project.units, {
      prefix: 'T-',
      from: 11,
      count: 4,
      digits: 2,
      type: 'th-a',
      area_sqm: 300,
      price_sar: 2_000_000,
    });
    expect(units.map((u) => u.id)).toEqual(['T-13', 'T-14', 'T-15', 'T-16']); // T-11, T-12 exist
    expect(units[0]).toEqual({ id: 'T-13', type: 'th-a', area_sqm: 300, price_sar: 2_000_000, status: 'available' });

    const renamed = renameUnit(project, 0, 'T-01A');
    expect(renamed.masterplan!.zones.some((z) => z.unit === 'T-01A')).toBe(true);
    const fewer = withoutUnits(renamed, new Set(['T-01A', 'T-02']));
    expect(fewer.units).toHaveLength(project.units.length - 2);
    expect(fewer.masterplan!.zones.some((z) => z.unit === 'T-01A' || z.unit === 'T-02')).toBe(false);
    expect(projectSchema.safeParse(fewer).success).toBe(true);

    expect(
      filterUnits(project.units, { status: 'sold', text: 't-' }).every((i) => project.units[i]!.status === 'sold'),
    ).toBe(true);
    expect(filterUnits(project.units, { text: 'a-1' })).toHaveLength(4);
  });

  it('totals payment plans, writes polygons and finds where an item shows', () => {
    expect(
      planTotal({
        name: { en: '', ar: '' },
        milestones: [
          { label: { en: '', ar: '' }, percent: 33.335 },
          { label: { en: '', ar: '' }, percent: 66.665 },
        ],
      }),
    ).toBe(100);
    expect(
      polygonText([
        [10.04, 20],
        [30, 40.06],
        [-5, 120],
      ]),
    ).toBe('10,20 30,40.1 0,100');
    expect(parsePolygon('10,20 30,40.1 0,100')).toEqual([
      [10, 20],
      [30, 40.1],
      [0, 100],
    ]);
    expect(itemPagePath(manifest.pages, { kind: 'project', slug: 'a' })).toBe('projects/a/');
    expect(itemPagePath(manifest.pages, { kind: 'property', slug: 'b', project: 'a' })).toBe('projects/a/');
    expect(itemPagePath(manifest.pages, { kind: 'property', slug: 'b' })).toBe('');
    expect(itemPagePath(['home', 'property'], { kind: 'property', slug: 'b' })).toBe('properties/b/');
    expect(itemPagePath(['home', 'agents', 'agent'], { kind: 'agent', slug: 'c' })).toBe('agents/c/');
    expect(itemPagePath(['home', 'agents'], { kind: 'agent', slug: 'c' })).toBe('agents/');
  });
});

describe('ERP sync with the database', () => {
  let db: Db;
  let pool: mysql.Pool;
  let erp: MockErp;

  beforeAll(async () => {
    ({ db, pool } = createDb(url));
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of [
      'publish_jobs',
      'site_deploy',
      'erp_outbox',
      'site_media',
      'sites',
      'sessions',
      'rate_limits',
      'users',
      'schema_migrations',
    ])
      await pool.query(`DROP TABLE IF EXISTS ${table}`);
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    await migrate(pool, join(import.meta.dirname, '..', 'migrations'));
    erp = await startMockErp();
  });

  afterAll(async () => {
    await erp?.close();
    await pool?.end();
  });

  async function newSite() {
    const user = await registerUser(db, {
      name: 'Noura',
      email: `e${Math.random().toString(36).slice(2)}@example.com`,
      password: 'correct horse battery',
      lang: 'en',
    });
    if (!user.ok) throw new Error(user.error);
    const created = await createSite(db, user.user.id, answers);
    if (!created.ok) throw new Error('site');
    const site = (await siteForOwner(db, created.id, user.user.id))!;
    return { ownerId: user.user.id, site, reload: async () => (await siteForOwner(db, created.id, user.user.id))! };
  }

  /** The ERP knows the site (in production: after the connection in M8). */
  function connect(site: { erpSiteId: string; secretEnc: string }) {
    erp.state.sites.set(site.erpSiteId, {
      id: site.erpSiteId,
      name: site.erpSiteId,
      url: 'http://registered.invalid',
      secret: decryptSecret(site.secretEnc),
      site_uid: crypto.randomUUID(),
      plugin_version: '',
      client: '',
    });
  }

  const outbox = (siteId: string) => db.select().from(erpOutbox).where(eq(erpOutbox.siteId, siteId));
  const stored = (erpSiteId: string) => erp.state.properties.get(erpSiteId) ?? new Map();

  it('queues the starter listings, waits while the site is unknown to the ERP, then delivers them', async () => {
    const { site } = await newSite();
    const unitCount = (site.content as SiteContent).projects.flatMap((p) => p.units).length;
    expect(await outbox(site.id)).toHaveLength(unitCount);

    expect(await flushOutbox(db, site.id, { erpUrl: null })).toMatchObject({ state: 'no-erp', pending: unitCount });

    const waiting = await flushOutbox(db, site.id, { erpUrl: erp.url });
    expect(waiting).toMatchObject({ state: 'waiting', sent: 0, pending: unitCount });
    const rows = await outbox(site.id);
    expect(rows.every((r) => r.lastStatus === 401 && r.attempts === 1 && r.nextAt > new Date())).toBe(true);
    // Not due yet: a normal run sends nothing; the push is signed exactly like the bridge's.
    const pushes = erp.state.pushes.length;
    connect(site);
    expect(await flushOutbox(db, site.id, { erpUrl: erp.url })).toMatchObject({ sent: 0 });
    expect(erp.state.pushes.length).toBe(pushes);

    const done = await flushOutbox(db, site.id, { erpUrl: erp.url, force: true });
    expect(done).toEqual({ state: 'synced', sent: unitCount, pending: 0 });
    expect(stored(site.erpSiteId).size).toBe(unitCount);
    expect(stored(site.erpSiteId).get(1)).toMatchObject({ property_title: 'Noor Heights · مرتفعات النور – T-01' });
    const last = erp.state.pushes.at(-1)!;
    expect(last).toMatchObject({ status: 200, plugin_version: ERP_PLUGIN_VERSION, client: 'dsb-platform/1.0.0' });
    expect(await syncStatus(db, site.id)).toMatchObject({ state: 'synced', pending: 0, failed: 0 });
  });

  it('saves listings and projects, keeps references valid, and the ERP store follows', async () => {
    const { site, reload } = await newSite();
    connect(site);
    await flushOutbox(db, site.id, { erpUrl: erp.url, force: true });
    const units = (site.content as SiteContent).projects[0]!.units.length;

    // A new listing gets the next free ERP id.
    const created = await saveProperty(db, site, null, null, villa({ project: 'noor-heights' }));
    expect(created).toMatchObject({ ok: true, key: String(units + 1), erpChanges: 1 });
    await flushOutbox(db, site.id, { erpUrl: erp.url });
    expect(stored(site.erpSiteId).get(units + 1)).toMatchObject({
      property_title: 'Corner villa in Al Malqa · فيلا زاوية في الملقا',
      price_sar: 3_200_000,
      type: 'Villa · فيلا',
    });

    // Editing over what was loaded; the ERP id cannot be changed from the editor.
    let current = (await reload()).content as SiteContent;
    const listing = current.properties[0]!;
    const edited = await saveProperty(db, site, listing.property_id, etagOf(listing), {
      ...listing,
      property_id: 4242,
      price_sar: 3_100_000,
    });
    expect(edited).toMatchObject({ ok: true, key: String(units + 1) });
    // A second tab still holding the old version is refused.
    const stale = await saveProperty(db, site, listing.property_id, etagOf(listing), listing);
    expect(stale).toMatchObject({ ok: false, reason: 'conflict' });

    // Problems come back relative to the item.
    const bad = await saveProperty(db, site, null, null, villa({ slug: 'other', purpose: 'rent' }));
    expect(bad.ok).toBe(false);
    expect(bad.ok === false && bad.reason === 'invalid' && bad.problems.map((p) => p.path)).toContain('rent_period');
    const duplicate = await saveProperty(db, site, null, null, villa());
    expect(duplicate.ok === false && duplicate.reason === 'invalid' && duplicate.problems[0]!.path).toBe('slug');

    // Renaming a project renames the builder's references and the listings' link to it; units keep their ids,
    // a removed unit leaves the ERP and a new one arrives with a new id.
    const builderConfig = structuredClone((await reload()).config) as SiteConfig;
    builderConfig.pages.projects!.sections.find((s) => s.type === 'projects-grid')!.data.source = {
      ids: ['noor-heights'],
    };
    await db.update(sites).set({ config: builderConfig }).where(eq(sites.id, site.id));
    current = (await reload()).content as SiteContent;
    const project: Project = structuredClone(current.projects[0]!);
    const etag = etagOf(project);
    project.slug = 'noor-park';
    const removed = project.units.splice(1, 1)[0]!;
    // A masterplan zone may not point to a unit that is gone.
    const zones = project.masterplan!.zones;
    expect(await saveProject(db, site, 'noor-heights', etag, project)).toMatchObject({
      ok: false,
      problems: [{ path: `masterplan.zones.${zones.findIndex((z) => z.unit === removed.id)}.unit` }],
    });
    project.masterplan!.zones = zones.filter((z) => z.unit !== removed.id);
    project.units.push({ ...project.units[0]!, id: 'Z-99', property_id: 1 }); // the client's id is ignored
    project.units[0]!.price_sar = 2_500_000;
    const renamed = await saveProject(db, site, 'noor-heights', etag, project);
    expect(renamed).toMatchObject({ ok: true, key: 'noor-park', erpChanges: 3, revision: 1 });
    const after = await reload();
    const content = after.content as SiteContent;
    expect(content.properties[0]!.project).toBe('noor-park');
    expect(content.projects[0]!.units.at(-1)).toMatchObject({ id: 'Z-99', property_id: units + 2 });
    expect(
      (after.config as SiteConfig).pages.projects!.sections.find((s) => s.type === 'projects-grid')!.data.source,
    ).toEqual({ ids: ['noor-park'] });

    await flushOutbox(db, site.id, { erpUrl: erp.url });
    const store = stored(site.erpSiteId);
    expect(store.has(removed.property_id!)).toBe(false);
    expect(store.get(units + 2)).toMatchObject({ property_title: 'Noor Heights · مرتفعات النور – Z-99' });
    expect(store.get(1)).toMatchObject({ price_sar: 2_500_000 });

    // Deleting the project removes its units from the ERP and clears the listing's link.
    expect(await deleteProject(db, site, 'noor-park')).toMatchObject({ ok: true });
    expect(((await reload()).content as SiteContent).properties[0]!.project).toBeUndefined();
    expect(await deleteProperty(db, site, units + 1)).toMatchObject({ ok: true });
    await flushOutbox(db, site.id, { erpUrl: erp.url });
    expect(store.size).toBe(0);
    expect(await deleteProperty(db, site, units + 1)).toMatchObject({ ok: false, reason: 'not-found' });
  });

  it('saves agents, links listings to them and keeps the links when one is renamed or deleted', async () => {
    const { site, reload } = await newSite();
    const agent: Agent = {
      ...blankAgent(site.content as SiteContent, 'media/team/1.jpg'),
      slug: 'huda-al-shehri',
      name: { en: 'Huda Al-Shehri', ar: 'هدى الشهري' },
      bio: { en: 'Family homes in north Riyadh.', ar: 'منازل عائلية شمال الرياض.' },
      fal: '1100000999',
      phone: '+966500000099',
    };
    expect(await saveAgent(db, site, null, null, agent)).toMatchObject({ ok: true, key: 'huda-al-shehri' });
    // Same address twice, a broken licence: problems relative to the agent.
    const twice = await saveAgent(db, site, null, null, agent);
    expect(twice.ok === false && twice.reason === 'invalid' && twice.problems[0]!.path).toBe('slug');
    const bad = await saveAgent(db, site, null, null, { ...agent, slug: 'other', fal: '12' });
    expect(bad.ok === false && bad.reason === 'invalid' && bad.problems.map((p) => p.path)).toContain('fal');
    // A listing may only name an agent that exists.
    const orphan = await saveProperty(db, site, null, null, villa({ agent: 'nobody' }));
    expect(orphan.ok === false && orphan.reason === 'invalid' && orphan.problems.map((p) => p.path)).toContain('agent');
    const listed = await saveProperty(db, site, null, null, villa({ agent: 'huda-al-shehri' }));
    expect(listed).toMatchObject({ ok: true });

    // Renamed: the listing follows. Saved over an old version: refused.
    let stored = ((await reload()).content as SiteContent).agents[0]!;
    const renamed = await saveAgent(db, site, 'huda-al-shehri', etagOf(stored), { ...stored, slug: 'huda' });
    expect(renamed).toMatchObject({ ok: true, key: 'huda', erpChanges: 0 });
    expect(await saveAgent(db, site, 'huda', etagOf(stored), stored)).toMatchObject({ ok: false, reason: 'conflict' });
    let content = (await reload()).content as SiteContent;
    expect(content.properties.find((p) => p.slug === 'malqa-villa')?.agent).toBe('huda');
    stored = content.agents[0]!;
    expect(stored).toMatchObject({ slug: 'huda', fal: '1100000999' });

    // Deleted: the listing stays, without an agent.
    expect(await deleteAgent(db, site, 'huda')).toMatchObject({ ok: true });
    content = (await reload()).content as SiteContent;
    expect(content.agents).toEqual([]);
    expect(content.properties.find((p) => p.slug === 'malqa-villa')?.agent).toBeUndefined();
    expect(await deleteAgent(db, site, 'huda')).toMatchObject({ ok: false, reason: 'not-found' });
  });

  it('retries after ERP errors with growing pauses, and marks refused changes as failed', async () => {
    const { site } = await newSite();
    connect(site);
    erp.state.failures = { status: 503, code: 'error', times: 1 };
    const retrying = await flushOutbox(db, site.id, { erpUrl: erp.url });
    expect(retrying.state).toBe('retrying');
    const row = (await outbox(site.id))[0]!;
    expect(row.lastStatus).toBe(503);
    expect(row.nextAt.getTime() - Date.now()).toBeGreaterThan(50_000);
    expect((await syncStatus(db, site.id)).state).toBe('retrying');

    erp.state.failures = { status: 422, code: 'invalid', times: 1 };
    const failed = await flushOutbox(db, site.id, { erpUrl: erp.url, force: true });
    expect(failed.state).toBe('failed');
    expect(await syncStatus(db, site.id)).toMatchObject({ state: 'failed', error: 'Simulated failure.' });
    expect((await syncStatus(db, site.id)).failed).toBeGreaterThan(0);
    // Refused rows are not sent by the scheduled run, only when asked again.
    const pushes = erp.state.pushes.length;
    await db
      .update(erpOutbox)
      .set({ nextAt: new Date(0) })
      .where(eq(erpOutbox.siteId, site.id));
    expect(await flushOutbox(db, site.id, { erpUrl: erp.url })).toMatchObject({ sent: 0 });
    expect(erp.state.pushes.length).toBe(pushes);
    expect(await flushOutbox(db, site.id, { erpUrl: erp.url, force: true })).toMatchObject({ state: 'synced' });
  });

  it('keeps a change made while its older version was being sent, and sends it next', async () => {
    const { site } = await newSite();
    connect(site);
    await flushOutbox(db, site.id, { erpUrl: erp.url, force: true });
    await enqueue(db, site.id, [{ id: 1, action: 'upsert', record: { property_id: 1, price_sar: 1 } }]);
    let raced = false;
    const racingFetch: typeof fetch = async (input, init) => {
      if (!raced) {
        raced = true;
        await enqueue(db, site.id, [{ id: 1, action: 'upsert', record: { property_id: 1, price_sar: 2 } }]);
      }
      return fetch(input, init);
    };
    const result = await flushOutbox(db, site.id, { erpUrl: erp.url, fetch: racingFetch });
    expect(result).toEqual({ state: 'synced', sent: 2, pending: 0 });
    expect(stored(site.erpSiteId).get(1)).toMatchObject({ price_sar: 2 });
  });

  it('can put every record in the outbox again, and signs like the bridge', async () => {
    const { site } = await newSite();
    connect(site);
    await flushOutbox(db, site.id, { erpUrl: erp.url, force: true });
    erp.state.properties.delete(site.erpSiteId);
    const count = await resyncAll(db, site.id);
    // The same body within the same second is a replay to the ERP (409, tried again 2 s later).
    const again = await flushOutbox(db, site.id, { erpUrl: erp.url });
    if (again.state === 'retrying') await new Promise((resolve) => setTimeout(resolve, 2100));
    await flushOutbox(db, site.id, { erpUrl: erp.url });
    expect(stored(site.erpSiteId).size).toBe(count);
    expect(signPush('secret', '1700000000', '{}')).toBe(
      'sha256=' + (await import('node:crypto')).createHmac('sha256', 'secret').update('1700000000.{}').digest('hex'),
    );
  });
});
