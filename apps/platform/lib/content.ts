/**
 * Saving projects, listings and agents (the site's content). Each save changes one item in a transaction that locks
 * the site row: it checks the whole site again, keeps the builder's references valid when an item is renamed
 * or deleted, gives new listings and units their ERP ids, and puts the ERP changes in the outbox.
 *
 * Items are checked for conflicts one by one (an etag of the item as the editor loaded it), so two tabs can
 * edit different projects at once. The site's revision only moves when the builder's config changes too.
 */
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import {
  agentSchema,
  countrySchema,
  destinationSchema,
  insightSchema,
  describeIssue,
  projectSchema,
  propertySchema,
  siteContentSchema,
  validateSite,
  type Agency,
  type Agent,
  type Country,
  type Destination,
  type Insight,
  type FieldDef,
  type Problem,
  type Project,
  type Property,
  type SiteConfig,
  type SiteContent,
  type Taxonomies,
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
      item: Project | Property | Agent | Country | Destination | Insight | Agency | Taxonomies | null;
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

export interface Change {
  content: SiteContent;
  config: SiteConfig | null;
  key: string;
  prefix: string | null;
}

/** Locks the site, applies the change, checks the result, stores it and queues the ERP changes. */
export async function apply(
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
          : result.prefix.startsWith('agents.')
            ? content.data.agents.find((a) => a.slug === result.key)
            : result.prefix.startsWith('countries.')
              ? content.data.countries.find((c) => c.slug === result.key)
              : result.prefix.startsWith('destinations.')
                ? content.data.destinations.find((d) => d.slug === result.key)
                : result.prefix.startsWith('insights.')
                  ? content.data.insights.find((i) => i.slug === result.key)
                  : result.prefix.startsWith('agencies.')
                    ? content.data.agencies?.find((a) => a.slug === result.key)
                    : result.prefix === 'taxonomies'
                      ? (content.data.taxonomies ?? {})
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
        ...content,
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

/** When a listing was added (unknown for those from before dates were kept) and last saved. */
const stamps = (old: Property | null) => {
  const now = new Date().toISOString();
  const created = old ? old.created_at : now;
  return { created_at: created, updated_at: now };
};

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
      ...stamps(old),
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

/**
 * The config with a design's links to an agent (text fields named "agent", such as a team member's) renamed
 * (to) or cleared (to = null). Null when nothing changed.
 */
export function renameAgentLinks(
  config: SiteConfig,
  manifest: TemplateManifest,
  from: string,
  to: string | null,
): SiteConfig | null {
  const next = structuredClone(config);
  let changed = false;
  const defs = new Map(manifest.sections.map((d) => [d.type, d]));
  const walk = (fields: Record<string, FieldDef>, data: Record<string, unknown>) => {
    for (const [key, field] of Object.entries(fields)) {
      const value = data[key];
      if (field.kind === 'text' && key === 'agent' && value === from) {
        changed = true;
        if (to === null) delete data[key];
        else data[key] = to;
      }
      if (field.kind === 'list' && Array.isArray(value))
        for (const item of value)
          if (item && typeof item === 'object') walk(field.item, item as Record<string, unknown>);
    }
  };
  for (const page of Object.values(next.pages))
    for (const section of page?.sections ?? []) {
      const def = defs.get(section.type);
      if (def) walk(def.fields, section.data as Record<string, unknown>);
    }
  return changed ? next : null;
}

/** Creates (slug null) or replaces an agent; a new slug renames it on their listings and team rows too. */
export function saveAgent(
  db: Db,
  site: SiteRow,
  slug: string | null,
  etag: string | null,
  input: unknown,
): Promise<ContentResult> {
  return apply(db, site, (content, config, manifest) => {
    const parsed = parseItem<Agent>(agentSchema, input);
    if (!parsed.ok) return { ok: false, reason: 'invalid', problems: parsed.problems };
    const agent = parsed.value;
    const index = slug === null ? -1 : content.agents.findIndex((a) => a.slug === slug);
    if (slug !== null && index < 0) return { ok: false, reason: 'not-found' };
    const old = index >= 0 ? content.agents[index]! : null;
    if (old && etagOf(old) !== etag) return { ok: false, reason: 'conflict', etag: etagOf(old) };
    const agents = [...content.agents];
    let properties = content.properties;
    let nextConfig: SiteConfig | null = null;
    if (old) {
      agents[index] = agent;
      if (old.slug !== agent.slug) {
        properties = properties.map((p) => (p.agent === old.slug ? { ...p, agent: agent.slug } : p));
        nextConfig = renameAgentLinks(config, manifest, old.slug, agent.slug);
      }
    } else agents.push(agent);
    return {
      content: { ...content, agents, properties },
      config: nextConfig,
      key: agent.slug,
      prefix: `agents.${old ? index : agents.length - 1}`,
    };
  });
}

/** Removes an agent: their listings keep going without one, team rows stop linking to them. */
export function deleteAgent(db: Db, site: SiteRow, slug: string): Promise<ContentResult> {
  return apply(db, site, (content, config, manifest) => {
    if (!content.agents.some((a) => a.slug === slug)) return { ok: false, reason: 'not-found' };
    return {
      content: {
        ...content,
        agents: content.agents.filter((a) => a.slug !== slug),
        properties: content.properties.map((p) => {
          if (p.agent !== slug) return p;
          const { agent: _gone, ...rest } = p;
          return rest;
        }),
      },
      config: renameAgentLinks(config, manifest, slug, null),
      key: slug,
      prefix: null,
    };
  });
}

/** Creates (slug null) or replaces a country (market). Its page lists what is on sale in its cities. */
export function saveCountry(
  db: Db,
  site: SiteRow,
  slug: string | null,
  etag: string | null,
  input: unknown,
): Promise<ContentResult> {
  return apply(db, site, (content) => {
    const parsed = parseItem<Country>(countrySchema, input);
    if (!parsed.ok) return { ok: false, reason: 'invalid', problems: parsed.problems };
    const country = parsed.value;
    const index = slug === null ? -1 : content.countries.findIndex((c) => c.slug === slug);
    if (slug !== null && index < 0) return { ok: false, reason: 'not-found' };
    const old = index >= 0 ? content.countries[index]! : null;
    if (old && etagOf(old) !== etag) return { ok: false, reason: 'conflict', etag: etagOf(old) };
    const countries = [...content.countries];
    if (old) countries[index] = country;
    else countries.push(country);
    return {
      content: { ...content, countries },
      config: null,
      key: country.slug,
      prefix: `countries.${old ? index : countries.length - 1}`,
    };
  });
}

/** Removes a country: its page goes; listings and projects in its cities stay. */
export function deleteCountry(db: Db, site: SiteRow, slug: string): Promise<ContentResult> {
  return apply(db, site, (content) => {
    if (!content.countries.some((c) => c.slug === slug)) return { ok: false, reason: 'not-found' };
    return {
      content: { ...content, countries: content.countries.filter((c) => c.slug !== slug) },
      config: null,
      key: slug,
      prefix: null,
    };
  });
}

/** Collections edited by slug with nothing else pointing at them: destinations and insights. */
export type EntryCollection = 'destinations' | 'insights';
const ENTRY_SCHEMA = { destinations: destinationSchema, insights: insightSchema } as const;

/** Creates (slug null) or replaces a destination or an insight. */
export function saveEntry(
  db: Db,
  site: SiteRow,
  collection: EntryCollection,
  slug: string | null,
  etag: string | null,
  input: unknown,
): Promise<ContentResult> {
  return apply(db, site, (content) => {
    const parsed = parseItem<Destination | Insight>(ENTRY_SCHEMA[collection], input);
    if (!parsed.ok) return { ok: false, reason: 'invalid', problems: parsed.problems };
    const entry = parsed.value;
    const current = content[collection] as (Destination | Insight)[];
    const index = slug === null ? -1 : current.findIndex((e) => e.slug === slug);
    if (slug !== null && index < 0) return { ok: false, reason: 'not-found' };
    const old = index >= 0 ? current[index]! : null;
    if (old && etagOf(old) !== etag) return { ok: false, reason: 'conflict', etag: etagOf(old) };
    const list = [...current];
    if (old) list[index] = entry;
    else list.push(entry);
    return {
      content: { ...content, [collection]: list },
      config: null,
      key: entry.slug,
      prefix: `${collection}.${old ? index : list.length - 1}`,
    };
  });
}

/** Removes a destination or an insight, and its page. */
export function deleteEntry(db: Db, site: SiteRow, collection: EntryCollection, slug: string): Promise<ContentResult> {
  return apply(db, site, (content) => {
    const current = content[collection] as (Destination | Insight)[];
    if (!current.some((e) => e.slug === slug)) return { ok: false, reason: 'not-found' };
    return {
      content: { ...content, [collection]: current.filter((e) => e.slug !== slug) },
      config: null,
      key: slug,
      prefix: null,
    };
  });
}
