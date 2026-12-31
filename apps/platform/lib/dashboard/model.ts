/**
 * What the dashboard's pages share, in the browser and on the server: filtering listings, places and names,
 * reviews and partners found in a site's pages, and CSV.
 */
import {
  PROPERTY_PURPOSES,
  PROPERTY_STATUSES,
  PROPERTY_TYPES,
  type LocalizedText,
  type PageKey,
  type Property,
  type SiteConfig,
  type SiteContent,
  type Taxonomies,
  type TemplateManifest,
} from '@dsb/schema';
import { propertyTypeLabel } from '../content-model';

export type L = 'en' | 'ar';
export interface Option {
  value: string;
  label: string;
}

const t = (en: string, ar: string): LocalizedText => ({ en, ar });
export const STATUS_NAMES: Record<(typeof PROPERTY_STATUSES)[number], LocalizedText> = {
  available: t('Available', 'متاح'),
  reserved: t('Reserved', 'محجوز'),
  sold: t('Sold', 'مباع'),
  rented: t('Rented', 'مؤجر'),
};
export const PURPOSE_NAMES: Record<(typeof PROPERTY_PURPOSES)[number], LocalizedText> = {
  sale: t('For sale', 'للبيع'),
  rent: t('For rent', 'للإيجار'),
};

/** The names a site's types, statuses and purposes go by, its own ones included. */
export function names(tax: Taxonomies | undefined) {
  const merge = (base: readonly string[], label: (key: string) => LocalizedText, own: Taxonomies['types'] = []) => {
    const mine = new Map(own.map((item) => [item.key, item]));
    return [
      ...base.map((key) => ({ key, base: key, label: mine.get(key)?.label ?? label(key), own: false })),
      ...own
        .filter((item) => !base.includes(item.key))
        .map((item) => ({ key: item.key, base: item.base as string, label: item.label, own: true })),
    ];
  };
  return {
    types: merge(PROPERTY_TYPES, propertyTypeLabel, tax?.types),
    statuses: merge(
      PROPERTY_STATUSES,
      (key) => STATUS_NAMES[key as keyof typeof STATUS_NAMES],
      tax?.statuses as unknown as Taxonomies['types'],
    ),
    purposes: merge(
      PROPERTY_PURPOSES,
      (key) => PURPOSE_NAMES[key as keyof typeof PURPOSE_NAMES],
      tax?.purposes as unknown as Taxonomies['types'],
    ),
  };
}
export type Names = ReturnType<typeof names>;

export const pick = (text: LocalizedText | undefined, lang: L) =>
  text?.[lang] || text?.[lang === 'ar' ? 'en' : 'ar'] || '';
export const typeKey = (p: Property) => p.subtype ?? p.type;
export const statusKey = (p: Property) => p.substatus ?? p.status;
export const nameIn = (list: { key: string; label: LocalizedText }[], key: string, lang: L) =>
  pick(list.find((item) => item.key === key)?.label, lang) || key;

/* ------------------------------------------------------------------ listings: filter, sort, pages */

export interface PropertyFilter {
  q?: string;
  id?: string;
  city?: string;
  type?: string;
  status?: string;
  purpose?: string;
  featured?: string;
  label?: string;
  agent?: string;
  from?: string;
  to?: string;
  sort?: string;
}
export const FILTER_KEYS = [
  'q',
  'id',
  'city',
  'type',
  'status',
  'purpose',
  'featured',
  'label',
  'agent',
  'from',
  'to',
  'sort',
] as const;

/** The day a listing was added. Those from before dates were kept count as added with the site. */
export const addedOn = (p: Property, siteCreated: string) => (p.created_at ?? siteCreated).slice(0, 10);

export function filterProperties(list: readonly Property[], filter: PropertyFilter, siteCreated: string): Property[] {
  const words = (filter.q ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const id = (filter.id ?? '').replace(/\D/g, '');
  const found = list.filter((p) => {
    if (id && String(p.property_id) !== id) return false;
    if (filter.city && p.city.en !== filter.city) return false;
    // A base type or status also finds the site's own ones built on it.
    if (filter.type && typeKey(p) !== filter.type && p.type !== filter.type) return false;
    if (filter.status && statusKey(p) !== filter.status && p.status !== filter.status) return false;
    if (filter.purpose && p.purpose !== filter.purpose) return false;
    if (filter.featured && String(p.featured) !== (filter.featured === 'yes' ? 'true' : 'false')) return false;
    if (filter.label && !p.labels?.includes(filter.label)) return false;
    if (filter.agent && p.agent !== filter.agent) return false;
    const day = addedOn(p, siteCreated);
    if (filter.from && day < filter.from) return false;
    if (filter.to && day > filter.to) return false;
    if (!words.length) return true;
    const text = [p.property_id, p.slug, p.title.en, p.title.ar, p.city.en, p.city.ar, p.district.en, p.district.ar]
      .join(' ')
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const [key = 'added', dir = 'desc'] = (filter.sort ?? 'added-desc').split('-');
  const value = (p: Property): string | number =>
    key === 'price'
      ? p.price_sar
      : key === 'title'
        ? p.title.en.toLowerCase()
        : key === 'id'
          ? p.property_id
          : `${p.created_at ?? siteCreated}`;
  const sign = dir === 'asc' ? 1 : -1;
  return found.sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return (x < y ? -1 : x > y ? 1 : a.property_id - b.property_id) * sign;
  });
}

/** Cities the listings are in, by their English name. */
export function cityOptions(content: SiteContent, lang: L): Option[] {
  const cities = new Map(content.properties.map((p) => [p.city.en, pick(p.city, lang)]));
  return [...cities].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, lang));
}

/* ------------------------------------------------------------------ places */

export type PlaceKind = 'country' | 'state' | 'city' | 'area';
export interface PlaceRow {
  kind: PlaceKind;
  name: LocalizedText;
  parent?: string;
  /** Listings and projects there. */
  used: number;
}

/** Every place the site knows: those it lists, and those its listings and projects are in. */
export function placeRows(content: SiteContent): PlaceRow[] {
  const rows = new Map<string, PlaceRow>();
  const add = (kind: PlaceKind, name: LocalizedText | undefined, used: number, parent?: string) => {
    const id = name?.en || name?.ar;
    if (!name || !id) return;
    const key = `${kind}:${id}`;
    const row = rows.get(key);
    if (row) {
      row.used += used;
      row.parent ??= parent;
    } else rows.set(key, { kind, name, used, ...(parent ? { parent } : {}) });
  };
  for (const place of content.taxonomies?.places ?? []) add(place.kind, place.name, 0, place.parent);
  for (const p of content.properties) {
    add('country', p.country, 1);
    add('state', p.state, 1, p.country?.en);
    add('city', p.city, 1, p.state?.en);
    add('area', p.district, 1, p.city.en);
  }
  for (const p of content.projects) {
    add('city', p.city, 1);
    add('area', p.district, 1, p.city.en);
  }
  return [...rows.values()].sort((a, b) => a.name.en.localeCompare(b.name.en));
}

/* ------------------------------------------------------------------ reviews and partners */

export interface ListPlace {
  page: PageKey;
  index: number;
  type: string;
  /** Field that holds the items. */
  field: string;
  label: LocalizedText;
  count: number;
}
export type Showcase = 'reviews' | 'partners';

/** Is this list of a section one of reviews (a quote and who said it) or of partners (a logo and a name)? */
function showcaseOf(item: Record<string, { kind: string }>): Showcase | null {
  if (item.quote && item.name) return 'reviews';
  if (item.logo?.kind === 'image' && item.name) return 'partners';
  return null;
}

/** Where a site's pages show reviews or partners. They are edited there, so the design and the dashboard agree. */
export function showcases(config: SiteConfig, manifest: TemplateManifest, what: Showcase): ListPlace[] {
  const defs = new Map(manifest.sections.map((s) => [s.type, s]));
  const out: ListPlace[] = [];
  for (const [page, value] of Object.entries(config.pages))
    value?.sections.forEach((section, index) => {
      const def = defs.get(section.type);
      for (const [field, spec] of Object.entries(def?.fields ?? {}))
        if (spec.kind === 'list' && showcaseOf(spec.item) === what)
          out.push({
            page: page as PageKey,
            index,
            type: section.type,
            field,
            label: def!.label,
            count: ((section.data[field] ?? def!.defaults[field] ?? []) as unknown[]).length,
          });
    });
  return out;
}

/** The section to add for a design's page without one. */
export function showcaseSection(manifest: TemplateManifest, what: Showcase): string | null {
  const fits = manifest.sections.filter(
    (s) =>
      s.pages.includes('home') && Object.values(s.fields).some((f) => f.kind === 'list' && showcaseOf(f.item) === what),
  );
  return fits[0]?.type ?? null;
}

/* ------------------------------------------------------------------ CSV */

/** One CSV cell. A leading = + - @ would run as a formula in a spreadsheet, so it is quoted as text. */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(text) && !/^[+-]?\d[\d\s]*$/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** With a byte order mark, so Excel reads the Arabic. */
export const toCsv = (rows: unknown[][]) => `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  const comma =
    (source.split('\n', 1)[0]!.match(/;/g)?.length ?? 0) > (source.split('\n', 1)[0]!.match(/,/g)?.length ?? 0)
      ? ';'
      : ',';
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i]!;
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === comma) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}
