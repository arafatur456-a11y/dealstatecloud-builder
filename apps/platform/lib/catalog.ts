/**
 * What DealState Cloud offers: products, the template gallery, plans and the header links. Every public page
 * (/, /products, /templates, /pricing) reads this file.
 *
 * Adding a product, a plan or a link is one entry below. Strings are English and Arabic side by side.
 * Templates themselves come from packages/templates/<id>/manifest.json; this file only orders them and adds
 * gallery tags (test/catalog.test.ts checks every design is listed exactly once).
 */

export interface Bilingual {
  en: string;
  ar: string;
}

/** Icons drawn by app/components/marketing/glyph.tsx. */
export type IconName = 'erp' | 'builder' | 'templates' | 'themes' | 'leads' | 'plus';

/* ------------------------------------------------------------------ Products */

export type ProductCategory = 'erp' | 'web';
export type ProductStatus = 'live' | 'soon';

/**
 * Where a product's main button leads. 'erp' is the ERP's own address (DSB_ERP_URL) when set, else sign-up;
 * 'start' is sign-up when signed out and the onboarding wizard when signed in.
 */
export type ProductAction = 'erp' | 'start' | `/${string}`;

export interface Product {
  slug: string;
  category: ProductCategory;
  status: ProductStatus;
  icon: IconName;
  name: Bilingual;
  /** One line under the name on cards. */
  tagline: Bilingual;
  /** A paragraph on the product's page. */
  description: Bilingual;
  features: Bilingual[];
  /** The card's link: the product's own page unless set (Templates has a page of its own). */
  href?: `/${string}`;
  action: { label: Bilingual; to: ProductAction };
}

export const products: Product[] = [
  {
    slug: 'erp',
    category: 'erp',
    status: 'live',
    icon: 'erp',
    name: { en: 'DealState ERP', ar: 'DealState ERP' },
    tagline: {
      en: 'Leads, unit inventory, sales pipeline and a client portal in one system.',
      ar: 'العملاء المحتملون، مخزون الوحدات، مسار المبيعات وبوابة العملاء في نظام واحد.',
    },
    description: {
      en: 'The system your sales team works in every day. Every website you publish on DealState Cloud connects to it on its own, so listings stay in step and every enquiry arrives as a lead with its source.',
      ar: 'النظام الذي يعمل عليه فريق المبيعات كل يوم. كل موقع تنشره على DealState Cloud يرتبط به تلقائياً، فتبقى الوحدات متطابقة ويصل كل استفسار كعميل محتمل مع مصدره.',
    },
    features: [
      {
        en: 'Lead management with the website, form and page each lead came from',
        ar: 'إدارة العملاء المحتملين مع الموقع والنموذج والصفحة التي جاء منها كل عميل',
      },
      { en: 'Unit inventory by project, floor and status', ar: 'مخزون الوحدات حسب المشروع والطابق والحالة' },
      { en: 'Sales pipeline from first call to signed deal', ar: 'مسار المبيعات من أول اتصال حتى توقيع الصفقة' },
      { en: 'Client portal for buyers and tenants', ar: 'بوابة عملاء للمشترين والمستأجرين' },
    ],
    action: { label: { en: 'Open the ERP', ar: 'افتح نظام ERP' }, to: 'erp' },
  },
  {
    slug: 'website-builder',
    category: 'web',
    status: 'live',
    icon: 'builder',
    name: { en: 'Website Builder', ar: 'منشئ المواقع' },
    tagline: {
      en: 'Launch and edit bilingual real estate sites, English and Arabic, with no code.',
      ar: 'أطلق مواقع عقارية بالعربية والإنجليزية وعدّلها دون أي برمجة.',
    },
    description: {
      en: 'Start from a design, add your brand, then edit every section side by side in English and Arabic while the preview updates. Publish to your hosting, Vercel or a ZIP: the site connects to your ERP by itself.',
      ar: 'ابدأ من تصميم وأضف هويتك، ثم عدّل كل قسم بالعربية والإنجليزية جنباً إلى جنب مع معاينة فورية. انشر على استضافتك أو Vercel أو كملف ZIP، ويرتبط الموقع بنظام ERP تلقائياً.',
    },
    features: [
      {
        en: 'Right-to-left Arabic and left-to-right English on every page',
        ar: 'العربية من اليمين لليسار والإنجليزية من اليسار لليمين في كل صفحة',
      },
      { en: 'Live preview while you edit', ar: 'معاينة فورية أثناء التعديل' },
      {
        en: 'Projects, units, masterplans and listings managed in one place',
        ar: 'المشاريع والوحدات والمخططات والعروض في مكان واحد',
      },
      {
        en: 'One-click publishing to FTP, SFTP, Vercel or a ZIP',
        ar: 'نشر بنقرة إلى FTP أو SFTP أو Vercel أو ملف ZIP',
      },
    ],
    action: { label: { en: 'Start building', ar: 'ابدأ الإنشاء' }, to: 'start' },
  },
  {
    slug: 'templates',
    category: 'web',
    status: 'live',
    icon: 'templates',
    name: { en: 'Website Templates', ar: 'قوالب المواقع' },
    tagline: {
      en: 'Ready designs for developers and brokers, each in English and Arabic.',
      ar: 'تصاميم جاهزة للمطورين والوسطاء، كل منها بالعربية والإنجليزية.',
    },
    description: {
      en: 'Every design is a complete site with sample projects and listings. Preview it, then open it in the builder.',
      ar: 'كل تصميم موقع كامل بمشاريع وعروض تجريبية. عاينه ثم افتحه في المنشئ.',
    },
    features: [
      { en: 'Designs for developers and for brokers and agents', ar: 'تصاميم للمطورين وأخرى للوسطاء والوكلاء' },
      { en: 'Live preview of every page in both languages', ar: 'معاينة حية لكل صفحة باللغتين' },
    ],
    href: '/templates',
    action: { label: { en: 'Browse templates', ar: 'تصفح القوالب' }, to: '/templates' },
  },
  {
    slug: 'themes',
    category: 'web',
    status: 'live',
    icon: 'themes',
    name: { en: 'Themes', ar: 'الثيمات' },
    tagline: {
      en: 'Design systems with their own colours and type, also as a WordPress theme.',
      ar: 'أنظمة تصميم بألوانها وخطوطها، ومتاحة أيضاً كثيم ووردبريس.',
    },
    description: {
      en: 'Each design comes with a theme pack: a colour palette and an English and an Arabic type pairing that you can change in the builder. The same designs ship as a WordPress theme with Elementor widgets, connected to the ERP through its WordPress plugin.',
      ar: 'يأتي كل تصميم مع حزمة ثيم: لوحة ألوان وخطوط عربية وإنجليزية يمكنك تغييرها في المنشئ. والتصاميم نفسها متاحة كثيم ووردبريس مع عناصر Elementor، مرتبط بنظام ERP عبر إضافته لووردبريس.',
    },
    features: [
      { en: 'Brand colour and fonts changeable per site', ar: 'لون الهوية والخطوط قابلة للتغيير لكل موقع' },
      { en: 'WordPress theme with Elementor widgets for every section', ar: 'ثيم ووردبريس مع عناصر Elementor لكل قسم' },
      {
        en: 'Arabic type chosen for each design, not a fallback',
        ar: 'خطوط عربية مختارة لكل تصميم، وليست بديلاً افتراضياً',
      },
    ],
    action: { label: { en: 'See the theme packs', ar: 'شاهد حزم الثيمات' }, to: '/products/themes' },
  },
];

export const productCategories: { id: 'all' | ProductCategory | 'soon'; label: Bilingual }[] = [
  { id: 'all', label: { en: 'All', ar: 'الكل' } },
  { id: 'erp', label: { en: 'ERP & CRM', ar: 'ERP وإدارة العملاء' } },
  { id: 'web', label: { en: 'Websites & design', ar: 'المواقع والتصميم' } },
  { id: 'soon', label: { en: 'Coming soon', ar: 'قريباً' } },
];

export const productBySlug = (slug: string) => products.find((product) => product.slug === slug);

/* ----------------------------------------------------------------- Templates */

export type TemplateTag = 'luxury';

export interface TemplateEntry {
  /** The design's folder in packages/templates. */
  id: string;
  tags: TemplateTag[];
  /** Shown on the home page. */
  featured?: boolean;
}

/** Gallery order. Every design is bilingual, so the English/Arabic filter lists them all. */
export const templateCatalog: TemplateEntry[] = [
  { id: 'agent-copper', tags: ['luxury'], featured: true },
  { id: 'agent-compass-door', tags: ['luxury'], featured: true },
  { id: 'dev-emarat-floors', tags: ['luxury'], featured: true },
  { id: 'dev-heritage-estates', tags: ['luxury'], featured: true },
  { id: 'agent-houzez-crm-blue', tags: [], featured: true },
  { id: 'agent-houzez-olive-editorial', tags: ['luxury'], featured: true },
  { id: 'agent-houzez-sky-modern', tags: [], featured: true },
  { id: 'agent-houzez-amber-pro', tags: ['luxury'], featured: true },
  { id: 'dev-skyline', tags: ['luxury'], featured: true },
  { id: 'agent-noir', tags: ['luxury'], featured: true },
  { id: 'dev-oasis', tags: [], featured: true },
  { id: 'agent-coast', tags: [], featured: true },
  { id: 'dev-meridian', tags: ['luxury'], featured: true },
  { id: 'agent-metro', tags: [] },
  { id: 'dev-lumiere', tags: [] },
  { id: 'agent-atelier', tags: ['luxury'] },
  { id: 'dev-vertex', tags: [] },
  { id: 'agent-heritage', tags: [] },
];

export const templateFilters: { id: 'all' | 'developer' | 'agent' | 'bilingual' | TemplateTag; label: Bilingual }[] = [
  { id: 'all', label: { en: 'All', ar: 'الكل' } },
  { id: 'developer', label: { en: 'Developer', ar: 'مطور عقاري' } },
  { id: 'agent', label: { en: 'Broker / Agent', ar: 'وسيط / وكيل' } },
  { id: 'bilingual', label: { en: 'Bilingual EN/AR', ar: 'ثنائي اللغة' } },
  { id: 'luxury', label: { en: 'Luxury', ar: 'فاخر' } },
];

/* --------------------------------------------------------------------- Plans */

export interface Plan {
  id: string;
  name: Bilingual;
  summary: Bilingual;
  /** Monthly price in SAR; null shows "coming soon" until billing is connected. */
  priceMonthly: number | null;
  /** The billing provider's price id (e.g. Stripe price_…) once plans are sold. */
  billingPriceId?: string;
  features: Bilingual[];
  highlighted?: boolean;
}

export const plans: Plan[] = [
  {
    id: 'starter',
    name: { en: 'Starter', ar: 'البداية' },
    summary: {
      en: 'One bilingual website for an agent or a single project.',
      ar: 'موقع واحد ثنائي اللغة لوكيل أو مشروع واحد.',
    },
    priceMonthly: null,
    features: [
      { en: '1 website, every template', ar: 'موقع واحد، كل القوالب' },
      { en: 'Builder with live preview', ar: 'المنشئ مع المعاينة الفورية' },
      { en: 'Leads sent to your ERP', ar: 'إرسال العملاء إلى نظام ERP' },
    ],
  },
  {
    id: 'growth',
    name: { en: 'Growth', ar: 'النمو' },
    summary: { en: 'For developers and agencies with several projects.', ar: 'للمطورين والوكالات بعدة مشاريع.' },
    priceMonthly: null,
    highlighted: true,
    features: [
      { en: 'Several websites', ar: 'عدة مواقع' },
      { en: 'Projects, units and masterplans', ar: 'المشاريع والوحدات والمخططات' },
      { en: 'Publishing to your own hosting', ar: 'النشر على استضافتك' },
      { en: 'Listings kept in step with the ERP', ar: 'مزامنة العروض مع نظام ERP' },
    ],
  },
  {
    id: 'enterprise',
    name: { en: 'Enterprise', ar: 'المؤسسات' },
    summary: { en: 'The whole platform: ERP, websites and themes.', ar: 'المنصة كاملة: ERP والمواقع والثيمات.' },
    priceMonthly: null,
    features: [
      { en: 'DealState ERP for your sales team', ar: 'DealState ERP لفريق المبيعات' },
      { en: 'WordPress theme and Elementor', ar: 'ثيم ووردبريس و Elementor' },
      { en: 'Onboarding and priority support', ar: 'إعداد ودعم ذو أولوية' },
    ],
  },
];

/* -------------------------------------------------------------------- Header */

export interface NavLink {
  href: `/${string}`;
  label: Bilingual;
  /** false hides the link until its page exists. */
  enabled: boolean;
}

export const navLinks: NavLink[] = [
  { href: '/products', label: { en: 'Products', ar: 'المنتجات' }, enabled: true },
  { href: '/templates', label: { en: 'Templates', ar: 'القوالب' }, enabled: true },
  { href: '/products/erp', label: { en: 'ERP', ar: 'ERP' }, enabled: true },
  { href: '/pricing', label: { en: 'Pricing', ar: 'الأسعار' }, enabled: true },
  // Docs and resources: turn on once /docs exists.
  { href: '/docs', label: { en: 'Docs', ar: 'الدليل' }, enabled: false },
];
