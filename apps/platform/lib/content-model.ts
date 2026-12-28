/**
 * The projects, listings and agents manager's model, used in the browser and in tests: new items, field descriptions
 * (so the builder's editors serve here too), units in bulk, payment plan totals and masterplan polygons.
 */
import {
  PROPERTY_TYPES,
  type Agent,
  type Country,
  type Destination,
  type Insight,
  type FieldDef,
  type LocalizedText,
  type PageKey,
  type Project,
  type Property,
  type SiteContent,
} from '@dsb/schema';
import { textDef } from './builder-model';

const t = (en: string, ar: string): LocalizedText => ({ en, ar });
const empty = (): LocalizedText => ({ en: '', ar: '' });
const base = { help: undefined, required: false };

export type Unit = Project['units'][number];
export type UnitType = Project['unitTypes'][number];
export type PaymentPlan = Project['paymentPlans'][number];
export type Brochure = Project['brochures'][number];
export type Zone = NonNullable<Project['masterplan']>['zones'][number];

/* ---------- names and new items ---------- */

/** "Noor Heights" → "noor-heights"; Arabic-only names give "" (the customer types the slug). */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

/** A slug not used yet: base, base-2, base-3, … */
export function uniqueSlug(wanted: string, taken: readonly string[]): string {
  const root = slugify(wanted) || 'item';
  if (!taken.includes(root)) return root;
  for (let n = 2; ; n++) {
    const candidate = `${root.slice(0, 76)}-${n}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

/** A new project: what the schema needs, with the cover left to choose (a problem shown on save). */
export function blankProject(content: SiteContent, cover = ''): Project {
  return {
    slug: uniqueSlug(
      'new-project',
      content.projects.map((p) => p.slug),
    ),
    name: t('New project', 'مشروع جديد'),
    summary: empty(),
    description: empty(),
    status: 'off-plan',
    city: content.projects[0]?.city ?? t('Riyadh', 'الرياض'),
    district: empty(),
    cover,
    gallery: [],
    unitTypes: [],
    units: [],
    paymentPlans: [],
    progress: [],
    brochures: [],
    amenities: [],
  };
}

export type NewProperty = Omit<Property, 'property_id'>;

export function blankProperty(content: SiteContent): NewProperty {
  return {
    slug: uniqueSlug(
      'new-listing',
      content.properties.map((p) => p.slug),
    ),
    title: t('New listing', 'عقار جديد'),
    description: empty(),
    purpose: 'sale',
    price_sar: 0,
    rent_period: null,
    type: 'apartment',
    status: 'available',
    city: content.properties[0]?.city ?? content.projects[0]?.city ?? t('Riyadh', 'الرياض'),
    district: empty(),
    bedrooms: 0,
    bathrooms: 0,
    area_sqm: 0,
    features: [],
    gallery: [],
    floorplans: [],
    featured: false,
  };
}

/** A new agent: name, role and bio to write, the portrait to choose (a problem shown on save). */
export function blankAgent(content: SiteContent, photo = ''): Agent {
  return {
    slug: uniqueSlug(
      'new-agent',
      content.agents.map((a) => a.slug),
    ),
    name: t('New agent', 'مستشار جديد'),
    role: t('Property adviser', 'مستشار عقاري'),
    bio: empty(),
    photo,
    areas: [],
  };
}

/** A new country: a name, summary and picture to set, and the map pin (Riyadh until moved). */
export function blankCountry(content: SiteContent, image = ''): Country {
  return {
    slug: uniqueSlug(
      'new-country',
      content.countries.map((c) => c.slug),
    ),
    name: t('New country', 'دولة جديدة'),
    summary: empty(),
    image,
    cities: [],
    geo: { lat: 24.71, lng: 46.68 },
  };
}

/** A new destination (holiday homes): a name, category, summary and picture to set, and the map pin. */
export function blankDestination(content: SiteContent, image = ''): Destination {
  return {
    slug: uniqueSlug(
      'new-destination',
      content.destinations.map((d) => d.slug),
    ),
    name: t('New destination', 'وجهة جديدة'),
    category: t('Beach & lake', 'شاطئ وبحيرة'),
    summary: empty(),
    image,
    gallery: [],
    cities: [],
    geo: { lat: 24.71, lng: 46.68 },
  };
}

/** A new insight (article), dated today. */
export function blankInsight(content: SiteContent, image = '', today = new Date().toISOString().slice(0, 10)): Insight {
  return {
    slug: uniqueSlug(
      'new-insight',
      content.insights.map((i) => i.slug),
    ),
    title: t('New article', 'مقال جديد'),
    category: t('News', 'أخبار'),
    date: today,
    excerpt: empty(),
    body: empty(),
    image,
  };
}

/** Removes an optional key when its value is emptied (undefined), else sets it. */
export function withValue<T extends object>(item: T, key: string, value: unknown): T {
  const next = { ...item } as Record<string, unknown>;
  if (value === undefined || value === '') delete next[key];
  else next[key] = value;
  return next as T;
}

/* ---------- units ---------- */

export interface BulkUnits {
  prefix: string;
  from: number;
  count: number;
  digits: number;
  type: string;
  floor?: number;
  area_sqm: number;
  price_sar: number;
}

/** New units A-01, A-02, …; ids already in the project are skipped, not overwritten. */
export function bulkUnits(existing: readonly Unit[], spec: BulkUnits): Unit[] {
  const taken = new Set(existing.map((u) => u.id));
  const out: Unit[] = [];
  const count = Math.max(0, Math.min(spec.count, 2000 - existing.length));
  for (let n = spec.from; out.length < count && n < spec.from + count * 2 + 1000; n++) {
    const id = `${spec.prefix}${String(n).padStart(spec.digits, '0')}`.slice(0, 24);
    if (taken.has(id)) continue;
    taken.add(id);
    out.push({
      id,
      type: spec.type,
      ...(spec.floor === undefined ? {} : { floor: spec.floor }),
      area_sqm: spec.area_sqm,
      price_sar: spec.price_sar,
      status: 'available',
    });
  }
  return out;
}

/** Units removed from a project take their masterplan zones with them (a zone must point to a unit). */
export function withoutUnits(project: Project, ids: ReadonlySet<string>): Project {
  return {
    ...project,
    units: project.units.filter((u) => !ids.has(u.id)),
    ...(project.masterplan
      ? { masterplan: { ...project.masterplan, zones: project.masterplan.zones.filter((z) => !ids.has(z.unit)) } }
      : {}),
  };
}

/** A unit renamed: its zones follow it. */
export function renameUnit(project: Project, index: number, id: string): Project {
  const old = project.units[index]!.id;
  return {
    ...project,
    units: project.units.map((u, i) => (i === index ? { ...u, id } : u)),
    ...(project.masterplan
      ? {
          masterplan: {
            ...project.masterplan,
            zones: project.masterplan.zones.map((z) => (z.unit === old ? { ...z, unit: id } : z)),
          },
        }
      : {}),
  };
}

export interface UnitFilter {
  status?: string;
  type?: string;
  text?: string;
}

/** Indexes of the units that pass the filter, in order. */
export function filterUnits(units: readonly Unit[], filter: UnitFilter): number[] {
  const text = filter.text?.trim().toLowerCase() ?? '';
  const out: number[] = [];
  units.forEach((u, i) => {
    if (filter.status && u.status !== filter.status) return;
    if (filter.type && u.type !== filter.type) return;
    if (text && !u.id.toLowerCase().includes(text)) return;
    out.push(i);
  });
  return out;
}

export function unitCounts(units: readonly Unit[]): Record<'available' | 'reserved' | 'sold', number> {
  const counts = { available: 0, reserved: 0, sold: 0 };
  for (const u of units) counts[u.status] += 1;
  return counts;
}

/* ---------- payment plans, progress ---------- */

/** Sum of a plan's milestones, to two decimals (the schema wants exactly 100). */
export const planTotal = (plan: PaymentPlan) =>
  Math.round(plan.milestones.reduce((sum, m) => sum + (Number.isFinite(m.percent) ? m.percent : 0), 0) * 100) / 100;

export const blankPlan = (): PaymentPlan => ({
  name: t('New plan', 'خطة جديدة'),
  milestones: [
    { label: t('On booking', 'عند الحجز'), percent: 10 },
    { label: t('During construction', 'أثناء البناء'), percent: 50 },
    { label: t('On handover', 'عند التسليم'), percent: 40 },
  ],
});

/** This month as "2026-12", for new progress updates. */
export const thisMonth = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

/* ---------- masterplan ---------- */

export type Point = [number, number];

const round = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;

/** "x1,y1 x2,y2 …" in percent of the image, one decimal. */
export const polygonText = (points: readonly Point[]) => points.map(([x, y]) => `${round(x)},${round(y)}`).join(' ');

export function parsePolygon(text: string): Point[] {
  return text
    .trim()
    .split(/\s+/)
    .map((pair) => pair.split(',').map(Number) as Point)
    .filter((p) => p.length === 2 && p.every(Number.isFinite));
}

/** A rectangle around a click, for placing a zone with one click. */
export const boxAround = ([x, y]: Point, size = 6): Point[] => [
  [x - size / 2, y - size / 2],
  [x + size / 2, y - size / 2],
  [x + size / 2, y + size / 2],
  [x - size / 2, y + size / 2],
];

/* ---------- where an item shows on the site ---------- */

/** The preview address of a project, listing or agent (en/… or ar/…), or the page that lists it. */
export function itemPagePath(
  pages: readonly PageKey[],
  item:
    | { kind: 'project'; slug: string }
    | { kind: 'property'; slug: string; project?: string }
    | { kind: 'agent'; slug: string }
    | { kind: 'country'; slug: string }
    | { kind: 'destination'; slug: string }
    | { kind: 'insight'; slug: string },
): string {
  if (item.kind === 'destination') return pages.includes('destination') ? `destinations/${item.slug}/` : '';
  if (item.kind === 'insight')
    return pages.includes('insight') ? `insights/${item.slug}/` : pages.includes('media') ? 'media/' : '';
  if (item.kind === 'country')
    return pages.includes('country') ? `countries/${item.slug}/` : pages.includes('countries') ? 'countries/' : '';
  if (item.kind === 'project') return pages.includes('project') ? `projects/${item.slug}/` : '';
  if (item.kind === 'agent')
    return pages.includes('agent') ? `agents/${item.slug}/` : pages.includes('agents') ? 'agents/' : '';
  if (pages.includes('property')) return `properties/${item.slug}/`;
  if (item.project && pages.includes('project')) return `projects/${item.project}/`;
  if (pages.includes('listings')) return 'properties/';
  return '';
}

/* ---------- field descriptions ---------- */

const numberDef = (
  label: LocalizedText,
  opts: { min?: number; max?: number; step?: number; unit?: LocalizedText } = {},
) => ({ ...base, kind: 'number', label, ...opts }) as Extract<FieldDef, { kind: 'number' }>;
const selectDef = (label: LocalizedText, options: { value: string; label: LocalizedText }[]) =>
  ({ ...base, kind: 'select', label, options, required: true }) as Extract<FieldDef, { kind: 'select' }>;
const imageDef = (label: LocalizedText, required = false) =>
  ({ ...base, kind: 'image', label, required }) as Extract<FieldDef, { kind: 'image' }>;
const imagesDef = (label: LocalizedText, max: number) =>
  ({ ...base, kind: 'images', label, min: 0, max }) as Extract<FieldDef, { kind: 'images' }>;
const toggleDef = (label: LocalizedText, help?: LocalizedText) =>
  ({ ...base, kind: 'toggle', label, help }) as Extract<FieldDef, { kind: 'toggle' }>;
const richDef = (label: LocalizedText, max: number) =>
  ({ ...base, kind: 'richtext', label, localized: true, max }) as unknown as FieldDef;

const SAR = t('SAR', 'ريال');
const SQM = t('m²', 'م²');

export const PROJECT_STATUS = [
  { value: 'off-plan', label: t('Off-plan', 'على الخارطة') },
  { value: 'launching', label: t('Now launching', 'إطلاق جديد') },
  { value: 'under-construction', label: t('Under construction', 'قيد الإنشاء') },
  { value: 'delivered', label: t('Delivered', 'تم التسليم') },
];

export const UNIT_STATUS = [
  { value: 'available', label: t('Available', 'متاح') },
  { value: 'reserved', label: t('Reserved', 'محجوز') },
  { value: 'sold', label: t('Sold', 'مباع') },
];

const TYPE_LABELS: Record<(typeof PROPERTY_TYPES)[number], LocalizedText> = {
  apartment: t('Apartment', 'شقة'),
  villa: t('Villa', 'فيلا'),
  townhouse: t('Townhouse', 'تاون هاوس'),
  duplex: t('Duplex', 'دوبلكس'),
  penthouse: t('Penthouse', 'بنتهاوس'),
  floor: t('Floor', 'دور'),
  land: t('Land', 'أرض'),
  building: t('Building', 'عمارة'),
  office: t('Office', 'مكتب'),
  shop: t('Shop', 'محل'),
  warehouse: t('Warehouse', 'مستودع'),
  chalet: t('Chalet', 'شاليه'),
  farm: t('Farm', 'مزرعة'),
} as Record<(typeof PROPERTY_TYPES)[number], LocalizedText>;

export const propertyTypeLabel = (type: string): LocalizedText =>
  (TYPE_LABELS as Record<string, LocalizedText>)[type] ?? t(type, type);

export interface ItemField {
  key: string;
  def: FieldDef;
  /** Emptied: the key is removed (optional fields). */
  optional?: boolean;
}

export const projectOverviewFields: ItemField[] = [
  { key: 'name', def: textDef(t('Project name', 'اسم المشروع'), { max: 100, required: true }) },
  {
    key: 'summary',
    def: textDef(t('Short summary', 'نبذة قصيرة'), {
      max: 300,
      multiline: true,
      help: t('Shown on project cards.', 'تظهر على بطاقات المشاريع.'),
    }),
  },
  { key: 'description', def: richDef(t('Description', 'الوصف'), 5000) },
  { key: 'status', def: selectDef(t('Stage', 'المرحلة'), PROJECT_STATUS) },
  { key: 'city', def: textDef(t('City', 'المدينة'), { max: 80, required: true }) },
  { key: 'district', def: textDef(t('District', 'الحي'), { max: 80 }) },
  {
    key: 'starting_price_sar',
    def: numberDef(t('Starting price', 'السعر يبدأ من'), { min: 0, step: 1000, unit: SAR }),
    optional: true,
  },
  { key: 'cover', def: imageDef(t('Cover image', 'صورة الغلاف'), true) },
  { key: 'gallery', def: imagesDef(t('Gallery', 'معرض الصور'), 60) },
];

export const unitTypeListDef = {
  ...base,
  kind: 'list',
  label: t('Unit types', 'أنواع الوحدات'),
  itemLabel: t('Unit type', 'نوع الوحدة'),
  min: 0,
  max: 30,
  item: {
    id: textDef(t('Code (used by units)', 'الرمز (تستخدمه الوحدات)'), { localized: false, max: 80, required: true }),
    label: textDef(t('Name', 'الاسم'), { max: 60, required: true }),
    bedrooms: numberDef(t('Bedrooms', 'غرف النوم'), { min: 0, max: 99, step: 1 }),
    floorplan: imageDef(t('Floor plan', 'المخطط')),
  },
} as unknown as Extract<FieldDef, { kind: 'list' }>;

export const progressListDef = {
  ...base,
  kind: 'list',
  label: t('Construction updates', 'تحديثات الإنشاء'),
  itemLabel: t('Update', 'تحديث'),
  min: 0,
  max: 60,
  item: {
    date: textDef(t('Month (2026-12) or quarter (2026-Q4)', 'الشهر (2026-12) أو الربع (2026-Q4)'), {
      localized: false,
      max: 7,
      required: true,
    }),
    percent: numberDef(t('Complete', 'نسبة الإنجاز'), { min: 0, max: 100, step: 1, unit: t('%', '٪') }),
    caption: textDef(t('Caption', 'الوصف'), { max: 200 }),
    media: imagesDef(t('Photos', 'الصور'), 20),
  },
} as unknown as Extract<FieldDef, { kind: 'list' }>;

const plainText = (label: LocalizedText, max: number, help?: LocalizedText) =>
  textDef(label, { localized: false, max, ...(help ? { help } : {}) });

export const agentAreaListDef = {
  ...base,
  kind: 'list',
  label: t('Neighbourhood focus', 'الأحياء التي يغطيها'),
  itemLabel: t('Neighbourhood', 'حي'),
  min: 0,
  max: 12,
  item: {
    name: textDef(t('District', 'الحي'), {
      max: 80,
      required: true,
      help: t(
        'As the listings name it: the card counts and links to the homes there.',
        'كما تسميه العقارات: تعدّ البطاقة المنازل هناك وترتبط بها.',
      ),
    }),
    city: textDef(t('City', 'المدينة'), { max: 80 }),
    image: imageDef(t('Photo', 'الصورة')),
  },
} as unknown as Extract<FieldDef, { kind: 'list' }>;

/** An agent's profile page (/agents/<slug>/): their listings are those that name them. */
export const agentFields: ItemField[] = [
  { key: 'name', def: textDef(t('Name', 'الاسم'), { max: 80, required: true }) },
  {
    key: 'slug',
    def: textDef(t('Address on the site', 'العنوان في الموقع'), {
      localized: false,
      max: 80,
      required: true,
      help: t(
        'Their page is /agents/<address>/. Lowercase English letters, digits and dashes.',
        'صفحته ‎/agents/<العنوان>/‎. حروف إنجليزية صغيرة وأرقام وشرطات.',
      ),
    }),
  },
  { key: 'role', def: textDef(t('Role', 'المسمى'), { max: 80, required: true }) },
  {
    key: 'region',
    def: textDef(t('Licensed region or city', 'المنطقة أو المدينة المرخصة'), { max: 80 }),
    optional: true,
  },
  { key: 'photo', def: imageDef(t('Portrait', 'الصورة الشخصية'), true) },
  { key: 'bio', def: richDef(t('Biography', 'نبذة'), 3000) },
  { key: 'languages', def: textDef(t('Languages', 'اللغات'), { max: 120 }), optional: true },
  {
    key: 'fal',
    def: plainText(t('FAL licence (REGA)', 'رخصة فال (الهيئة العامة للعقار)'), 10, t('10 digits.', '10 أرقام.')),
    optional: true,
  },
  {
    key: 'phone',
    def: plainText(t('Phone', 'الجوال'), 16, t('International form: +9665…', 'بالصيغة الدولية: ‎+9665…')),
    optional: true,
  },
  { key: 'whatsapp', def: plainText(t('WhatsApp', 'واتساب'), 16), optional: true },
  { key: 'email', def: plainText(t('Email', 'البريد الإلكتروني'), 200), optional: true },
  {
    key: 'years',
    def: numberDef(t('Years in the market', 'سنوات في السوق'), { min: 0, max: 80, step: 1 }),
    optional: true,
  },
  {
    key: 'closed_sar',
    def: numberDef(t('Closed volume', 'قيمة الصفقات المنجزة'), { min: 0, step: 100000, unit: SAR }),
    optional: true,
  },
  {
    key: 'response_minutes',
    def: numberDef(t('Usual reply time', 'زمن الرد المعتاد'), {
      min: 1,
      max: 10080,
      step: 5,
      unit: t('min', 'دقيقة'),
    }),
    optional: true,
  },
  { key: 'areas', def: agentAreaListDef },
];

export const countryCityListDef = {
  ...base,
  kind: 'list',
  label: t('Cities covered', 'المدن'),
  itemLabel: t('City', 'مدينة'),
  min: 0,
  max: 20,
  item: {
    name: textDef(t('City', 'المدينة'), {
      max: 80,
      required: true,
      help: t(
        'As listings and projects name it: the page shows the ones in this city.',
        'كما تسميها العقارات والمشاريع: تعرض الصفحة ما يقع فيها.',
      ),
    }),
  },
} as unknown as Extract<FieldDef, { kind: 'list' }>;

/** A country's page (/countries/<slug>/): what is on sale in its cities, and its pin on the map. */
export const countryFields: ItemField[] = [
  { key: 'name', def: textDef(t('Name', 'الاسم'), { max: 80, required: true }) },
  {
    key: 'slug',
    def: textDef(t('Address on the site', 'العنوان في الموقع'), {
      localized: false,
      max: 80,
      required: true,
      help: t(
        'Its page is /countries/<address>/. Lowercase English letters, digits and dashes.',
        'صفحتها ‎/countries/<العنوان>/‎. حروف إنجليزية صغيرة وأرقام وشرطات.',
      ),
    }),
  },
  { key: 'tagline', def: textDef(t('Tagline', 'سطر تعريفي'), { max: 160 }), optional: true },
  { key: 'image', def: imageDef(t('Picture', 'الصورة'), true) },
  { key: 'summary', def: richDef(t('Summary', 'نبذة'), 3000) },
  { key: 'cities', def: countryCityListDef },
];

/** A destination's page (/destinations/<slug>/): what is built in its cities, its pictures and its map pin. */
export const destinationFields: ItemField[] = [
  { key: 'name', def: textDef(t('Name', 'الاسم'), { max: 80, required: true }) },
  {
    key: 'slug',
    def: textDef(t('Address on the site', 'العنوان في الموقع'), {
      localized: false,
      max: 80,
      required: true,
      help: t(
        'Its page is /destinations/<address>/. Lowercase English letters, digits and dashes.',
        'صفحتها ‎/destinations/<العنوان>/‎. حروف إنجليزية صغيرة وأرقام وشرطات.',
      ),
    }),
  },
  {
    key: 'category',
    def: textDef(t('Category', 'الفئة'), {
      max: 60,
      required: true,
      help: t(
        'Groups destinations, e.g. "Beach & lake" or "Mountain".',
        'تُجمع بها الوجهات، مثل «شاطئ وبحيرة» أو «جبال».',
      ),
    }),
  },
  { key: 'tagline', def: textDef(t('Tagline', 'سطر تعريفي'), { max: 160 }), optional: true },
  { key: 'image', def: imageDef(t('Picture', 'الصورة'), true) },
  { key: 'gallery', def: imagesDef(t('More pictures', 'صور إضافية'), 12) },
  { key: 'summary', def: richDef(t('Summary', 'نبذة'), 3000) },
  { key: 'cities', def: countryCityListDef },
];

/** An insight's page (/insights/<slug>/) and its card in lists (newest first). */
export const insightFields: ItemField[] = [
  { key: 'title', def: textDef(t('Title', 'العنوان'), { max: 160, required: true }) },
  {
    key: 'slug',
    def: textDef(t('Address on the site', 'العنوان في الموقع'), {
      localized: false,
      max: 80,
      required: true,
      help: t(
        'Its page is /insights/<address>/. Lowercase English letters, digits and dashes.',
        'صفحته ‎/insights/<العنوان>/‎. حروف إنجليزية صغيرة وأرقام وشرطات.',
      ),
    }),
  },
  { key: 'category', def: textDef(t('Category', 'الفئة'), { max: 60, required: true }) },
  {
    key: 'date',
    def: textDef(t('Date', 'التاريخ'), {
      localized: false,
      max: 10,
      required: true,
      help: t('As 2026-11-04. Lists show the newest first.', 'بصيغة 2026-11-04. تُعرض الأحدث أولاً.'),
    }),
  },
  { key: 'image', def: imageDef(t('Picture', 'الصورة'), true) },
  { key: 'excerpt', def: richDef(t('Excerpt', 'مقتطف'), 400) },
  { key: 'body', def: richDef(t('Article', 'المقال'), 20000) },
  { key: 'author', def: textDef(t('Author', 'الكاتب'), { max: 80 }), optional: true },
];

export const propertyFields = (projects: readonly Project[], agents: readonly Agent[] = []): ItemField[] => [
  { key: 'title', def: textDef(t('Title', 'العنوان'), { max: 150, required: true }) },
  {
    key: 'slug',
    def: textDef(t('Address on the site', 'العنوان في الموقع'), {
      localized: false,
      max: 80,
      required: true,
      help: t('Lowercase English letters, digits and dashes.', 'حروف إنجليزية صغيرة وأرقام وشرطات.'),
    }),
  },
  { key: 'description', def: richDef(t('Description', 'الوصف'), 5000) },
  {
    key: 'purpose',
    def: selectDef(t('Offer', 'العرض'), [
      { value: 'sale', label: t('For sale', 'للبيع') },
      { value: 'rent', label: t('For rent', 'للإيجار') },
    ]),
  },
  { key: 'price_sar', def: numberDef(t('Price', 'السعر'), { min: 0, step: 1000, unit: SAR }) },
  {
    key: 'type',
    def: selectDef(
      t('Type', 'النوع'),
      PROPERTY_TYPES.map((value) => ({ value, label: propertyTypeLabel(value) })),
    ),
  },
  {
    key: 'status',
    def: selectDef(t('Status', 'الحالة'), [...UNIT_STATUS, { value: 'rented', label: t('Rented', 'مؤجر') }]),
  },
  { key: 'city', def: textDef(t('City', 'المدينة'), { max: 80, required: true }) },
  { key: 'district', def: textDef(t('District', 'الحي'), { max: 80 }) },
  { key: 'area_sqm', def: numberDef(t('Built area', 'مسطح البناء'), { min: 0, step: 1, unit: SQM }) },
  {
    key: 'land_area_sqm',
    def: numberDef(t('Land area', 'مساحة الأرض'), { min: 0, step: 1, unit: SQM }),
    optional: true,
  },
  { key: 'bedrooms', def: numberDef(t('Bedrooms', 'غرف النوم'), { min: 0, max: 99, step: 1 }) },
  { key: 'bathrooms', def: numberDef(t('Bathrooms', 'دورات المياه'), { min: 0, max: 99, step: 1 }) },
  {
    key: 'master_bedrooms',
    def: numberDef(t('Master bedrooms', 'غرف النوم الرئيسية'), { min: 0, max: 99, step: 1 }),
    optional: true,
  },
  { key: 'rooms', def: numberDef(t('Other rooms', 'غرف أخرى'), { min: 0, max: 99, step: 1 }), optional: true },
  {
    key: 'garage',
    def: numberDef(t('Parking spaces', 'مواقف السيارات'), { min: 0, max: 99, step: 1 }),
    optional: true,
  },
  {
    key: 'driver_room',
    def: numberDef(t("Driver's rooms", 'غرف السائق'), { min: 0, max: 99, step: 1 }),
    optional: true,
  },
  { key: 'near_park', def: toggleDef(t('Near a park', 'قريب من حديقة')), optional: true },
  {
    key: 'featured',
    def: toggleDef(
      t('Featured', 'مميز'),
      t('Shown first where listings are sorted so.', 'يظهر أولاً عند الترتيب حسب المميز.'),
    ),
  },
  {
    key: 'project',
    def: selectDef(t('Part of project', 'ضمن مشروع'), [
      { value: '', label: t('None', 'لا يوجد') },
      ...projects.map((p) => ({ value: p.slug, label: p.name })),
    ]),
    optional: true,
  },
  ...(agents.length
    ? [
        {
          key: 'agent',
          def: selectDef(t('Agent', 'المستشار'), [
            { value: '', label: t('None', 'لا يوجد') },
            ...agents.map((a) => ({ value: a.slug, label: a.name })),
          ]),
          optional: true,
        },
      ]
    : []),
  { key: 'gallery', def: imagesDef(t('Photos', 'الصور'), 60) },
  { key: 'floorplans', def: imagesDef(t('Floor plans', 'المخططات'), 20) },
  {
    key: 'video',
    def: textDef(t('Video link (https://…)', 'رابط الفيديو (https://…)'), { localized: false, max: 500 }),
    optional: true,
  },
];
