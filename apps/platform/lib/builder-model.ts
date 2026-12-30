/**
 * Pure helpers of the visual builder, shared by the browser and the server: reading and writing values at a
 * path, starting values for fields and sections, section ids, and the site settings the builder edits.
 */
import type {
  FieldDef,
  LeafFieldDef,
  LocalizedText,
  PageKey,
  Problem,
  SectionDef,
  SectionInstance,
  SiteConfig,
  SiteContent,
  TemplateManifest,
} from '@dsb/schema';

export type Path = readonly (string | number)[];

export const pathKey = (path: Path) => path.join('.');

export function getAt(value: unknown, path: Path): unknown {
  let current = value;
  for (const key of path) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

/** Copy of `root` with `value` at `path`; parents are copied, everything else is shared. undefined removes the key. */
export function setAt<T>(root: T, path: Path, value: unknown): T {
  if (path.length === 0) return value as T;
  const [head, ...rest] = path;
  const source = (root ?? (typeof head === 'number' ? [] : {})) as Record<string | number, unknown> | unknown[];
  const child = setAt((source as Record<string | number, unknown>)[head!], rest, value);
  if (Array.isArray(source)) {
    const copy = [...source];
    if (child === undefined) copy.splice(head as number, 1);
    else copy[head as number] = child;
    return copy as T;
  }
  const copy = { ...source } as Record<string | number, unknown>;
  if (child === undefined) delete copy[head!];
  else copy[head!] = child;
  return copy as T;
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  if (from < 0 || from >= copy.length || to < 0 || to >= copy.length || from === to) return copy;
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item!);
  return copy;
}

const emptyText = (): LocalizedText => ({ en: '', ar: '' });

/** A value that passes draft validation for a field, used for new sections and list items. */
export function blankValue(field: FieldDef | LeafFieldDef, config: Pick<SiteConfig, 'forms'>): unknown {
  switch (field.kind) {
    case 'text':
    case 'richtext':
      return field.localized ? emptyText() : '';
    case 'images':
      return [];
    case 'link':
      return { label: field.localized ? emptyText() : '', href: '/' };
    case 'number':
      return field.min ?? 0;
    case 'select':
      return field.options[0]!.value;
    case 'toggle':
      return false;
    case 'color':
      return '#000000';
    case 'ref':
      return {};
    case 'form':
      return Object.keys(config.forms)[0] ?? 'contact';
    case 'list':
      return [];
    case 'image':
      return undefined;
  }
}

/** New list item: a copy of the last item (so required images are already set), else blank values. */
export function newListItem(
  field: Extract<FieldDef, { kind: 'list' }>,
  items: readonly Record<string, unknown>[],
  config: Pick<SiteConfig, 'forms'>,
): Record<string, unknown> {
  const last = items[items.length - 1];
  if (last) return structuredClone(last);
  const item: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(field.item)) {
    const value = blankValue(def, config);
    if (value !== undefined && (def.required || def.kind !== 'image')) item[key] = value;
  }
  return item;
}

export function newUid(type: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = type.replace(/[^a-z0-9-]/g, '').slice(0, 24) || 's';
  for (let n = 2; ; n++) {
    const uid = `${base}-${n}`;
    if (!used.has(uid)) return uid;
  }
}

/** A section as it is added from the builder: the design's defaults, with required fields filled. */
export function newSection(
  def: SectionDef,
  existing: readonly SectionInstance[],
  config: Pick<SiteConfig, 'forms'>,
  /** Sample content by section type (lib/section-starters.ts). */
  starters: Record<string, Record<string, unknown>> = {},
): SectionInstance {
  const data: Record<string, unknown> = structuredClone({ ...def.defaults, ...starters[def.type] });
  for (const [key, field] of Object.entries(def.fields)) {
    if (data[key] === undefined && field.required) {
      const value = blankValue(field, config);
      if (value !== undefined) data[key] = value;
    }
  }
  // A sample's form may be one this site does not have.
  for (const [key, field] of Object.entries(def.fields))
    if (field.kind === 'form' && data[key] !== undefined && !config.forms[String(data[key])])
      data[key] = blankValue(field, config);
  return {
    uid: newUid(
      def.type,
      existing.map((s) => s.uid),
    ),
    type: def.type,
    enabled: true,
    data,
  };
}

/** Sections that can still be added to a page (allowed there; non-repeatable ones only once). */
export function addableSections(manifest: TemplateManifest, page: PageKey, current: readonly SectionInstance[]) {
  const present = new Set(current.map((s) => s.type));
  return manifest.sections.filter((def) => def.pages.includes(page) && (def.repeatable || !present.has(def.type)));
}

/** Address of a page inside the site, e.g. "projects/" or "" for home. Detail pages show their first item. */
export function pagePath(
  page: PageKey,
  content: Pick<SiteContent, 'projects' | 'properties'> &
    Partial<Pick<SiteContent, 'agents' | 'countries' | 'destinations' | 'insights'>>,
): string | null {
  switch (page) {
    case 'home':
      return '';
    case 'projects':
      return 'projects/';
    case 'listings':
      return 'properties/';
    case 'project':
      return content.projects[0] ? `projects/${content.projects[0].slug}/` : null;
    case 'property':
      return content.properties[0] ? `properties/${content.properties[0].slug}/` : null;
    case 'agent':
      return content.agents?.[0] ? `agents/${content.agents[0].slug}/` : null;
    case 'country':
      return content.countries?.[0] ? `countries/${content.countries[0].slug}/` : null;
    case 'destination':
      return content.destinations?.[0] ? `destinations/${content.destinations[0].slug}/` : null;
    case 'insight':
      return content.insights?.[0] ? `insights/${content.insights[0].slug}/` : null;
    case 'upcoming':
      return 'upcoming-projects/';
    case 'knowledge':
      return 'knowledge-base/';
    default:
      return `${page}/`;
  }
}

/** Which page of the template an address inside the site belongs to. */
export function pageFromPath(path: string): PageKey {
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'projects') return parts[1] ? 'project' : 'projects';
  if (parts[0] === 'properties') return parts[1] ? 'property' : 'listings';
  if (parts[0] === 'agents' && parts[1]) return 'agent';
  if (parts[0] === 'countries' && parts[1]) return 'country';
  if (parts[0] === 'destinations' && parts[1]) return 'destination';
  if (parts[0] === 'insights' && parts[1]) return 'insight';
  if (parts[0] === 'upcoming-projects') return 'upcoming';
  if (parts[0] === 'knowledge-base') return 'knowledge';
  const standalone: readonly string[] = [
    'about',
    'contact',
    'sell',
    'neighbourhoods',
    'agents',
    'journal',
    'off-market',
    'services',
    'countries',
    'reviews',
    'account',
    'corporate',
    'careers',
    'media',
    'enquire',
  ];
  if (parts[0] && standalone.includes(parts[0])) return parts[0] as PageKey;
  return 'home';
}

export function problemsAt(problems: readonly Problem[], path: Path): Problem[] {
  const key = pathKey(path);
  return problems.filter((p) => p.path === key || p.path.startsWith(`${key}.`));
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Site settings: the parts of the config outside the pages, described as fields so the same editors serve.  */

const t = (en: string, ar: string): LocalizedText => ({ en, ar });
const base = { help: undefined, required: false };

export const textDef = (
  label: LocalizedText,
  opts: { localized?: boolean; max?: number; multiline?: boolean; required?: boolean; help?: LocalizedText } = {},
): Extract<FieldDef, { kind: 'text' }> => ({
  ...base,
  kind: 'text',
  label,
  localized: opts.localized ?? true,
  max: opts.max ?? 200,
  multiline: opts.multiline ?? false,
  required: opts.required ?? false,
  help: opts.help,
});
const imageDef = (label: LocalizedText, required = false): FieldDef => ({ ...base, kind: 'image', label, required });
const colorDef = (label: LocalizedText): FieldDef => ({ ...base, kind: 'color', label });
const selectDef = (label: LocalizedText, options: { value: string; label: LocalizedText }[]): FieldDef => ({
  ...base,
  kind: 'select',
  label,
  options,
  required: true,
});

export interface SiteField {
  path: Path;
  def: FieldDef;
  /** Removed from the config when emptied (optional settings). */
  optional?: boolean;
  /** Colour overrides: empty means the design's own colour. */
  tokenDefault?: string;
}

export interface SiteFieldGroup {
  id: string;
  label: LocalizedText;
  fields: SiteField[];
}

const SOCIAL: [string, string][] = [
  ['instagram', 'Instagram'],
  ['x', 'X'],
  ['linkedin', 'LinkedIn'],
  ['facebook', 'Facebook'],
  ['tiktok', 'TikTok'],
  ['snapchat', 'Snapchat'],
  ['youtube', 'YouTube'],
];

export function siteFieldGroups(manifest: TemplateManifest): SiteFieldGroup[] {
  const colors = manifest.tokens.colors as Record<string, string>;
  const colorLabels: Record<string, LocalizedText> = {
    primary: t('Main colour', 'اللون الرئيسي'),
    accent: t('Accent colour', 'لون التمييز'),
    surface: t('Background', 'الخلفية'),
    text: t('Text', 'النص'),
  };
  return [
    {
      id: 'brand',
      label: t('Brand', 'الهوية'),
      fields: [
        { path: ['brand', 'name'], def: textDef(t('Name', 'الاسم'), { max: 80, required: true }) },
        { path: ['brand', 'tagline'], def: textDef(t('Tagline', 'العبارة التعريفية'), { max: 160 }), optional: true },
        {
          path: ['brand', 'logo', 'light'],
          def: imageDef(t('Logo (on dark backgrounds)', 'الشعار (على الخلفيات الداكنة)'), true),
        },
        {
          path: ['brand', 'logo', 'dark'],
          def: imageDef(t('Logo (on light backgrounds)', 'الشعار (على الخلفيات الفاتحة)')),
          optional: true,
        },
        { path: ['brand', 'favicon'], def: imageDef(t('Browser icon', 'أيقونة المتصفح')), optional: true },
      ],
    },
    {
      id: 'colors',
      label: t('Colours', 'الألوان'),
      fields: Object.keys(colorLabels)
        .filter((key) => colors[key])
        .map((key) => ({
          path: ['brand', 'colors', key],
          def: colorDef(colorLabels[key]!),
          optional: true,
          tokenDefault: colors[key],
        })),
    },
    {
      id: 'contact',
      label: t('Contact', 'التواصل'),
      fields: [
        {
          path: ['brand', 'contact', 'phone'],
          def: textDef(t('Phone', 'الهاتف'), {
            localized: false,
            max: 20,
            required: true,
            help: t('International format, e.g. +966500000000', 'بالصيغة الدولية، مثل ‎+966500000000'),
          }),
        },
        {
          path: ['brand', 'contact', 'whatsapp'],
          def: textDef(t('WhatsApp', 'واتساب'), { localized: false, max: 20 }),
          optional: true,
        },
        {
          path: ['brand', 'contact', 'email'],
          def: textDef(t('Email', 'البريد الإلكتروني'), { localized: false, max: 254, required: true }),
        },
        { path: ['brand', 'contact', 'address'], def: textDef(t('Address', 'العنوان'), { max: 200 }), optional: true },
        {
          path: ['brand', 'contact', 'hours'],
          def: textDef(t('Opening hours', 'ساعات العمل'), { max: 120 }),
          optional: true,
        },
        {
          path: ['brand', 'contact', 'mapUrl'],
          def: textDef(t('Map link (https://)', 'رابط الخريطة (https://)'), { localized: false, max: 500 }),
          optional: true,
        },
        ...SOCIAL.map(([key, name]) => ({
          path: ['brand', 'contact', 'social', key],
          def: textDef(t(`${name} link`, `رابط ${name}`), { localized: false, max: 500 }),
          optional: true,
        })),
      ],
    },
    {
      id: 'seo',
      label: t('Search engines', 'محركات البحث'),
      fields: [
        {
          path: ['seo', 'title'],
          def: textDef(t('Home page title', 'عنوان الصفحة الرئيسية'), { max: 70, required: true }),
        },
        {
          path: ['seo', 'description'],
          def: textDef(t('Description', 'الوصف'), { max: 170, multiline: true, required: true }),
        },
        { path: ['seo', 'ogImage'], def: imageDef(t('Sharing image', 'صورة المشاركة')), optional: true },
      ],
    },
    {
      id: 'languages',
      label: t('Languages', 'اللغات'),
      fields: [
        {
          path: ['site', 'languages', 'default'],
          def: selectDef(t('Default language', 'اللغة الافتراضية'), [
            { value: 'ar', label: t('Arabic', 'العربية') },
            { value: 'en', label: t('English', 'الإنجليزية') },
          ]),
        },
        {
          path: ['site', 'languages', 'digits'],
          def: selectDef(t('Digits on Arabic pages', 'الأرقام في الصفحات العربية'), [
            { value: 'latn', label: t('123', '123') },
            { value: 'arab', label: t('١٢٣', '١٢٣') },
          ]),
        },
      ],
    },
  ];
}

/** Value to store for a site setting: optional settings that were emptied are removed. */
export function siteFieldValue(field: SiteField, value: unknown): unknown {
  if (!field.optional) return value;
  if (value === '' || value === undefined || value === null) return undefined;
  if (typeof value === 'object' && 'en' in (value as object) && 'ar' in (value as object)) {
    const text = value as LocalizedText;
    if (!text.en.trim() && !text.ar.trim()) return undefined;
  }
  return value;
}

/** Every string in a config or content that names a media file. */
export function mediaRefs(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    if (value.startsWith('media/')) out.add(value);
  } else if (Array.isArray(value)) value.forEach((v) => mediaRefs(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => mediaRefs(v, out));
  return out;
}

/**
 * The parts of the config the builder may not change: the site's identity, its domain (set when publishing)
 * and the ERP status. Taken from the stored config on every save.
 */
export function keepLockedParts(next: SiteConfig, stored: SiteConfig): SiteConfig {
  return {
    ...next,
    site: {
      ...next.site,
      id: stored.site.id,
      category: stored.site.category,
      template: stored.site.template,
      domain: stored.site.domain,
      languages: { ...next.site.languages, enabled: stored.site.languages.enabled },
    },
    erp: stored.erp,
  };
}
