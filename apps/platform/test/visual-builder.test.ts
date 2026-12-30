/** The visual builder's server side, for every design: sample sections, the canvas, switching designs, photo search. */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type mysql from 'mysql2/promise';
import { validateSite, type SectionInstance, type SiteConfig, type SiteContent } from '@dsb/schema';
import { registerUser } from '../lib/auth';
import { readMediaFile, saveConfig, templateManifest } from '../lib/builder';
import { addableSections, mediaRefs, newSection } from '../lib/builder-model';
import { createDb, type Db } from '../lib/db/index';
import { migrate } from '../lib/db/migrate';
import { renderCanvas } from '../lib/preview';
import { sectionStarters } from '../lib/section-starters';
import { buildStarterSite, createSite, onboardingSchema, siteForOwner } from '../lib/sites';
import { keptDesigns, redesign, switchTemplate } from '../lib/template-switch';
import { listTemplates } from '../lib/templates';
import { downloadPhoto, searchPhotos, unsplashEnabled } from '../lib/unsplash';
import { groupWidgets, resolveWidget, WIDGETS } from '../lib/widget-catalog';

vi.mock('server-only', () => ({}));
process.env.DSB_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
const url = `${process.env.DSB_TEST_DATABASE_URL ?? 'mysql://dsb:dsb@127.0.0.1:3306/dsb_test'}_visual`;
const designs = listTemplates();

const answers = (id: string, category: string) =>
  onboardingSchema.parse({
    category,
    templateId: id,
    nameEn: 'Noura Homes',
    nameAr: 'نورة هومز',
    phone: '0551234567',
    email: 'sales@noura.example',
  });

function starter(id: string, category: string): { config: SiteConfig; content: SiteContent } {
  const built = buildStarterSite(answers(id, category), 'noura-homes');
  if (!built.ok) throw new Error(JSON.stringify(built.problems[0]));
  return built.site;
}

describe.each(designs.map((d) => [d.id, d.category] as const))('%s', (id, category) => {
  it('takes every section and widget on its home page, with something to show', async () => {
    const { config, content } = starter(id, category);
    const manifest = templateManifest(id);
    const starters = sectionStarters(id, config);
    const sections: SectionInstance[] = [];
    for (const def of addableSections(manifest, 'home', [])) sections.push(newSection(def, sections, config, starters));
    for (const { items } of groupWidgets('en'))
      for (const widget of items) expect(resolveWidget(widget, manifest, 'home', []), widget.id).toBeTruthy();
    const next = { ...config, pages: { ...config.pages, home: { ...config.pages.home!, sections } } };
    const checked = validateSite({ config: next, content }, manifest, 'draft');
    expect(checked.ok ? [] : checked.problems).toEqual([]);

    const canvas = await renderCanvas(
      { id: 'site-12345', templateId: id, config: next, content },
      { lang: 'ar', path: '' },
    );
    for (const section of sections) expect(canvas.html).toContain(`data-dsb-section="${section.uid}"`);
    expect(canvas.html).toContain('dir="rtl"');
    expect(canvas.html).not.toMatch(/(?:src|href)="\/(?!preview\/site-12345\/~edit\/)/);
    expect(canvas.css).toContain('.dsb-cols');
  }, 30_000);

  it('can be exchanged for every other design of its kind', () => {
    const site = { ...starter(id, category), templateId: id, category };
    for (const other of designs.filter((d) => d.category === category && d.id !== id)) {
      const next = redesign(site, other.id, null, new Set());
      if (!next.ok) throw new Error(`${id} → ${other.id}: ${JSON.stringify(next.problems.slice(0, 2))}`);
      expect(next.config.brand.name.en).toBe('Noura Homes');
      expect(next.content.properties.map((p) => p.property_id)).toEqual(
        site.content.properties.map((p) => p.property_id),
      );
      // Sample photos of the old design are used under their new names only.
      const refs = mediaRefs(next.content);
      for (const { from, to } of next.copies) expect(refs.has(from) && !refs.has(to), from).toBe(false);
    }
  }, 60_000);
});

describe('widget catalogue', () => {
  it('names every widget in both languages', () => {
    expect(new Set(WIDGETS.map((w) => w.id)).size).toBe(WIDGETS.length);
    for (const widget of WIDGETS) expect(widget.label.en && widget.label.ar, widget.id).toBeTruthy();
  });
});

describe('switching designs of a stored site', () => {
  let db: Db;
  let pool: mysql.Pool;
  let ownerId: number;
  let siteId: string;

  beforeAll(async () => {
    ({ db, pool } = createDb(url));
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    const [rows] = (await pool.query('SHOW TABLES')) as unknown as [Record<string, string>[]];
    for (const row of rows) await pool.query(`DROP TABLE IF EXISTS \`${Object.values(row)[0]}\``);
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    await migrate(pool, join(import.meta.dirname, '..', 'migrations'));
    const user = await registerUser(db, {
      name: 'Noura',
      email: `visual-${Date.now()}@example.com`,
      password: 'correct horse battery',
      lang: 'en',
    });
    if (!user.ok) throw new Error('user');
    ownerId = user.user.id;
    const site = await createSite(db, ownerId, answers('agent-noir', 'agent'));
    if (!site.ok) throw new Error('site');
    siteId = site.id;
  }, 30_000);
  afterAll(() => pool.end());

  it('keeps the pages of the old design and brings them back', async () => {
    const before = (await siteForOwner(db, siteId, ownerId))!;
    const config = structuredClone(before.config) as SiteConfig;
    config.pages.home!.sections = config.pages.home!.sections.slice(0, 2);
    const saved = await saveConfig(db, before, before.revision, config);
    expect(saved.ok).toBe(true);
    const site = (await siteForOwner(db, siteId, ownerId))!;

    expect(await switchTemplate(db, site, site.revision, 'dev-skyline')).toMatchObject({ reason: 'unknown-design' });
    expect(await switchTemplate(db, site, site.revision - 1, 'agent-metro')).toMatchObject({ reason: 'conflict' });
    expect(await switchTemplate(db, site, site.revision, 'agent-metro')).toMatchObject({ ok: true });
    const metro = (await siteForOwner(db, siteId, ownerId))!;
    expect(metro.templateId).toBe('agent-metro');
    expect(await keptDesigns(db, siteId)).toEqual(['agent-noir']);
    for (const ref of mediaRefs([metro.content, metro.config]))
      expect(await readMediaFile(db, siteId, 'agent-metro', ref), ref).not.toBeNull();
    // The drawn logo takes the new design's colours: Metro's header is light, Noir's dark.
    const logo = async (id: string) =>
      String((await readMediaFile(db, siteId, id, 'media/brand/logo-light.svg'))!.bytes);
    const colorOf = (id: string) => listTemplates().find((t) => t.id === id)!.colors.text!;
    expect(await logo('agent-metro')).toContain(`fill="${colorOf('agent-metro')}"`);

    expect(await switchTemplate(db, metro, metro.revision, 'agent-noir')).toMatchObject({ ok: true });
    const back = (await siteForOwner(db, siteId, ownerId))!;
    expect((back.config as SiteConfig).pages).toEqual((site.config as SiteConfig).pages);
    expect(await logo('agent-noir')).toContain(`fill="${colorOf('agent-noir')}"`);
  }, 30_000);
});

describe('photo search', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const photo = {
    id: 'abc_1',
    alt_description: 'a villa',
    urls: { raw: 'https://images.unsplash.com/raw-1?ixid=1', small: 'https://images.unsplash.com/small-1' },
    links: { download_location: 'https://api.unsplash.com/photos/abc_1/download?ixid=1' },
    user: { name: 'Sara', links: { html: 'https://unsplash.com/@sara' } },
  };

  it('is off without a key', async () => {
    vi.stubEnv('UNSPLASH_ACCESS_KEY', '');
    expect(unsplashEnabled()).toBe(false);
    await expect(searchPhotos('villa', 1)).rejects.toThrow('off');
  });

  it('sends the key to Unsplash only, and never returns it', async () => {
    vi.stubEnv('UNSPLASH_ACCESS_KEY', 'test-key');
    const calls: { url: string; auth: string | null }[] = [];
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const target = String(input);
      calls.push({ url: target, auth: new Headers(init?.headers).get('authorization') });
      if (target.includes('/search/'))
        return Response.json({
          total_pages: 1,
          results: [photo, { ...photo, id: 'x', urls: { raw: 'x', small: 'https://evil.example/a' } }],
        });
      if (target.includes('images.unsplash.com')) return new Response(new Uint8Array([1, 2, 3]));
      return Response.json(photo);
    });
    const found = await searchPhotos('villa', 1);
    expect(found.photos.map((p) => p.id)).toEqual(['abc_1']);
    expect(JSON.stringify(found)).not.toContain('test-key');
    expect((await downloadPhoto('abc_1')).bytes).toHaveLength(3);
    // Their rules: every use of a photo is reported to its download address.
    expect(calls.some((c) => c.url === photo.links.download_location)).toBe(true);
    for (const call of calls)
      expect(call.auth).toBe(new URL(call.url).hostname === 'api.unsplash.com' ? 'Client-ID test-key' : null);
  });
});
