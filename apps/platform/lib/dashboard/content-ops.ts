/** Dashboard changes to a site's content beyond one listing: many at once, names and places, agencies, imports. */
import {
  agencySchema,
  describeIssue,
  propertySchema,
  taxonomiesSchema,
  type Agency,
  type LocalizedText,
  type Problem,
  type Property,
  type SiteContent,
  type Taxonomies,
} from '@dsb/schema';
import { apply, etagOf, renameRefs, type ContentResult } from '../content';
import type { Db } from '../db/index';
import type { SiteRow } from '../sites';
import type { PlaceKind } from './model';

const invalid = (problems: Problem[]): ContentResult => ({ ok: false, reason: 'invalid', problems });
const without = <T extends object>(item: T, key: keyof T): T => {
  const { [key]: _gone, ...rest } = item;
  return rest as T;
};

/** A listing with another status, given by one of the site's names for it. */
export function withStatus(p: Property, key: string, tax: Taxonomies | undefined): Property {
  const own = tax?.statuses?.find((s) => s.key === key && s.key !== s.base);
  let status = (own?.base ?? key) as Property['status'];
  // "Sold" is for sale, "rented" for rent: the one that fits the listing is meant.
  if (status === 'sold' && p.purpose === 'rent') status = 'rented';
  else if (status === 'rented' && p.purpose === 'sale') status = 'sold';
  const next = { ...p, status };
  return own && own.base === status ? { ...next, substatus: own.key } : without(next, 'substatus');
}

export type BulkAction =
  | { action: 'delete' }
  | { action: 'featured'; value: boolean }
  | { action: 'status'; value: string }
  | { action: 'label' | 'unlabel'; value: string }
  | { action: 'agent'; value: string };

/** One change to many listings, in one step. */
export function bulkProperties(db: Db, site: SiteRow, ids: number[], change: BulkAction): Promise<ContentResult> {
  const chosen = new Set(ids);
  return apply(db, site, (content, config, manifest) => {
    const found = content.properties.filter((p) => chosen.has(p.property_id));
    if (!found.length) return { ok: false, reason: 'not-found' };
    const key = String(found.length);
    if (change.action === 'delete') {
      let next = config;
      for (const p of found)
        for (const ref of [p.property_id, p.slug]) next = renameRefs(next, manifest, 'properties', ref, null) ?? next;
      return {
        content: { ...content, properties: content.properties.filter((p) => !chosen.has(p.property_id)) },
        config: next === config ? null : next,
        key,
        prefix: null,
      };
    }
    const updated_at = new Date().toISOString();
    const edit = (p: Property): Property => {
      switch (change.action) {
        case 'featured':
          return { ...p, featured: change.value };
        case 'status':
          return withStatus(p, change.value, content.taxonomies);
        case 'label':
          return p.labels?.includes(change.value)
            ? p
            : { ...p, labels: [...(p.labels ?? []), change.value].slice(0, 8) };
        case 'unlabel': {
          const labels = p.labels?.filter((l) => l !== change.value);
          return labels?.length ? { ...p, labels } : without(p, 'labels');
        }
        case 'agent':
          return change.value ? { ...p, agent: change.value } : without(p, 'agent');
      }
    };
    return {
      content: {
        ...content,
        properties: content.properties.map((p) => (chosen.has(p.property_id) ? { ...edit(p), updated_at } : p)),
      },
      config: null,
      key,
      prefix: null,
    };
  });
}

/** What listings say about names the site no longer has is taken off them. */
export function prune(content: SiteContent, dropFeatures: string[] = []): SiteContent {
  const tax = content.taxonomies;
  const types = new Set(tax?.types?.map((x) => x.key));
  const statuses = new Set(tax?.statuses?.map((x) => x.key));
  const labels = new Set(tax?.labels?.map((x) => x.key));
  const fields = new Set(tax?.fields?.map((x) => x.key));
  const features = new Set(dropFeatures);
  const properties = content.properties.map((p) => {
    let next = p;
    if (next.subtype && !types.has(next.subtype)) next = without(next, 'subtype');
    if (next.substatus && !statuses.has(next.substatus)) next = without(next, 'substatus');
    if (next.labels?.some((l) => !labels.has(l))) {
      const kept = next.labels.filter((l) => labels.has(l));
      next = kept.length ? { ...next, labels: kept } : without(next, 'labels');
    }
    if (next.custom && Object.keys(next.custom).some((k) => !fields.has(k))) {
      const kept = Object.fromEntries(Object.entries(next.custom).filter(([k]) => fields.has(k)));
      next = Object.keys(kept).length ? { ...next, custom: kept } : without(next, 'custom');
    }
    if (next.features.some((f) => features.has(f)))
      next = { ...next, features: next.features.filter((f) => !features.has(f)) };
    return next;
  });
  return { ...content, properties };
}

export const taxonomiesEtag = (content: SiteContent) => etagOf(content.taxonomies ?? {});

export function saveTaxonomies(
  db: Db,
  site: SiteRow,
  etag: string,
  input: unknown,
  dropFeatures: string[],
): Promise<ContentResult> {
  const parsed = taxonomiesSchema.safeParse(input);
  if (!parsed.success) return Promise.resolve(invalid(parsed.error.issues.map((issue) => describeIssue(issue))));
  return apply(db, site, (content) => {
    if (taxonomiesEtag(content) !== etag) return { ok: false, reason: 'conflict', etag: taxonomiesEtag(content) };
    return {
      content: prune({ ...content, taxonomies: parsed.data }, dropFeatures),
      config: null,
      key: 'taxonomies',
      prefix: 'taxonomies',
    };
  });
}

/** Renames a place wherever the site names it, or (to = null) takes an unused one off the list. */
export function changePlace(
  db: Db,
  site: SiteRow,
  kind: PlaceKind,
  from: string,
  to: LocalizedText | null,
): Promise<ContentResult> {
  const same = (name: LocalizedText | undefined) => Boolean(name) && (name!.en || name!.ar) === from;
  return apply(db, site, (content) => {
    const places = content.taxonomies?.places ?? [];
    const field = { country: 'country', state: 'state', city: 'city', area: 'district' }[kind] as
      'country' | 'state' | 'city' | 'district';
    if (!to) {
      return {
        content: {
          ...content,
          taxonomies: { ...content.taxonomies, places: places.filter((p) => !(p.kind === kind && same(p.name))) },
        },
        config: null,
        key: from,
        prefix: null,
      };
    }
    const move = <T extends object>(item: T): T => {
      const holder = item as { [K in typeof field]?: LocalizedText };
      return same(holder[field]) ? { ...item, [field]: to } : item;
    };
    const cities = <T extends { cities: { name: LocalizedText }[] }>(item: T): T =>
      kind === 'city' && item.cities.some((c) => same(c.name))
        ? { ...item, cities: item.cities.map((c) => (same(c.name) ? { ...c, name: to } : c)) }
        : item;
    return {
      content: {
        ...content,
        taxonomies: {
          ...content.taxonomies,
          places: places.map((p) => {
            const next = p.kind === kind && same(p.name) ? { ...p, name: to } : p;
            const child = { country: 'state', state: 'city', city: 'area', area: '' }[kind];
            return next.kind === child && next.parent === from ? { ...next, parent: to.en || to.ar } : next;
          }),
        },
        properties: content.properties.map(move),
        projects: kind === 'city' || kind === 'area' ? content.projects.map(move) : content.projects,
        countries: content.countries.map(cities),
        destinations: content.destinations.map(cities),
        agents: content.agents.map((agent) => ({
          ...agent,
          areas: agent.areas.map((area) => ({
            ...area,
            name: kind === 'area' && same(area.name) ? to : area.name,
            ...(area.city ? { city: kind === 'city' && same(area.city) ? to : area.city } : {}),
          })),
        })),
      },
      config: null,
      key: to.en || to.ar,
      prefix: null,
    };
  });
}

export function saveAgency(
  db: Db,
  site: SiteRow,
  slug: string | null,
  etag: string | null,
  input: unknown,
): Promise<ContentResult> {
  const parsed = agencySchema.safeParse(input);
  if (!parsed.success) return Promise.resolve(invalid(parsed.error.issues.map((issue) => describeIssue(issue))));
  const agency: Agency = parsed.data;
  return apply(db, site, (content) => {
    const agencies = [...(content.agencies ?? [])];
    const index = slug === null ? -1 : agencies.findIndex((a) => a.slug === slug);
    if (slug !== null && index < 0) return { ok: false, reason: 'not-found' };
    if (index >= 0 && etagOf(agencies[index]) !== etag)
      return { ok: false, reason: 'conflict', etag: etagOf(agencies[index]) };
    if (index >= 0) agencies[index] = agency;
    else agencies.push(agency);
    const follow = <T extends { agency?: string }>(item: T): T =>
      slug !== null && item.agency === slug ? { ...item, agency: agency.slug } : item;
    return {
      content: {
        ...content,
        agencies,
        agents: content.agents.map(follow),
        properties: content.properties.map(follow),
      },
      config: null,
      key: agency.slug,
      prefix: `agencies.${index >= 0 ? index : agencies.length - 1}`,
    };
  });
}

/** Removes an agency; its agents and listings stay, without one. */
export function deleteAgency(db: Db, site: SiteRow, slug: string): Promise<ContentResult> {
  return apply(db, site, (content) => {
    if (!content.agencies?.some((a) => a.slug === slug)) return { ok: false, reason: 'not-found' };
    const leave = <T extends { agency?: string }>(item: T): T =>
      item.agency === slug ? without(item, 'agency') : item;
    return {
      content: {
        ...content,
        agencies: content.agencies.filter((a) => a.slug !== slug),
        agents: content.agents.map(leave),
        properties: content.properties.map(leave),
      },
      config: null,
      key: slug,
      prefix: null,
    };
  });
}

/** Listings from a file: a known id is updated, the others are added. All of them or none. */
export function importProperties(db: Db, site: SiteRow, rows: Record<string, unknown>[]): Promise<ContentResult> {
  return apply(db, site, (content) => {
    const properties = [...content.properties];
    const slugs = new Set(properties.map((p) => p.slug));
    let last = Math.max(
      0,
      ...properties.map((p) => p.property_id),
      ...content.projects.flatMap((p) => p.units.map((u) => u.property_id ?? 0)),
    );
    const now = new Date().toISOString();
    const problems: Problem[] = [];
    rows.forEach((row, line) => {
      const index = row.property_id ? properties.findIndex((p) => p.property_id === row.property_id) : -1;
      const old = index >= 0 ? properties[index]! : null;
      let slug = String(row.slug ?? old?.slug ?? '');
      if (!old || slug !== old.slug) for (let n = 2; slugs.has(slug); n += 1) slug = `${row.slug}-${n}`;
      const parsed = propertySchema.safeParse({
        ...old,
        ...row,
        slug,
        property_id: old?.property_id ?? (last += 1),
        created_at: old ? old.created_at : (row.created_at ?? now),
        updated_at: now,
      });
      if (!parsed.success) {
        for (const issue of parsed.error.issues.slice(0, 3)) {
          const p = describeIssue(issue);
          problems.push({
            ...p,
            path: `${line + 2}.${p.path}`,
            message: {
              en: `Row ${line + 2}, ${p.path}: ${p.message.en}`,
              ar: `السطر ${line + 2}، ${p.path}: ${p.message.ar}`,
            },
          });
        }
        return;
      }
      slugs.add(slug);
      if (old) properties[index] = parsed.data;
      else properties.push(parsed.data);
    });
    if (problems.length) return invalid(problems.slice(0, 30));
    return { content: { ...content, properties }, config: null, key: String(rows.length), prefix: null };
  });
}
