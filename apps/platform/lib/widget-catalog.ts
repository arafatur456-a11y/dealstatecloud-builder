/**
 * The builder's widget library in the words customers use. A widget is either a small element that goes into a
 * column (heading, text, photo …) or a whole section; for sections, the design's own version comes first.
 */
import type { LocalizedText, PageKey, SectionDef, SectionInstance, TemplateManifest } from '@dsb/schema';
import { addableSections } from './builder-model';

export type WidgetGroup = 'basic' | 'property' | 'layout';
export type ColumnWidget = 'heading' | 'text' | 'image' | 'button' | 'spacer' | 'divider' | 'icon_box';

export const COLUMNS = 'dsb-columns';

export interface Widget {
  id: string;
  group: WidgetGroup;
  label: LocalizedText;
  /** Name of a drawing in components/builder/icons.tsx. */
  icon: string;
  /** Other words people search for. */
  words?: string;
  /** Goes into a column. */
  element?: ColumnWidget;
  /** Section types that serve, best first. */
  types?: string[];
  /** Starting data on top of the section's own (e.g. the number of columns). */
  data?: Record<string, unknown>;
}

const t = (en: string, ar: string): LocalizedText => ({ en, ar });

export const WIDGETS: Widget[] = [
  { id: 'heading', group: 'basic', label: t('Heading', 'عنوان'), icon: 'heading', element: 'heading', words: 'title' },
  { id: 'text', group: 'basic', label: t('Text', 'نص'), icon: 'text', element: 'text', words: 'editor paragraph فقرة' },
  { id: 'image', group: 'basic', label: t('Photo', 'صورة'), icon: 'image', element: 'image', words: 'image picture' },
  { id: 'button', group: 'basic', label: t('Button', 'زر'), icon: 'button', element: 'button', words: 'link رابط' },
  {
    id: 'spacer',
    group: 'basic',
    label: t('Empty space', 'مساحة فارغة'),
    icon: 'spacer',
    element: 'spacer',
    words: 'spacer gap',
  },
  { id: 'divider', group: 'basic', label: t('Line', 'خط فاصل'), icon: 'divider', element: 'divider', words: 'divider' },
  { id: 'icon-box', group: 'basic', label: t('Icon box', 'مربع أيقونة'), icon: 'iconBox', element: 'icon_box' },

  {
    id: 'search',
    group: 'property',
    label: t('Property search', 'بحث العقارات'),
    icon: 'search',
    types: ['property-search'],
    words: 'bar filter',
  },
  {
    id: 'listings',
    group: 'property',
    label: t('Property list', 'قائمة العقارات'),
    icon: 'grid',
    types: ['listings-grid'],
    words: 'featured listings grid homes',
  },
  {
    id: 'listings-row',
    group: 'property',
    label: t('Property slider', 'شريط العقارات'),
    icon: 'slider',
    types: ['listings-slider', 'dsb-listings-row'],
    words: 'featured listings carousel homes',
  },
  {
    id: 'property-hero',
    group: 'property',
    label: t('One property', 'عقار واحد'),
    icon: 'home',
    types: ['dsb-property-hero'],
    words: 'single property hero',
  },
  {
    id: 'lead-form',
    group: 'property',
    label: t('Contact form', 'نموذج تواصل'),
    icon: 'form',
    types: ['lead-form'],
    words: 'valuation lead form تقييم',
  },
  {
    id: 'agent',
    group: 'property',
    label: t('Agent card', 'بطاقة المستشار'),
    icon: 'person',
    types: ['dsb-agent-card'],
    words: 'profile',
  },
  {
    id: 'stats',
    group: 'property',
    label: t('Key numbers', 'أرقام مهمة'),
    icon: 'numbers',
    types: ['stats'],
    words: 'kpi counter statistics إحصاءات',
  },
  {
    id: 'areas',
    group: 'property',
    label: t('Neighbourhoods', 'الأحياء'),
    icon: 'masonry',
    types: ['dsb-tiles'],
    words: 'areas masonry neighborhood',
  },
  {
    id: 'mortgage',
    group: 'property',
    label: t('Mortgage calculator', 'حاسبة التمويل'),
    icon: 'calculator',
    types: ['mortgage'],
    words: 'finance loan',
  },
  {
    id: 'roi',
    group: 'property',
    label: t('Return calculator', 'حاسبة العائد'),
    icon: 'chart',
    types: ['dsb-roi'],
    words: 'roi investment yield استثمار',
  },

  {
    id: 'hero',
    group: 'layout',
    label: t('Hero banner', 'بانر رئيسي'),
    icon: 'hero',
    types: ['hero'],
    words: 'header top',
  },
  {
    id: 'columns-2',
    group: 'layout',
    label: t('Two columns', 'عمودان'),
    icon: 'columns2',
    types: [COLUMNS],
    data: { columns: 'c2' },
    words: 'split layout',
  },
  {
    id: 'columns-3',
    group: 'layout',
    label: t('Three columns', 'ثلاثة أعمدة'),
    icon: 'columns3',
    types: [COLUMNS],
    data: { columns: 'c3' },
    words: 'layout',
  },
  {
    id: 'split',
    group: 'layout',
    label: t('Photo and text', 'صورة ونص'),
    icon: 'split',
    types: ['about-split'],
    words: 'split content about',
  },
  {
    id: 'testimonials',
    group: 'layout',
    label: t('Testimonials', 'آراء العملاء'),
    icon: 'quote',
    types: ['testimonials'],
    words: 'reviews clients',
  },
  {
    id: 'partners',
    group: 'layout',
    label: t('Partner logos', 'شعارات الشركاء'),
    icon: 'image',
    types: ['partners'],
    words: 'partners logos clients',
  },
  {
    id: 'services',
    group: 'layout',
    label: t('Services', 'الخدمات'),
    icon: 'services',
    types: ['dsb-features'],
    words: 'features grid icons',
  },
  {
    id: 'prices',
    group: 'layout',
    label: t('Services and prices', 'الخدمات والأسعار'),
    icon: 'price',
    types: ['dsb-prices'],
    words: 'pricing packages plans',
  },
  {
    id: 'blog',
    group: 'layout',
    label: t('Latest articles', 'أحدث المقالات'),
    icon: 'blog',
    types: ['dsb-posts'],
    words: 'blog news strip',
  },
  {
    id: 'faq',
    group: 'layout',
    label: t('Questions and answers', 'أسئلة وأجوبة'),
    icon: 'question',
    types: ['faq'],
    words: 'faq',
  },
  {
    id: 'cta',
    group: 'layout',
    label: t('Call to action', 'دعوة للتواصل'),
    icon: 'megaphone',
    types: ['cta-banner'],
    words: 'banner',
  },
  { id: 'footer', group: 'layout', label: t('Footer columns', 'أعمدة التذييل'), icon: 'footer', types: ['dsb-footer'] },
];

const GROUPS: { id: WidgetGroup; label: LocalizedText }[] = [
  { id: 'basic', label: t('Basic', 'أساسي') },
  { id: 'property', label: t('Real estate', 'عقارات') },
  { id: 'layout', label: t('Sections', 'أقسام') },
];

const plain = (text: string) => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');

export function matches(query: string, ...texts: (string | undefined)[]): boolean {
  const all = plain(texts.filter(Boolean).join(' '));
  return plain(query)
    .split(/\s+/)
    .every((word) => all.includes(word));
}

export function groupWidgets(lang: 'en' | 'ar', query = '') {
  return GROUPS.map((group) => ({
    id: group.id,
    label: group.label[lang],
    items: WIDGETS.filter((w) => w.group === group.id && matches(query, w.label.en, w.label.ar, w.words)),
  })).filter((group) => group.items.length);
}

/** The section a widget adds to this page of this design; elements come in a columns section. */
export function resolveWidget(
  widget: Widget,
  manifest: TemplateManifest,
  page: PageKey,
  current: readonly SectionInstance[],
): SectionDef | null {
  const addable = new Map(addableSections(manifest, page, current).map((def) => [def.type, def]));
  for (const type of widget.element ? [COLUMNS] : (widget.types ?? [])) {
    const def = addable.get(type);
    if (def) return def;
  }
  return null;
}
