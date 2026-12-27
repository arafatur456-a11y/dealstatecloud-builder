/** The builder: its pure model, saving with revisions, and the media library (against MariaDB/MySQL). */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type mysql from 'mysql2/promise';
import { loadTemplate } from '@dsb/renderer';
import { sectionDataSchema, validateSite, type SiteConfig } from '@dsb/schema';
import { registerUser } from '../lib/auth';
import { addMedia, deleteMedia, listMedia, readMediaFile, saveConfig } from '../lib/builder';
import {
  addableSections,
  blankValue,
  getAt,
  keepLockedParts,
  mediaRefs,
  moveItem,
  newListItem,
  newSection,
  newUid,
  pageFromPath,
  pagePath,
  setAt,
  siteFieldGroups,
  siteFieldValue,
} from '../lib/builder-model';
import { createDb, type Db } from '../lib/db/index';
import { migrate } from '../lib/db/migrate';
import { sniffImage, sniffUpload, uploadPath } from '../lib/media';
import { renderPreview } from '../lib/preview';
import { buildStarterSite, createSite, onboardingSchema, siteForOwner, siteMediaFiles } from '../lib/sites';

process.env.DSB_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
// Test files run in parallel, so this file has a database of its own: <DSB_TEST_DATABASE_URL>_builder.
const url = `${process.env.DSB_TEST_DATABASE_URL ?? 'mysql://dsb:dsb@127.0.0.1:3306/dsb_test'}_builder`;
const manifest = loadTemplate('dev-skyline').manifest;

const answers = onboardingSchema.parse({
  category: 'developer',
  templateId: 'dev-skyline',
  nameEn: 'Noura Homes',
  nameAr: 'نورة هومز',
  phone: '0551234567',
  email: 'sales@noura.example',
});

function starter() {
  const built = buildStarterSite(answers, 'noura-homes');
  if (!built.ok) throw new Error('starter');
  return built.site;
}

// Smallest valid files of each type.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0]);

describe('builder model', () => {
  it('reads and writes nested values without touching the original', () => {
    const root = { a: { b: [1, 2, 3] }, c: 1 };
    const next = setAt(root, ['a', 'b', 1], 9);
    expect(next).toEqual({ a: { b: [1, 9, 3] }, c: 1 });
    expect(root.a.b[1]).toBe(2);
    expect(getAt(next, ['a', 'b', 1])).toBe(9);
    expect(setAt(root, ['c'], undefined)).toEqual({ a: { b: [1, 2, 3] } });
    expect(setAt(root, ['a', 'b', 0], undefined)).toEqual({ a: { b: [2, 3] }, c: 1 });
    expect(setAt({}, ['x', 'y'], 1)).toEqual({ x: { y: 1 } });
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
  });

  it('starts every section of the design as a valid draft, with ids unique on the page', () => {
    const { config } = starter();
    for (const def of manifest.sections) {
      const section = newSection(def, [{ uid: `${def.type}-2`, type: def.type, enabled: true, data: {} }], config);
      expect(section.uid).toBe(`${def.type.slice(0, 24)}-3`);
      const parsed = sectionDataSchema(def, { languages: ['en', 'ar'], mode: 'draft' }).safeParse(section.data);
      expect(parsed.success, def.type).toBe(true);
    }
    expect(newUid('hero', ['hero-2'])).toBe('hero-3');
  });

  it('has a blank value for every field kind the design uses, and copies the last list item', () => {
    const { config } = starter();
    for (const def of manifest.sections)
      for (const field of Object.values(def.fields)) {
        if (field.kind === 'image') expect(blankValue(field, config)).toBeUndefined();
        else expect(blankValue(field, config)).not.toBeUndefined();
      }
    const stats = manifest.sections.find((s) => s.type === 'stats')!.fields.items!;
    if (stats.kind !== 'list') throw new Error('list');
    const first = newListItem(stats, [], config);
    expect(first).toEqual({ value: 0, suffix: '', label: { en: '', ar: '' } });
    const copy = newListItem(stats, [{ value: 5 }], config);
    expect(copy).toEqual({ value: 5 });
  });

  it('offers only sections allowed on the page, repeatable ones again', () => {
    const { config } = starter();
    const home = config.pages.home!.sections;
    const types = addableSections(manifest, 'home', home).map((d) => d.type);
    expect(types).toContain('rich-text');
    expect(types).toContain('milestones-ticker'); // repeatable, already present
    expect(types).not.toContain('hero-parallax'); // already present
    expect(types).not.toContain('masterplan'); // project page only
  });

  it('maps pages to preview addresses and back', () => {
    const { content } = starter();
    expect(pagePath('home', content)).toBe('');
    expect(pagePath('project', content)).toBe(`projects/${content.projects[0]!.slug}/`);
    expect(pageFromPath(`projects/${content.projects[0]!.slug}/`)).toBe('project');
    expect(pageFromPath('projects/')).toBe('projects');
    expect(pageFromPath('contact/')).toBe('contact');
    expect(pageFromPath('')).toBe('home');
    expect(pagePath('agent', content)).toBeNull();
    expect(pagePath('agent', { ...content, agents: [{ slug: 'reem' } as never] })).toBe('agents/reem/');
    expect(pageFromPath('agents/reem/')).toBe('agent');
    expect(pageFromPath('agents/')).toBe('agents');
  });

  it('describes site settings that exist in the config, and removes emptied optional ones', () => {
    const { config } = starter();
    const groups = siteFieldGroups(manifest);
    for (const group of groups)
      for (const field of group.fields) {
        const parent = getAt(config, field.path.slice(0, -1));
        expect(parent, field.path.join('.')).toBeTypeOf('object');
      }
    const tagline = groups[0]!.fields.find((f) => f.path.join('.') === 'brand.tagline')!;
    expect(siteFieldValue(tagline, { en: ' ', ar: '' })).toBeUndefined();
    expect(siteFieldValue(tagline, { en: 'x', ar: '' })).toEqual({ en: 'x', ar: '' });
    const name = groups[0]!.fields[0]!;
    expect(siteFieldValue(name, { en: '', ar: '' })).toEqual({ en: '', ar: '' });
  });

  it('keeps identity, domain and ERP status from the stored config', () => {
    const { config } = starter();
    const tampered = structuredClone(config) as SiteConfig;
    tampered.site.id = 'someone-else';
    tampered.site.template.id = 'dev-other';
    tampered.site.domain = 'https://evil.example';
    tampered.erp = { connected: true, verifiedAt: null };
    const kept = keepLockedParts(tampered, config);
    expect(kept.site.id).toBe('noura-homes');
    expect(kept.site.template.id).toBe('dev-skyline');
    expect(kept.site.domain).toBeNull();
    expect(kept.erp).toEqual(config.erp);
  });

  it('finds media references and recognises images by their bytes', () => {
    expect([...mediaRefs({ a: ['media/x.jpg', 'https://x'], b: { c: 'media/y.png' } })]).toEqual([
      'media/x.jpg',
      'media/y.png',
    ]);
    expect(sniffImage(PNG)).toBe('png');
    expect(sniffImage(JPG)).toBe('jpg');
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImage(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
    // Brochures: PDF by its first bytes only.
    expect(sniffUpload(Buffer.from('%PDF-1.7\n%âãÏÓ\n'))).toBe('pdf');
    expect(sniffUpload(Buffer.from('<html>%PDF-1.7</html>'))).toBeNull();
    expect(sniffImage(Buffer.from('%PDF-1.7\n%âãÏÓ\n'))).toBeNull();
    expect(uploadPath('My Villa (Front).JPEG', 'jpg', 'ab12')).toBe('media/uploads/ab12-my-villa-front.jpg');
    expect(uploadPath('صورة.png', 'png', 'ab12')).toBe('media/uploads/ab12-image.png');
  });
});

describe('builder with the database', () => {
  let db: Db;
  let pool: mysql.Pool;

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
  });

  afterAll(async () => {
    await pool?.end();
  });

  async function newSite() {
    const user = await registerUser(db, {
      name: 'Noura',
      email: `b${Math.random().toString(36).slice(2)}@example.com`,
      password: 'correct horse battery',
      lang: 'en',
    });
    if (!user.ok) throw new Error(user.error);
    const created = await createSite(db, user.user.id, answers);
    if (!created.ok) throw new Error('site');
    return { ownerId: user.user.id, id: created.id };
  }

  it('saves a valid draft, renames the site, and refuses stale revisions and invalid data', async () => {
    const { ownerId, id } = await newSite();
    const site = (await siteForOwner(db, id, ownerId))!;
    expect(site.revision).toBe(0);
    const config = structuredClone(site.config) as SiteConfig;
    config.brand.name = { en: 'Noura Living', ar: 'نورة للعيش' };
    config.pages.home!.sections[0]!.data.headline = { en: 'Hello', ar: '' }; // drafts may miss a translation

    const saved = await saveConfig(db, site, 0, config);
    expect(saved).toMatchObject({ ok: true, revision: 1 });
    const after = (await siteForOwner(db, id, ownerId))!;
    expect(after.name).toBe('Noura Living');
    expect(after.revision).toBe(1);
    expect((after.config as SiteConfig).pages.home!.sections[0]!.data.headline).toEqual({ en: 'Hello', ar: '' });

    expect(await saveConfig(db, after, 0, config)).toEqual({ ok: false, reason: 'conflict', revision: 1 });
    // Two tabs read revision 1; the second save loses.
    expect(await saveConfig(db, after, 1, config)).toMatchObject({ ok: true, revision: 2 });
    expect(await saveConfig(db, after, 1, config)).toEqual({ ok: false, reason: 'conflict', revision: 2 });

    const fresh = (await siteForOwner(db, id, ownerId))!;
    const bad = structuredClone(fresh.config) as SiteConfig;
    bad.pages.home!.sections[0]!.data.cta = { label: { en: 'Go', ar: 'اذهب' }, href: 'javascript:alert(1)' };
    const refused = await saveConfig(db, fresh, 2, bad);
    expect(refused.ok).toBe(false);
    if (refused.ok || refused.reason !== 'invalid') throw new Error('expected problems');
    expect(refused.problems[0]).toMatchObject({ path: 'pages.home.sections.0.data.cta.href', code: 'dsb.href' });
    expect(await saveConfig(db, fresh, 2, 'not a config')).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('uploads images and PDFs only, lists them with the design media, refuses to delete used files', async () => {
    const { ownerId, id } = await newSite();
    expect((await addMedia(db, id, 'x.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).ok).toBe(false);
    expect(await addMedia(db, id, 'big.png', Buffer.alloc(5 * 1024 * 1024))).toEqual({ ok: false, code: 'size' });
    const upload = await addMedia(db, id, 'Front.png', PNG);
    if (!upload.ok) throw new Error('upload');
    expect(upload.item.path).toMatch(/^media\/uploads\/[0-9a-f]{8}-front\.png$/);
    const brochure = await addMedia(db, id, 'Price List.pdf', Buffer.from('%PDF-1.4\n%%EOF\n'));
    expect(brochure.ok && brochure.item.path).toMatch(/^media\/uploads\/[0-9a-f]{8}-price-list\.pdf$/);
    if (brochure.ok)
      expect(await readMediaFile(db, id, 'dev-skyline', brochure.item.path)).toMatchObject({ mime: 'application/pdf' });

    const items = await listMedia(db, id, 'dev-skyline');
    expect(items.find((m) => m.path === upload.item.path)).toMatchObject({ source: 'site', size: PNG.length });
    expect(items.some((m) => m.source === 'site' && m.path === 'media/brand/logo-light.svg')).toBe(true);
    expect(items.some((m) => m.source === 'design' && m.path === 'media/hero-city.svg')).toBe(true);

    expect(await readMediaFile(db, id, 'dev-skyline', upload.item.path)).toMatchObject({ mime: 'image/png' });
    const design = items.find((m) => m.source === 'design')!;
    expect((await readMediaFile(db, id, 'dev-skyline', design.path))?.bytes.length).toBe(design.size);
    expect(await readMediaFile(db, id, 'dev-skyline', 'media/../../package.json')).toBeNull();

    // Use the upload as the hero image: the preview serves it, and it cannot be deleted.
    let site = (await siteForOwner(db, id, ownerId))!;
    const config = structuredClone(site.config) as SiteConfig;
    config.pages.home!.sections[0]!.data.layers = [upload.item.path];
    expect(await saveConfig(db, site, 0, config)).toMatchObject({ ok: true });
    site = (await siteForOwner(db, id, ownerId))!;
    expect(await deleteMedia(db, site, upload.item.path)).toBe('in-use');
    const files = await renderPreview({ ...site, media: () => siteMediaFiles(db, id) });
    expect(files.get(upload.item.path)?.equals(PNG)).toBe(true);
    expect(files.get('en/index.html')!.toString()).toContain(`/preview/${id}/${upload.item.path}`);

    config.pages.home!.sections[0]!.data.layers = [];
    expect(await saveConfig(db, site, 1, config)).toMatchObject({ ok: true });
    site = (await siteForOwner(db, id, ownerId))!;
    expect(await deleteMedia(db, site, upload.item.path)).toBe('deleted');
    expect(await deleteMedia(db, site, upload.item.path)).toBe('not-found');
  });

  it('keeps a saved starter site valid for publishing checks of its structure', async () => {
    const { ownerId, id } = await newSite();
    const site = (await siteForOwner(db, id, ownerId))!;
    expect(validateSite({ config: site.config, content: site.content }, manifest, 'draft').ok).toBe(true);
  });
});
