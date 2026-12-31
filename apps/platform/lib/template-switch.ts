/**
 * Changes a site's design from the builder. Brand, contacts, forms and all content (projects, properties, agents …)
 * stay; the pages become the new design's own. The pages as they were are kept per design, so switching back
 * brings them back.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq } from 'drizzle-orm';
import {
  validateSite,
  type FieldDef,
  type LeafFieldDef,
  type Problem,
  type SiteConfig,
  type SiteContent,
} from '@dsb/schema';
import { templateManifest } from './builder';
import { mediaRefs } from './builder-model';
import type { Db } from './db/index';
import { siteDesigns, siteMedia, sites } from './db/schema';
import { erpChanges, erpRecords } from './erp-records';
import { enqueue } from './erp-sync';
import { MEDIA_MIME } from './media';
import { drawnLogos } from './logo';
import { fitTitles, rename, type SiteRow } from './sites';
import { listTemplates, starterBundle, starterMediaRoot } from './templates';

export type SwitchResult =
  | { ok: true; revision: number }
  | { ok: false; reason: 'conflict' | 'unknown-design' }
  | { ok: false; reason: 'invalid'; problems: Problem[] };

/** Replaces media paths in a config or content. */
function remap<T>(value: T, paths: Map<string, string>): T {
  if (typeof value === 'string') return (paths.get(value) ?? value) as T;
  if (Array.isArray(value)) return value.map((item) => remap(item, paths)) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, remap(item, paths)])) as T;
  return value;
}

/** Takes chosen projects and properties that the site does not have out of its sections. */
function dropMissingRefs(config: SiteConfig, content: SiteContent, templateId: string): SiteConfig {
  const known = {
    projects: new Set<unknown>(content.projects.map((p) => p.slug)),
    properties: new Set<unknown>(content.properties.flatMap((p) => [p.property_id, p.slug])),
  };
  const defs = new Map(templateManifest(templateId).sections.map((s) => [s.type, s]));
  const walk = (fields: Record<string, FieldDef | LeafFieldDef>, data: Record<string, unknown>): void => {
    for (const [key, field] of Object.entries(fields)) {
      if (field.kind === 'list')
        for (const item of (data[key] as Record<string, unknown>[] | undefined) ?? []) walk(field.item, item);
      const ref = data[key] as { ids?: unknown[] } | undefined;
      if (field.kind !== 'ref' || !ref?.ids) continue;
      const ids = ref.ids.filter((id) => known[field.collection].has(id));
      if (ids.length) ref.ids = ids;
      else delete ref.ids;
    }
  };
  const next = structuredClone(config);
  for (const page of Object.values(next.pages))
    for (const section of page?.sections ?? []) walk(defs.get(section.type)?.fields ?? {}, section.data);
  return next;
}

/** The new design's config and content for a site (pure; the caller stores them). */
export function redesign(
  site: Pick<SiteRow, 'config' | 'content' | 'templateId' | 'category'>,
  templateId: string,
  kept: SiteConfig | null,
  ownMedia: ReadonlySet<string>,
):
  | { ok: true; config: SiteConfig; content: SiteContent; copies: { from: string; to: string }[] }
  | { ok: false; problems: Problem[] } {
  const template = listTemplates().find((t) => t.id === templateId)!;
  const old = site.config as SiteConfig;
  const starter = starterBundle(templateId);
  const demoName = starter.config.brand.name as { en: string; ar: string };
  const pairs: [string, string][] = [
    [demoName.en, old.brand.name.en],
    [demoName.ar, old.brand.name.ar],
    [demoName.en.split(' ')[0]!, old.brand.name.en],
    [demoName.ar.split(' ')[0]!, old.brand.name.ar],
  ];
  const fresh = rename(structuredClone(starter), pairs) as typeof starter;
  fitTitles(fresh.config);

  // The old design's sample photos that the site's own content and brand show move along, under names of their
  // own: the new design has files with the same names.
  const oldRoot = starterMediaRoot(site.templateId);
  const paths = new Map<string, string>();
  for (const path of mediaRefs([site.content, old.brand, old.seo]))
    if (!ownMedia.has(path) && existsSync(join(oldRoot, path)))
      paths.set(path, path.replace(/^media\//, `media/kept-${site.templateId}/`));

  const content = remap(structuredClone(site.content) as SiteContent, paths) as unknown as Record<string, unknown>;
  // Collections the new design shows and the site has nothing for (e.g. a first design without agents).
  // Projects and properties are the customer's listings: never filled in for them.
  for (const [name, items] of Object.entries(fresh.content as Record<string, unknown>))
    if (name !== 'projects' && name !== 'properties' && Array.isArray(items) && items.length) {
      const current = content[name] as unknown[] | undefined;
      if (!current?.length) content[name] = items;
    }

  const brand = remap(old.brand, paths);
  const source = kept ?? (fresh.config as unknown as SiteConfig);
  const config: SiteConfig = {
    ...source,
    site: { ...old.site, template: { id: template.id, version: template.version } },
    // The new design brings its own colours and fonts; a design used before, those chosen for it.
    brand: { ...brand, colors: kept?.brand.colors ?? {}, fonts: kept?.brand.fonts ?? null },
    seo: remap(old.seo, paths),
    // The site's own forms win; sections of the new design may use others too.
    forms: { ...source.forms, ...old.forms },
    // Set in the dashboard for the whole site, whatever its design.
    currencies: old.currencies,
    permalinks: old.permalinks,
    erp: old.erp,
  };
  const checked = validateSite(
    { config: dropMissingRefs(config, content as unknown as SiteContent, templateId), content },
    templateManifest(templateId),
    'draft',
  );
  if (!checked.ok) return { ok: false, problems: checked.problems };
  return {
    ok: true,
    config: checked.value.config,
    content: checked.value.content,
    copies: [...paths].map(([from, to]) => ({ from, to })),
  };
}

export async function switchTemplate(
  db: Db,
  site: SiteRow,
  revision: number,
  templateId: string,
): Promise<SwitchResult> {
  if (revision !== site.revision) return { ok: false, reason: 'conflict' };
  const template = listTemplates().find((t) => t.id === templateId && t.category === site.category);
  if (!template || templateId === site.templateId) return { ok: false, reason: 'unknown-design' };
  const [kept] = await db
    .select({ config: siteDesigns.config })
    .from(siteDesigns)
    .where(and(eq(siteDesigns.siteId, site.id), eq(siteDesigns.templateId, templateId)));
  const own = new Set(
    (await db.select({ path: siteMedia.path }).from(siteMedia).where(eq(siteMedia.siteId, site.id))).map((r) => r.path),
  );
  const next = redesign(site, templateId, (kept?.config as SiteConfig | undefined) ?? null, own);
  if (!next.ok) return { ok: false, reason: 'invalid', problems: next.problems };

  const now = new Date();
  const root = starterMediaRoot(site.templateId);
  return db.transaction(async (tx) => {
    const [result] = (await tx
      .update(sites)
      .set({
        templateId,
        config: next.config,
        content: next.content,
        revision: revision + 1,
        updatedAt: now,
      })
      .where(and(eq(sites.id, site.id), eq(sites.revision, revision)))) as unknown as [{ affectedRows: number }];
    if (result.affectedRows === 0) return { ok: false, reason: 'conflict' } as const;
    for (const { from, to } of next.copies) {
      if (own.has(to)) continue;
      const ext = to.split('.').pop()!.toLowerCase();
      await tx.insert(siteMedia).values({
        siteId: site.id,
        path: to,
        mime: MEDIA_MIME[ext] ?? 'application/octet-stream',
        bytes: readFileSync(join(root, from)),
        createdAt: now,
      });
    }
    // A logo drawn for the old design (not one the owner uploaded: those have other names) could be unreadable here.
    const { brand, site: about } = next.config;
    const logos = drawnLogos(brand.name[about.languages.default], { ...template.colors, ...brand.colors });
    for (const { path, bytes } of logos)
      await tx
        .update(siteMedia)
        .set({ bytes })
        .where(and(eq(siteMedia.siteId, site.id), eq(siteMedia.path, path)));
    await tx
      .insert(siteDesigns)
      .values({ siteId: site.id, templateId: site.templateId, config: site.config, updatedAt: now })
      .onDuplicateKeyUpdate({ set: { config: site.config, updatedAt: now } });
    // A design with other page types gives listings other addresses.
    await enqueue(
      tx,
      site.id,
      erpChanges(
        erpRecords(site.config as SiteConfig, site.content as SiteContent, templateManifest(site.templateId).pages),
        erpRecords(next.config, next.content, templateManifest(templateId).pages),
      ),
    );
    return { ok: true, revision: revision + 1 } as const;
  });
}

/** Designs the site had before, whose pages come back when chosen again. */
export async function keptDesigns(db: Db, siteId: string): Promise<string[]> {
  const rows = await db.select({ id: siteDesigns.templateId }).from(siteDesigns).where(eq(siteDesigns.siteId, siteId));
  return rows.map((r) => r.id);
}
