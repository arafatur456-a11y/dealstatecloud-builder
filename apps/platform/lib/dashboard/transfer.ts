/** Listings as CSV, a site's backup file, and listings and pages from WordPress and Elementor files. */
import {
  PROPERTY_TYPES,
  type FieldDef,
  type LocalizedText,
  type Property,
  type SectionInstance,
  type SiteConfig,
  type SiteContent,
  type TemplateManifest,
} from '@dsb/schema';
import { slugify } from '../content-model';
import { parseCsv, toCsv } from './model';

type Json = Record<string, unknown>;

/* ------------------------------------------------------------------ CSV of listings */

const TEXTS = ['title', 'description', 'city', 'district', 'country', 'state'] as const;
const NUMBERS = [
  'price_sar',
  'bedrooms',
  'bathrooms',
  'rooms',
  'master_bedrooms',
  'garage',
  'driver_room',
  'area_sqm',
  'land_area_sqm',
] as const;
const PLAIN = [
  'slug',
  'purpose',
  'rent_period',
  'type',
  'subtype',
  'status',
  'substatus',
  'video',
  'project',
  'agent',
  'agency',
] as const;
const LISTS = ['features', 'labels', 'gallery', 'floorplans'] as const;
export const CSV_COLUMNS = [
  'property_id',
  ...TEXTS.flatMap((k) => [`${k}_en`, `${k}_ar`]),
  ...PLAIN,
  ...NUMBERS,
  'near_park',
  'featured',
  'lat',
  'lng',
  ...LISTS,
  'custom',
  'created_at',
  'updated_at',
];

export function propertiesCsv(properties: readonly Property[]): string {
  return toCsv([
    CSV_COLUMNS,
    ...properties.map((p) => {
      const row: Json = { ...p, lat: p.geo?.lat, lng: p.geo?.lng, custom: p.custom ? JSON.stringify(p.custom) : '' };
      for (const key of TEXTS) {
        row[`${key}_en`] = p[key]?.en;
        row[`${key}_ar`] = p[key]?.ar;
      }
      for (const key of LISTS) row[key] = p[key]?.join('|');
      return CSV_COLUMNS.map((column) => row[column]);
    }),
  ]);
}

/** Rows of a listings file; columns that are left out keep what the listing has. */
export function propertiesFromCsv(text: string): Json[] | null {
  const [head, ...rows] = parseCsv(text);
  const columns = head?.map((h) => h.trim().toLowerCase()) ?? [];
  if (!columns.includes('title_en') && !columns.includes('title_ar') && !columns.includes('property_id')) return null;
  return rows.map((cells) => {
    const cell = Object.fromEntries(columns.map((c, i) => [c, (cells[i] ?? '').trim().replace(/^'(?=[=+\-@])/, '')]));
    const has = (key: string) => columns.includes(key);
    const row: Json = {};
    if (cell.property_id) row.property_id = Number(cell.property_id);
    for (const key of TEXTS)
      if (has(`${key}_en`) || has(`${key}_ar`)) {
        const value = { en: cell[`${key}_en`] ?? '', ar: cell[`${key}_ar`] ?? '' };
        const optional = key === 'country' || key === 'state';
        row[key] = optional && !value.en && !value.ar ? undefined : value;
      }
    for (const key of PLAIN) if (has(key)) row[key] = cell[key] || (key === 'rent_period' ? null : undefined);
    for (const key of NUMBERS) if (has(key)) row[key] = cell[key] ? Number(cell[key]!.replace(/,/g, '')) : undefined;
    for (const key of LISTS)
      if (has(key)) {
        const list = cell[key]!.split('|')
          .map((x) => x.trim())
          .filter(Boolean);
        row[key] = key === 'labels' && !list.length ? undefined : list;
      }
    for (const key of ['near_park', 'featured'])
      if (has(key))
        row[key] = cell[key] ? /^(true|1|yes|نعم)$/i.test(cell[key]!) : key === 'featured' ? false : undefined;
    if (has('lat') && has('lng'))
      row.geo = cell.lat && cell.lng ? { lat: Number(cell.lat), lng: Number(cell.lng) } : undefined;
    if (has('custom')) {
      try {
        row.custom = cell.custom ? JSON.parse(cell.custom) : undefined;
      } catch {
        row.custom = cell.custom; // reported as a problem of this row
      }
    }
    if (cell.created_at) row.created_at = cell.created_at;
    return row.property_id ? row : complete(row);
  });
}

/** What a new listing needs beyond what its file says. */
function complete(row: Json): Json {
  const none = { en: '', ar: '' };
  const title = (row.title ?? none) as LocalizedText;
  const purpose = row.purpose ?? 'sale';
  return {
    description: none,
    city: none,
    district: none,
    ...Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)),
    title,
    purpose,
    type: row.type ?? 'apartment',
    status: row.status ?? 'available',
    price_sar: row.price_sar ?? 0,
    area_sqm: row.area_sqm ?? 0,
    bedrooms: row.bedrooms ?? 0,
    bathrooms: row.bathrooms ?? 0,
    rent_period: purpose === 'rent' ? (row.rent_period ?? 'yearly') : null,
    slug: row.slug || slugify(title.en) || 'listing',
  };
}

/* ------------------------------------------------------------------ WordPress export files */

/** PHP's unserialize() for what WordPress stores: scalars and arrays. Null when it is anything else. */
export function phpUnserialize(text: string): unknown {
  const bytes = Buffer.from(text, 'utf8');
  let at = 0;
  const until = (end: string) => {
    const stop = bytes.indexOf(end, at);
    if (stop < 0) throw new Error('cut off');
    const part = bytes.toString('utf8', at, stop);
    at = stop + 1;
    return part;
  };
  const read = (depth: number): unknown => {
    if (depth > 20) throw new Error('too deep');
    const kind = String.fromCharCode(bytes[at]!);
    at += 2;
    if (kind === 'N') return null;
    if (kind === 'b') return until(';') === '1';
    if (kind === 'i' || kind === 'd') return Number(until(';'));
    if (kind === 's') {
      const length = Number(until(':'));
      const value = bytes.toString('utf8', at + 1, at + 1 + length);
      at += length + 3;
      return value;
    }
    if (kind !== 'a') throw new Error(`cannot read ${kind}`);
    const count = Number(until(':'));
    at += 1;
    const entries: [string, unknown][] = [];
    for (let i = 0; i < count; i += 1) entries.push([String(read(depth + 1)), read(depth + 1)]);
    at += 1;
    return entries.every(([key], i) => key === String(i)) ? entries.map(([, v]) => v) : Object.fromEntries(entries);
  };
  try {
    return read(0);
  } catch {
    return null;
  }
}

const cleanText = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#0?39;|&#8217;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const TYPE_WORDS: [RegExp, (typeof PROPERTY_TYPES)[number]][] = [
  [/villa|house|فيلا/i, 'villa'],
  [/town/i, 'townhouse'],
  [/duplex|دوبلكس/i, 'duplex'],
  [/penthouse|بنتهاوس/i, 'penthouse'],
  [/land|lot|plot|أرض/i, 'land'],
  [/building|عمارة/i, 'building'],
  [/office|مكتب/i, 'office'],
  [/shop|retail|commercial|محل/i, 'shop'],
  [/warehouse|مستودع/i, 'warehouse'],
  [/chalet|شاليه/i, 'chalet'],
  [/farm|مزرعة/i, 'farm'],
  [/floor|دور/i, 'floor'],
];

/**
 * Listings of a WordPress export (Tools → Export, or a demo's content.xml): Houzez's fields and terms, and those of
 * the DealState theme with both languages. Units of projects are left out: they belong to their project.
 */
export function propertiesFromWxr(xml: string): Json[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const text = (item: string, tag: string) => {
    const found = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(item)?.[1] ?? '';
    return found.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  };
  const files = new Map<string, string>();
  for (const item of items)
    if (text(item, 'wp:post_type') === 'attachment')
      files.set(text(item, 'wp:post_id'), text(item, 'wp:attachment_url'));
  const places = new Map<string, LocalizedText>();
  for (const block of xml.match(/<wp:term>[\s\S]*?<\/wp:term>/g) ?? []) {
    const name = { en: '', ar: '' };
    for (const meta of block.match(/<wp:termmeta>[\s\S]*?<\/wp:termmeta>/g) ?? []) {
      const lang = /^dsb_name_(en|ar)$/.exec(text(meta, 'wp:meta_key'))?.[1] as 'en' | 'ar' | undefined;
      if (lang) name[lang] = text(meta, 'wp:meta_value');
    }
    if (name.en || name.ar) places.set(`${text(block, 'wp:term_taxonomy')}:${text(block, 'wp:term_slug')}`, name);
  }
  const out: Json[] = [];
  for (const item of items) {
    if (text(item, 'wp:post_type') !== 'property') continue;
    const metas = new Map<string, string[]>();
    for (const block of item.match(/<wp:postmeta>[\s\S]*?<\/wp:postmeta>/g) ?? []) {
      const key = text(block, 'wp:meta_key');
      metas.set(key, [...(metas.get(key) ?? []), text(block, 'wp:meta_value')]);
    }
    if (metas.has('_dsb_unit_of')) continue;
    const meta = (key: string) => metas.get(key)?.[0] ?? '';
    const number = (key: string) => {
      const value = Number(meta(key).replace(/[^\d.]/g, ''));
      return meta(key) && Number.isFinite(value) ? value : undefined;
    };
    const whole = (key: string) => {
      const value = number(key);
      return value === undefined ? undefined : Math.round(value);
    };
    const terms = [...item.matchAll(/<category domain="([^"]+)" nicename="([^"]*)">([\s\S]*?)<\/category>/g)].map(
      (m) => ({
        taxonomy: m[1]!,
        slug: m[2]!,
        name: cleanText(m[3]!.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')),
      }),
    );
    const of = (taxonomy: string) => terms.filter((x) => x.taxonomy === taxonomy);
    // One language in the file: it goes in the field of its own script, and the other stays to be written.
    const single = (value: string): LocalizedText =>
      /[\u0600-\u06FF]/.test(value) ? { en: '', ar: value } : { en: value, ar: '' };
    const place = (taxonomy: string): LocalizedText => {
      const first = of(taxonomy)[0];
      return first ? (places.get(`${taxonomy}:${first.slug}`) ?? single(first.name)) : { en: '', ar: '' };
    };
    const stored = (key: string) => phpUnserialize(meta(key)) as never;
    const words = of('property_status')
      .map((x) => `${x.slug} ${x.name}`)
      .join(' ');
    const purpose = /rent|lease|إيجار/i.test(words) ? 'rent' : 'sale';
    const kind = of('property_type')[0];
    const type = (PROPERTY_TYPES as readonly string[]).includes(kind?.slug ?? '')
      ? kind!.slug
      : (TYPE_WORDS.find(([word]) => word.test(`${kind?.slug} ${kind?.name}`))?.[1] ?? 'apartment');
    const [lat, lng] = meta('fave_property_location').split(',').map(Number);
    const photos: string[] =
      (stored('_dsb_gallery') as string[] | null) ??
      (metas.get('fave_property_images') ?? [])
        .flatMap((id) => id.split(','))
        .map((id) => files.get(id.trim()) ?? '')
        .filter((url) => /^https:\/\/\S+$/.test(url));
    out.push(
      complete({
        title: stored('_dsb_title') ?? single(cleanText(text(item, 'title')).slice(0, 150)),
        description: stored('_dsb_description') ?? single(cleanText(text(item, 'content:encoded')).slice(0, 5000)),
        slug: slugify(text(item, 'wp:post_name')) || undefined,
        purpose,
        rent_period:
          purpose === 'rent'
            ? /month/i.test(meta('fave_property_price_postfix'))
              ? 'monthly'
              : meta('_dsb_rent_period') || 'yearly'
            : null,
        type,
        status: meta('_dsb_status') || (/sold|مباع/i.test(words) ? 'sold' : 'available'),
        price_sar: number('fave_property_price'),
        area_sqm: number('fave_property_size'),
        land_area_sqm: number('fave_property_land'),
        bedrooms: whole('fave_property_bedrooms'),
        bathrooms: whole('fave_property_bathrooms'),
        rooms: whole('fave_property_rooms'),
        master_bedrooms: whole('fave_property_master_bedrooms'),
        garage: whole('fave_property_garage'),
        driver_room: whole('fave_property_driver_room'),
        near_park: metas.has('fave_near_park') ? meta('fave_near_park') === '1' : undefined,
        featured: meta('fave_featured') === '1',
        video: /^https:\/\/\S+$/.test(meta('fave_video_url')) ? meta('fave_video_url') : undefined,
        city: place('property_city'),
        district: place('property_area'),
        ...(of('property_country').length ? { country: place('property_country') } : {}),
        ...(of('property_state').length ? { state: place('property_state') } : {}),
        features:
          (stored('_dsb_features') as string[] | null) ??
          of('property_feature')
            .map((x) =>
              x.slug
                .replace(/-/g, '_')
                .replace(/[^a-z0-9_]/g, '')
                .slice(0, 40),
            )
            .filter((x) => /^[a-z]/.test(x))
            .slice(0, 40),
        geo: Number.isFinite(lat) && Number.isFinite(lng) && meta('fave_property_location') ? { lat, lng } : undefined,
        gallery: photos.slice(0, 60),
        floorplans: (stored('_dsb_floorplans') as string[] | null) ?? undefined,
      }),
    );
  }
  return out;
}

/** Links to agents and projects that this site does not have are left out of imported listings. */
export function knownRefs(rows: Json[], content: SiteContent): Json[] {
  const has = {
    agent: new Set(content.agents.map((x) => x.slug)),
    project: new Set(content.projects.map((x) => x.slug)),
    agency: new Set(content.agencies?.map((x) => x.slug)),
  };
  return rows.map((row) => {
    const next = { ...row };
    for (const [key, known] of Object.entries(has)) if (next[key] && !known.has(String(next[key]))) delete next[key];
    return next;
  });
}

/* ------------------------------------------------------------------ Elementor templates */

const isEmpty = (value: unknown) => value === undefined || value === '' || value === null;

function leafData(key: string, field: FieldDef, s: Json, image: (url: string) => string): unknown {
  const text = (name: string, localized: boolean) => {
    if (!localized) return isEmpty(s[name]) ? undefined : String(s[name]);
    const value = { en: String(s[`${name}__en`] ?? ''), ar: String(s[`${name}__ar`] ?? '') };
    return value.en || value.ar ? value : undefined;
  };
  const localized = 'localized' in field && Boolean(field.localized);
  const file = (value: unknown) => image(String((value as { url?: string } | undefined)?.url ?? ''));
  switch (field.kind) {
    case 'text':
    case 'richtext':
      return text(key, localized);
    case 'link': {
      const href = String(s[`${key}__href`] ?? '');
      const label = text(`${key}__label`, localized);
      return href && label ? { label, href } : undefined;
    }
    case 'image':
      return file(s[key]) || undefined;
    case 'images':
      return (Array.isArray(s[key]) ? (s[key] as unknown[]) : []).map(file).filter(Boolean);
    case 'number':
      return isEmpty(s[key]) || !Number.isFinite(Number(s[key])) ? undefined : Number(s[key]);
    case 'toggle':
      return s[key] === 'yes';
    case 'ref': {
      const ids = ((s[`${key}__ids`] as unknown[] | undefined) ?? []).map((id) =>
        field.collection === 'properties' && /^\d+$/.test(String(id)) ? Number(id) : String(id),
      );
      const filter = Object.fromEntries(
        String(s[`${key}__filter`] ?? '')
          .split(';')
          .map((pair) => pair.trim().split('='))
          .filter((pair) => pair.length === 2)
          .map(([name, match]) => [
            name!,
            match === 'true' ? true : match === 'false' ? false : /^\d+$/.test(match!) ? Number(match) : match,
          ]),
      );
      return {
        ...(ids.length ? { ids } : {}),
        ...(Object.keys(filter).length ? { filter } : {}),
        ...(s[`${key}__sort`] ? { sort: s[`${key}__sort`] } : {}),
        ...(s[`${key}__limit`] ? { limit: Number(s[`${key}__limit`]) } : {}),
      };
    }
    case 'list':
      return ((Array.isArray(s[key]) ? s[key] : []) as Json[]).map((row) =>
        Object.fromEntries(
          Object.entries(field.item)
            .map(([k, f]) => [k, leafData(k, f as FieldDef, row, image)] as const)
            .filter(([, v]) => v !== undefined),
        ),
      );
    default:
      return isEmpty(s[key]) ? undefined : s[key];
  }
}

/** The DealState widgets of an Elementor template, as sections of this design; others are left out. */
export function sectionsFromElementor(
  template: unknown,
  manifest: TemplateManifest,
): { sections: SectionInstance[]; skipped: number } {
  const defs = new Map(manifest.sections.map((s) => [s.type, s]));
  const image = (url: string) =>
    /\/(media\/[A-Za-z0-9._\-/]+\.[A-Za-z0-9]{2,5})$/.exec(url.includes('/demo/') ? url : '')?.[1] ??
    (/^https:\/\/[^\s"<>]+$/.test(url) || url.startsWith('media/') ? url : '');
  const sections: SectionInstance[] = [];
  let skipped = 0;
  const uids = new Set<string>();
  const walk = (elements: unknown, depth = 0) => {
    if (!Array.isArray(elements) || depth > 20) return;
    for (const element of elements as { elType?: string; widgetType?: string; settings?: Json; elements?: unknown }[]) {
      if (element?.elType === 'widget') {
        const def = defs.get(String(element.widgetType ?? '').replace(/^dsb-/, ''));
        if (!def || !String(element.widgetType).startsWith('dsb-')) skipped += 1;
        else {
          const s = element.settings ?? {};
          let uid = /^[a-z][a-z0-9-]{0,31}$/.test(String(s.dsb_uid)) ? String(s.dsb_uid) : def.type.slice(0, 28);
          for (let n = 2; uids.has(uid); n += 1) uid = `${uid.replace(/-\d+$/, '').slice(0, 28)}-${n}`;
          uids.add(uid);
          sections.push({
            uid,
            type: def.type,
            enabled: s.dsb_enabled !== '',
            data: Object.fromEntries(
              Object.entries(def.fields)
                .map(([key, field]) => [key, leafData(key, field, s, image)] as const)
                .filter(([, value]) => value !== undefined),
            ),
          });
        }
      }
      walk(element?.elements, depth + 1);
    }
  };
  walk((template as { content?: unknown })?.content);
  return { sections, skipped };
}

/* ------------------------------------------------------------------ backup */

export const BACKUP_KIND = 'dealstate-site';
export const backup = (site: { config: SiteConfig; content: SiteContent }, at = new Date()) => ({
  kind: BACKUP_KIND,
  version: 1,
  exportedAt: at.toISOString(),
  config: site.config,
  content: site.content,
});
