/**
 * Saving projects and listings (the site's content). Each save changes one item in a transaction that locks
 * the site row: it checks the whole site again, keeps the builder's references valid when an item is renamed
 * or deleted, gives new listings and units their ERP ids, and puts the ERP changes in the outbox.
 *
 * Items are checked for conflicts one by one (an etag of the item as the editor loaded it), so two tabs can
 * edit different projects at once. The site's revision only moves when the builder's config changes too.
 */
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import {
  describeIssue,
  projectSchema,
  propertySchema,
  siteContentSchema,
  validateSite,
  type FieldDef,
  type Problem,
  type Project,
  type Property,
  type SiteConfig,
  type SiteContent,
  type TemplateManifest,
} from '@dsb/schema';
import { templateManifest } from './builder';
import type { Db } from './db/index';
import { sites } from './db/schema';
import { assignUnitIds, erpChanges, erpRecords } from './erp-records';
import { enqueue } from './erp-sync';
import type { SiteRow } from './sites';

export type Collection = 'projects' | 'properties';

/** Short hash of an item as stored: the editor sends it back to show it saves over what it loaded. */
export function etagOf(item: unknown): string {
  return createHash('sha256').update(JSON.stringify(item)).digest('hex').slice(0, 16);
}

export type ContentResult =
  | {
      ok: true;
      key: string;
      etag: string | null;
      /** The item as stored (with the ids the platform gave), null after a delete. */
      item: Project | Property | null;
      revision: number;
      updatedAt: string;
      erpChanges: number;
    }
  | { ok: false; reason: 'conflict'; etag: string | null }
  | { ok: false; reason: 'not-found' }
  | { ok: false; reason: 'invalid'; problems: Problem[] };

/** Every ref field value of the config, with the collection it points to (top level and inside lists). */
function forEachRef(
  config: SiteConfig,
  manifest: TemplateManifest,
  visit: (value: { ids?: (string | number)[] }, collection: Collection) => void,
): void {
  const defs = new Map(manifest.sections.map((d) => [d.type, d]));
  const walk = (fields: Record<string, FieldDef>, data: Record<string, unknown>) => {
    for (const [key, field] of Object.entries(fields)) {
      const value = data[key];
      if (!value || typeof value !== 'object') continue;
      if (field.kind === 'ref') visit(value as { ids?: (string | number)[] }, field.collection);
      if (field.kind === 'list' && Array.isArray(value))
        for (const item of value)
          if (item && typeof item === 'object') walk(field.item, item as Record<string, unknown>);
    }
  };
  for (const page of Object.values(config.pages)) {
    for (const section of page?.sections ?? []) {
      const def = defs.get(section.type);
      if (def) walk(def.fields, section.data as Record<string, unknown>);
    }
  }
}

/** The config with references to one item renamed (to) or dropped (to = null). Null when nothing changed. */
export function renameRefs(
  config: SiteConfig,
  manifest: TemplateManifest,
  collection: Collection,
  from: string | number,
  to: string | number | null,
): SiteConfig | null {
  const next = structuredClone(config);
  let changed = false;
  forEachRef(next, manifest, (value, refCollection) => {
    if (refCollection !== collection || !value.ids?.includes(from)) return;
    changed = true;
    value.ids = to === null ? value.ids.filter((id) => id !== from) : value.ids.map((id) => (id === from ? to : id));
    if (!value.ids.length) delete value.ids;
  });
  return changed ? next : null;
}

/** Problems of the whole content, with paths inside the edited item made relative to it ("units.3.id"). */
function itemProblems(problems: Problem[], prefix: string): Problem[] {
  return problems.map((p) =>
    p.path === prefix || p.path.startsWith(`${prefix}.`) ? { ...p, path: p.path.slice(prefix.length + 1) } : p,
  );
}

function parseItem<T>(
  schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: unknown[] } } },
  input: unknown,
) {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true as const, value: parsed.data };
  return {
    ok: false as const,
    problems: (parsed.error.issues as Parameters<typeof describeIssue>[0][]).map((issue) => describeIssue(issue)),
  };
}

interface Change {
  content: SiteContent;
  config: SiteConfig | null;
  key: string;
  prefix: string | null;
}

/** Locks the site, applies the change, checks the result, stores it and queues the ERP changes. */
async function apply(
  db: Db,
  site: SiteRow,
  change: (content: SiteContent, config: SiteConfig, manifest: TemplateManifest) => Change | ContentResult,
): Promise<ContentResult> {
  const manifest = templateManifest(site.templateId);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ content: sites.content, config: sites.config, revision: sites.revision })
      .from(sites)
      .where(and(eq(sites.id, site.id), eq(sites.ownerId, site.ownerId)))
      .for('update');
    if (!row) return { ok: false, reason: 'not-found' };
    const before = row.content as SiteContent;
    const config = row.config as SiteConfig;
    const result = change(before, config, manifest);
    if ('ok' in result) return result;

    const content = siteContentSchema.safeParse(assignUnitIds(result.content));
    if (!content.success) {
      const problems = content.error.issues.map((issue) => describeIssue(issue));
      return {
        ok: false,
        reason: 'invalid',
        problems: result.prefix ? itemProblems(problems, result.prefix) : problems,
      };
    }
    const nextConfig = result.config ?? config;
    const checked = validateSite({ config: nextConfig, content: content.data }, manifest, 'draft');
    if (!checked.ok)
      return {
        ok: false,
        reason: 'invalid',
        problems: result.prefix ? itemProblems(checked.problems, result.prefix) : checked.problems,
      };

    const events = erpChanges(
      erpRecords(config, before, manifest.pages),
      erpRecords(nextConfig, content.data, manifest.pages),
    );
    const now = new Date();
    const revision = result.config ? row.revision + 1 : row.revision;
    await tx
      .update(sites)
      .set({ content: content.data, ...(result.config ? { config: nextConfig, revision } : {}), updatedAt: now })
      .where(eq(sites.id, site.id));
    await enqueue(tx, site.id, events);

    const saved =
      result.prefix === null
        ? null
        : result.prefix.startsWith('projects.')
          ? content.data.projects.find((p) => p.slug === result.key)
          : content.data.properties.find((p) => String(p.property_id) === result.key);
    return {
      ok: true,
      key: result.key,
      etag: saved ? etagOf(saved) : null,
      item: saved ?? null,
      revision,
      updatedAt: now.toISOString(),
      erpChanges: events.length,
    };
  });
}

/** Creates (slug null) or replaces a project; a new slug renames it everywhere the builder points to it. */
export function saveProject(
  db: Db,
  site: SiteRow,
  slug: string | null,
  etag: string | null,
  input: unknown,
): Promise<ContentResult> {
  return apply(db, site, (content, config, manifest) => {
    const parsed = parseItem<Project>(projectSchema, input);
    if (!parsed.ok) return { ok: false, reason: 'invalid', problems: parsed.problems };
    const project = parsed.value;
    const index = slug === null ? -1 : content.projects.findIndex((p) => p.slug === slug);
    if (slug !== null && index < 0) return { ok: false, reason: 'not-found' };
    const old = index >= 0 ? content.projects[index]! : null;
    if (old && etagOf(old) !== etag) return { ok: false, reason: 'conflict', etag: etagOf(old) };

    // Units keep their ERP id while they keep their unit id; the platform gives new units theirs.
    const erpIds = new Map(old?.units.map((u) => [u.id, u.property_id]) ?? []);
    project.units = project.units.map(({ property_id: _ignored, ...unit }) =>
      erpIds.get(unit.id) === undefined ? unit : { ...unit, property_id: erpIds.get(unit.id) },
    );
    const projects = [...content.projects];
    let properties = content.properties;
    let nextConfig: SiteConfig | null = null;
    if (old) {
      projects[index] = project;
      if (old.slug !== project.slug) {
        properties = properties.map((p) => (p.project === old.slug ? { ...p, project: project.slug } : p));
        nextConfig = renameRefs(config, manifest, 'projects', old.slug, project.slug);
      }
    } else projects.push(project);
    return {
      content: { ...content, projects, properties },
      config: nextConfig,
      key: project.slug,
      prefix: `projects.${old ? index : projects.length - 1}`,
    };
  });
}

export function deleteProject(db: Db, site: SiteRow, slug: string): Promise<ContentResult> {
  return apply(db, site, (content, config, manifest) => {
    if (!content.projects.some((p) => p.slug === slug)) return { ok: false, reason: 'not-found' };
    return {
      content: {
        projects: content.projects.filter((p) => p.slug !== slug),
        properties: content.properties.map((p) => {
          if (p.project !== slug) return p;
          const { project: _gone, ...rest } = p;
          return rest;
        }),
      },
      config: renameRefs(config, manifest, 'projects', slug, null),
      key: slug,
      prefix: null,
    };
  });
}

/** Creates (id null) or replaces a listing. Its property_id is the ERP's key, so it never changes. */
export function saveProperty(
  db: Db,
  site: SiteRow,
  id: number | null,
  etag: string | null,
  input: unknown,
): Promise<ContentResult> {
  return apply(db, site, (content) => {
    const index = id === null ? -1 : content.properties.findIndex((p) => p.property_id === id);
    if (id !== null && index < 0) return { ok: false, reason: 'not-found' };
    const old = index >= 0 ? content.properties[index]! : null;
    if (old && etagOf(old) !== etag) return { ok: false, reason: 'conflict', etag: etagOf(old) };
    const nextId =
      old?.property_id ??
      Math.max(
        0,
        ...content.properties.map((p) => p.property_id),
        ...content.projects.flatMap((p) => p.units.map((u) => u.property_id ?? 0)),
      ) + 1;
    const parsed = parseItem<Property>(propertySchema, {
      ...(input && typeof input === 'object' ? input : {}),
      property_id: nextId,
    });
    if (!parsed.ok) return { ok: false, reason: 'invalid', problems: parsed.problems };
    const properties = [...content.properties];
    if (old) properties[index] = parsed.value;
    else properties.push(parsed.value);
    return {
      content: { ...content, properties },
      config: null,
      key: String(nextId),
      prefix: `properties.${old ? index : properties.length - 1}`,
    };
  });
}

export function deleteProperty(db: Db, site: SiteRow, id: number): Promise<ContentResult> {
  return apply(db, site, (content, config, manifest) => {
    if (!content.properties.some((p) => p.property_id === id)) return { ok: false, reason: 'not-found' };
    return {
      content: { ...content, properties: content.properties.filter((p) => p.property_id !== id) },
      config: renameRefs(config, manifest, 'properties', id, null),
      key: String(id),
      prefix: null,
    };
  });
}
