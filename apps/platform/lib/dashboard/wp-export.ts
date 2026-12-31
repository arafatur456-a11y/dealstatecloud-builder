/**
 * A site in WordPress's own import formats, for the DealState theme: content.xml (WordPress Importer and One Click
 * Demo Import), customizer.dat, and one Elementor template per page. The same shapes as the theme's demo packages
 * (wordpress/dealstate-theme/tests/demo-package.php and elementor-templates.php); test/dashboard.test.ts compares.
 */
import { createHash } from 'node:crypto';
import type { FieldDef, LocalizedText, SiteConfig, SiteContent, TemplateManifest } from '@dsb/schema';

import { builderT, type BuilderKey } from '../builder-i18n';

const pageName = (page: string) => builderT('en')(`page.${page}` as BuilderKey);
type Json = Record<string, unknown>;
const md5 = (text: string) => createHash('md5').update(text).digest('hex');

/** PHP's serialize() for JSON values; `float` keeps whole numbers as floats. */
export function phpSerialize(value: unknown, float = false): string {
  if (value === null || value === undefined) return 'N;';
  if (typeof value === 'boolean') return `b:${value ? 1 : 0};`;
  if (typeof value === 'number') return Number.isInteger(value) && !float ? `i:${value};` : `d:${value};`;
  if (typeof value === 'string') return `s:${Buffer.byteLength(value)}:"${value}";`;
  const entries: [string | number, unknown][] = Array.isArray(value)
    ? value.map((item, index) => [index, item])
    : Object.entries(value as Json).filter(([, item]) => item !== undefined);
  return `a:${entries.length}:{${entries.map(([k, v]) => phpSerialize(k) + phpSerialize(v, float)).join('')}}`;
}

const cdata = (text: string) => `<![CDATA[${text.replaceAll(']]>', ']]]]><![CDATA[>')}]]>`;
const xmlText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slugOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Images as WordPress can load them: files of the published site by their address, the design's own by name. */
export type MediaOut = (ref: string) => string;

function mapMedia<T>(value: T, media: MediaOut): T {
  if (typeof value === 'string') return (value.startsWith('media/') ? media(value) : value) as T;
  if (Array.isArray(value)) return value.map((item) => mapMedia(item, media)) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapMedia(v, media)])) as T;
  return value;
}

/* ------------------------------------------------------------------ Elementor */

/** Section data as Elementor widget settings (inc/Editor/Fields.php settings()). */
export function elementorSettings(
  fields: Record<string, FieldDef>,
  data: Json,
  defaults: Json,
  image: (ref: string) => { id: string; url: string },
): Json {
  const merged = { ...defaults, ...data };
  return Object.assign(
    {},
    ...Object.entries(fields).map(([key, field]) => leaf(key, field, merged[key], image)),
  ) as Json;
}

const texts = (name: string, localized: boolean, value: unknown): Json => {
  if (!localized) return { [name]: typeof value === 'string' ? value : '' };
  const text = (value ?? {}) as Partial<LocalizedText>;
  return { [`${name}__en`]: text.en ?? '', [`${name}__ar`]: text.ar ?? '' };
};

function leaf(key: string, field: FieldDef, value: unknown, image: (ref: string) => { id: string; url: string }): Json {
  const localized = 'localized' in field && Boolean(field.localized);
  switch (field.kind) {
    case 'text':
    case 'richtext':
      return texts(key, localized, value);
    case 'link': {
      const link = (value ?? {}) as { label?: unknown; href?: string };
      return { ...texts(`${key}__label`, localized, link.label), [`${key}__href`]: link.href ?? '' };
    }
    case 'image':
      return { [key]: typeof value === 'string' && value ? image(value) : { id: '', url: '' } };
    case 'images':
      return { [key]: Array.isArray(value) ? value.map((ref) => image(String(ref))) : [] };
    case 'number':
      return { [key]: typeof value === 'number' ? value : '' };
    case 'toggle':
      return { [key]: value === true ? 'yes' : '' };
    case 'ref': {
      const ref = (value ?? {}) as { ids?: unknown[]; filter?: Json; sort?: string; limit?: number };
      return {
        [`${key}__ids`]: (ref.ids ?? []).map(String),
        [`${key}__filter`]: Object.entries(ref.filter ?? {})
          .map(([name, match]) => `${name}=${String(match)}`)
          .join('; '),
        [`${key}__sort`]: ref.sort ?? '',
        [`${key}__limit`]: ref.limit ?? '',
      };
    }
    case 'list':
      return {
        [key]: ((Array.isArray(value) ? value : []) as Json[]).map((item, index) => ({
          _id: md5(`${key}:${index}`).slice(0, 7),
          ...Object.assign({}, ...Object.entries(field.item).map(([k, f]) => leaf(k, f as FieldDef, item[k], image))),
        })),
      };
    default:
      return { [key]: typeof value === 'string' ? value : '' };
  }
}

type Page = NonNullable<SiteConfig['pages'][keyof SiteConfig['pages']]>;

function widgets(page: Page, manifest: TemplateManifest, id: (uid: string, index: number) => string, media: MediaOut) {
  const defs = new Map(manifest.sections.map((s) => [s.type, s]));
  const image = (ref: string) => ({ id: '', url: media(ref) });
  return page.sections.flatMap((section, index) => {
    const def = defs.get(section.type);
    if (!def) return [];
    return [
      {
        id: id(section.uid, index),
        elType: 'widget',
        widgetType: `dsb-${section.type}`,
        settings: {
          ...elementorSettings(def.fields, section.data, def.defaults as Json, image),
          dsb_uid: section.uid,
          dsb_enabled: section.enabled ? 'yes' : '',
        },
        elements: [],
      },
    ];
  });
}

const layout = (section: string, column: string, elements: unknown[]) => [
  {
    id: section,
    elType: 'section',
    isInner: false,
    settings: { layout: 'full_width', gap: 'no' },
    elements: [{ id: column, elType: 'column', isInner: false, settings: { _column_size: 100 }, elements }],
  },
];

/** One Elementor template (Templates → Import) for a page. */
export function elementorTemplate(config: SiteConfig, manifest: TemplateManifest, page: string, media: MediaOut) {
  const id = (seed: string) => md5(`${manifest.id}${page}${seed}`).slice(0, 7);
  return {
    version: '0.4',
    title: `${manifest.name.en} - ${page}`,
    type: 'page',
    page_settings: [],
    content: layout(
      id('s'),
      id('c'),
      widgets(config.pages[page as keyof SiteConfig['pages']]!, manifest, (uid, i) => id(`${uid}${i}`), media),
    ),
  };
}

/* ------------------------------------------------------------------ content.xml */

interface Term {
  id: number;
  taxonomy: string;
  slug: string;
  name: string;
  names?: LocalizedText;
}
interface Post {
  id: number;
  type: string;
  title: string;
  slug: string;
  order: number;
  terms: Term[];
  meta: [string, string][];
}

const PROJECT_META: Record<string, string> = {
  name: '_dsb_name',
  summary: '_dsb_summary',
  description: '_dsb_description',
  status: '_dsb_project_status',
  geo: '_dsb_geo',
  handover: '_dsb_handover',
  cover: '_dsb_cover',
  gallery: '_dsb_gallery',
  starting_price_sar: '_dsb_starting_price',
  unitTypes: '_dsb_unit_types',
  masterplan: '_dsb_masterplan',
  paymentPlans: '_dsb_payment_plans',
  progress: '_dsb_progress',
  brochures: '_dsb_brochures',
  amenities: '_dsb_amenities',
};
const AGENT_META: Record<string, string> = {
  name: '_dsb_agent_name',
  role: '_dsb_agent_role',
  region: '_dsb_agent_region',
  bio: '_dsb_agent_bio',
  photo: '_dsb_agent_photo',
  fal: '_dsb_agent_fal',
  languages: '_dsb_agent_languages',
  phone: '_dsb_agent_phone',
  whatsapp: '_dsb_agent_whatsapp',
  email: '_dsb_agent_email',
  years: '_dsb_agent_years',
  closed_sar: '_dsb_agent_closed',
  response_minutes: '_dsb_agent_response',
  areas: '_dsb_agent_areas',
};
const named = (prefix: string, keys: string[]) => Object.fromEntries(keys.map((k) => [k, `_dsb_${prefix}_${k}`]));
const PLACE_TYPES: [keyof SiteContent & ('countries' | 'destinations' | 'insights'), string, Record<string, string>][] =
  [
    ['countries', 'dsb_country', named('country', ['name', 'tagline', 'summary', 'image', 'cities', 'geo'])],
    [
      'destinations',
      'dsb_destination',
      named('destination', ['name', 'category', 'tagline', 'summary', 'image', 'gallery', 'cities', 'geo']),
    ],
    ['insights', 'dsb_insight', named('insight', ['title', 'category', 'date', 'excerpt', 'body', 'image', 'author'])],
  ];
const TYPE_NAMES: Record<string, [string, string]> = {
  apartment: ['Apartment', 'شقة'],
  villa: ['Villa', 'فيلا'],
  townhouse: ['Townhouse', 'تاون هاوس'],
  duplex: ['Duplex', 'دوبلكس'],
  penthouse: ['Penthouse', 'بنتهاوس'],
  floor: ['Floor', 'دور'],
  land: ['Land', 'أرض'],
  building: ['Building', 'عمارة'],
  office: ['Office', 'مكتب'],
  shop: ['Shop', 'محل'],
  warehouse: ['Warehouse', 'مستودع'],
  chalet: ['Chalet', 'شاليه'],
  farm: ['Farm', 'مزرعة'],
};
const main = (text: LocalizedText | undefined, lang: 'en' | 'ar') => text?.[lang] || text?.en || text?.ar || '';

export interface WpSite {
  config: SiteConfig;
  content: SiteContent;
  manifest: TemplateManifest;
  /** Images of listings, agents and page sections. */
  media: MediaOut;
  /** Images inside Elementor's own data, which must be full addresses. */
  elementorMedia: MediaOut;
  /** Address the export names as its source. */
  url: string;
}

export function wxr({ config, content: source, manifest, media, elementorMedia, url }: WpSite): string {
  const content = mapMedia(source, media);
  const lang = config.site.languages.default;
  const terms = new Map<string, Term>();
  const posts: Post[] = [];

  const term = (taxonomy: string, slug: string, name: string, names?: LocalizedText): Term => {
    const key = `${taxonomy}:${slug}`;
    let found = terms.get(key);
    if (!found) terms.set(key, (found = { id: terms.size + 1, taxonomy, slug, name, ...(names ? { names } : {}) }));
    return found;
  };
  const place = (taxonomy: string, name: LocalizedText): Term[] => {
    const text = name.en.trim() || name.ar.trim();
    if (!text) return [];
    return [term(taxonomy, slugOf(text) || `place-${md5(text).slice(0, 10)}`, text, name)];
  };
  const post = (type: string, title: string, slug: string, order: number): Post => {
    const next: Post = { id: posts.length + 1, type, title, slug, order, terms: [], meta: [] };
    posts.push(next);
    return next;
  };
  const set = (p: Post, key: string, value: unknown, float = false) => {
    if (value === undefined || value === null || value === '') return;
    if (typeof value === 'object' && !Object.keys(value).length) return;
    p.meta.push([key, typeof value === 'object' ? phpSerialize(value, float) : String(value)]);
  };
  const fields = (p: Post, item: Json, map: Record<string, string>) => {
    for (const [key, meta] of Object.entries(map)) {
      const value = item[key];
      const text =
        value && typeof value === 'object' && 'en' in value && 'ar' in value ? (value as LocalizedText) : null;
      if (text && !text.en && !text.ar && map !== PROJECT_META) continue;
      set(p, meta, value, key === 'geo');
    }
  };

  content.agents.forEach((agent, i) =>
    fields(post('dsb_agent', main(agent.name, lang), agent.slug, i), agent as unknown as Json, AGENT_META),
  );
  content.projects.forEach((project, i) => {
    const p = post('dsb_project', main(project.name, lang), project.slug, i);
    fields(p, project as unknown as Json, PROJECT_META);
    const where = () => [...place('property_city', project.city), ...place('property_area', project.district)];
    p.terms = where();
    const types = new Map(project.unitTypes.map((type) => [type.id, type]));
    project.units.forEach((unit, order) => {
      const u = post(
        'property',
        `${main(project.name, lang)} – ${unit.id}`,
        slugOf(`${project.slug}-${unit.id}`),
        order,
      );
      set(u, '_dsb_unit_of', p.id);
      set(u, '_dsb_unit_id', unit.id);
      set(u, '_dsb_unit_type', unit.type);
      set(u, '_dsb_floor', unit.floor);
      set(u, '_dsb_floorplan', unit.floorplan);
      set(u, 'fave_property_size', unit.area_sqm);
      set(u, 'fave_property_price', unit.price_sar);
      set(u, '_dsb_status', unit.status);
      set(u, 'fave_property_bedrooms', types.get(unit.type)?.bedrooms ?? 0);
      u.terms = where();
    });
  });
  content.properties.forEach((p, i) => {
    const w = post('property', main(p.title, lang), p.slug, i);
    set(w, '_dsb_title', p.title);
    set(w, '_dsb_description', p.description);
    set(w, 'fave_property_price', p.price_sar);
    set(w, 'fave_property_bedrooms', p.bedrooms);
    set(w, 'fave_property_bathrooms', p.bathrooms);
    set(w, 'fave_property_size', p.area_sqm);
    set(w, '_dsb_status', p.status);
    set(w, '_dsb_rent_period', p.rent_period);
    set(w, 'fave_property_rooms', p.rooms);
    set(w, 'fave_property_master_bedrooms', p.master_bedrooms);
    set(w, 'fave_property_garage', p.garage);
    set(w, 'fave_property_driver_room', p.driver_room);
    set(w, 'fave_property_land', p.land_area_sqm);
    if (p.near_park !== undefined) set(w, 'fave_near_park', p.near_park ? '1' : '0');
    if (p.featured) set(w, 'fave_featured', '1');
    set(w, 'fave_video_url', p.video);
    set(w, '_dsb_project', p.project);
    set(w, '_dsb_agent_slug', p.agent);
    if (p.geo) set(w, 'fave_property_location', `${p.geo.lat},${p.geo.lng}`);
    set(w, '_dsb_gallery', p.gallery);
    set(w, '_dsb_floorplans', p.floorplans);
    set(w, '_dsb_features', p.features);
    const [en, ar] = TYPE_NAMES[p.type]!;
    w.terms = [
      term('property_type', p.type, en, { en, ar }),
      p.purpose === 'rent'
        ? term('property_status', 'for-rent', 'For Rent', { en: 'For Rent', ar: 'للإيجار' })
        : term('property_status', 'for-sale', 'For Sale', { en: 'For Sale', ar: 'للبيع' }),
      ...p.features.map((key) => {
        const label = key.replace(/_/g, ' ');
        return term('property_feature', key, label[0]!.toUpperCase() + label.slice(1));
      }),
      ...place('property_city', p.city),
      ...place('property_area', p.district),
    ];
  });
  for (const [collection, type, map] of PLACE_TYPES)
    (content[collection] as unknown as (Json & { slug: string })[]).forEach((item, i) =>
      fields(post(type, main((item.title ?? item.name) as LocalizedText, lang), item.slug, i), item, map),
    );
  for (const [key, page] of Object.entries(config.pages)) {
    if (!page) continue;
    const p = post('dsb_page', `${pageName(key)} · ${manifest.name.en}`, `${manifest.id}-${key}`, 0);
    set(p, '_dsb_design', manifest.id);
    set(p, '_dsb_page', key);
    const known = new Set(manifest.sections.map((s) => s.type));
    const sections = page.sections
      .filter((s) => known.has(s.type))
      .map(({ uid, type, enabled, data }) => ({
        uid,
        type,
        enabled,
        data: mapMedia(data, media),
      }));
    set(p, '_dsb_sections', JSON.stringify(sections));
    const id = (kind: string, seed: string) => md5(`${kind}:${seed}`).slice(0, 7);
    set(
      p,
      '_elementor_data',
      JSON.stringify(
        layout(
          id('s', manifest.id),
          id('c', manifest.id),
          widgets(page, manifest, (uid, i) => id('w', `${uid}:${i}`), elementorMedia),
        ),
      ),
    );
    set(p, '_elementor_edit_mode', 'builder');
    set(p, '_elementor_template_type', 'wp-page');
  }

  const date = (id: number) => new Date(Date.UTC(2026, 0, 1, 9, id)).toISOString().slice(0, 19).replace('T', ' ');
  const termXml = [...terms.values()].map(
    (x) =>
      `<wp:term><wp:term_id>${x.id}</wp:term_id><wp:term_taxonomy>${cdata(x.taxonomy)}</wp:term_taxonomy><wp:term_slug>${cdata(x.slug)}</wp:term_slug><wp:term_parent></wp:term_parent><wp:term_name>${cdata(x.name)}</wp:term_name>${
        x.names
          ? (['en', 'ar'] as const)
              .map(
                (l) =>
                  `<wp:termmeta><wp:meta_key>${cdata(`dsb_name_${l}`)}</wp:meta_key><wp:meta_value>${cdata(x.names![l])}</wp:meta_value></wp:termmeta>`,
              )
              .join('')
          : ''
      }</wp:term>`,
  );
  const items = posts.map((p) =>
    [
      '<item>',
      `<title>${cdata(p.title)}</title>`,
      '<link></link>',
      '<pubDate></pubDate>',
      `<dc:creator>${cdata('admin')}</dc:creator>`,
      `<guid isPermaLink="false">${xmlText(url)}/export/${p.type}/${xmlText(p.slug)}</guid>`,
      '<description></description>',
      '<content:encoded><![CDATA[]]></content:encoded>',
      '<excerpt:encoded><![CDATA[]]></excerpt:encoded>',
      `<wp:post_id>${p.id}</wp:post_id>`,
      // A minute apart: the WordPress Importer takes a post with the same title and date for the same post.
      `<wp:post_date>${cdata(date(p.id))}</wp:post_date>`,
      `<wp:post_date_gmt>${cdata(date(p.id))}</wp:post_date_gmt>`,
      '<wp:comment_status>closed</wp:comment_status>',
      '<wp:ping_status>closed</wp:ping_status>',
      `<wp:post_name>${cdata(p.slug)}</wp:post_name>`,
      '<wp:status>publish</wp:status>',
      '<wp:post_parent>0</wp:post_parent>',
      `<wp:menu_order>${p.order}</wp:menu_order>`,
      `<wp:post_type>${cdata(p.type)}</wp:post_type>`,
      '<wp:post_password></wp:post_password>',
      '<wp:is_sticky>0</wp:is_sticky>',
      ...p.terms.map((x) => `<category domain="${x.taxonomy}" nicename="${x.slug}">${cdata(x.name)}</category>`),
      ...p.meta.map(
        ([key, value]) =>
          `<wp:postmeta><wp:meta_key>${cdata(key)}</wp:meta_key><wp:meta_value>${cdata(value)}</wp:meta_value></wp:postmeta>`,
      ),
      '</item>',
    ].join('\n'),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8" ?>',
    '<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:wfw="http://wellformedweb.org/CommentAPI/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:wp="http://wordpress.org/export/1.2/">',
    '<channel>',
    `<title>${xmlText(config.brand.name.en)}</title>`,
    `<link>${xmlText(url)}</link>`,
    '<description></description>',
    `<language>${lang}</language>`,
    '<wp:wxr_version>1.2</wp:wxr_version>',
    `<wp:base_site_url>${xmlText(url)}</wp:base_site_url>`,
    `<wp:base_blog_url>${xmlText(url)}</wp:base_blog_url>`,
    ...termXml,
    ...items,
    '</channel>',
    '</rss>',
    '',
  ].join('\n');
}

/** The design, languages, brand and contact details for the Customizer; pictures are chosen in WordPress. */
export function customizerDat(config: SiteConfig, designId: string): string {
  const { brand, seo, site } = config;
  const both = (name: string, text?: LocalizedText) => ({
    [`${name}_en`]: text?.en ?? '',
    [`${name}_ar`]: text?.ar ?? '',
  });
  const social = Object.fromEntries(
    ['instagram', 'x', 'linkedin', 'facebook', 'tiktok', 'snapchat', 'youtube'].map((network) => [
      `social_${network}`,
      brand.contact.social[network as 'x'] ?? '',
    ]),
  );
  return phpSerialize({
    template: 'dealstate-theme',
    mods: {
      dealstate_design: designId,
      dealstate_language: site.languages.default,
      dealstate_languages: site.languages.enabled.length > 1 ? 'both' : 'main',
      dealstate_digits: site.languages.digits,
      dealstate_brand: {
        ...both('name', brand.name),
        ...both('tagline', brand.tagline),
        logo: 0,
        logo_dark: 0,
        favicon: 0,
        fal: brand.licenses.fal ?? '',
        cr: brand.licenses.cr ?? '',
        phone: brand.contact.phone,
        whatsapp: brand.contact.whatsapp ?? '',
        email: brand.contact.email,
        ...both('address', brand.contact.address),
        ...both('hours', brand.contact.hours),
        map_url: brand.contact.mapUrl ?? '',
        ...social,
        profile_photo: 0,
        ...both('profile_title', brand.profile?.title),
        ...both('profile_bio', brand.profile?.bio),
        ...both('seo_title', seo.title),
        ...both('seo_description', seo.description),
        og_image: 0,
        ...Object.fromEntries(
          Object.entries(brand.colors).map(([key, value]) => [`color__${designId}__${key}`, value]),
        ),
      },
    },
    options: [],
  });
}
