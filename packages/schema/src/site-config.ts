import { z } from 'zod';
import {
  emailSchema,
  fontPairSchema,
  hexColorSchema,
  httpsUrlSchema,
  isoDateTimeSchema,
  keySchema,
  languageSchema,
  localizedText,
  mediaRefSchema,
  originSchema,
  phoneSchema,
  semverSchema,
  siteIdSchema,
  slugSchema,
} from './primitives';
import { currenciesSchema, permalinksSchema } from './site-extras';
import { elementStyleSchema, sectionElementsSchema } from './style';
import { pageKeySchema, siteCategorySchema } from './template-manifest';

export const SCHEMA_VERSION = 1 as const;

/** ERP values (livix-crm-frontend lib/validations/contact.ts and lib/contact-categories.ts). */
export const ERP_CONTACT_CATEGORIES = [
  'buyer',
  'owner',
  'agent',
  'agency',
  'marketer',
  'developer',
  'development',
  'employee',
] as const;
export const ERP_OPPORTUNITY_STAGES = ['new', 'interested', 'qualified', 'hot'] as const;

export const SOCIAL_NETWORKS = ['instagram', 'x', 'linkedin', 'facebook', 'tiktok', 'snapchat', 'youtube'] as const;

export const brandSchema = z.strictObject({
  name: localizedText(80),
  tagline: localizedText(160).optional(),
  logo: z.strictObject({ light: mediaRefSchema, dark: mediaRefSchema.optional() }),
  favicon: mediaRefSchema.optional(),
  /** Overrides of the template's colour tokens; anything left out uses the template default. */
  colors: z.record(keySchema, hexColorSchema).default({}),
  /** null = the template's fonts. */
  fonts: z.strictObject({ en: fontPairSchema.optional(), ar: fontPairSchema.optional() }).nullable().default(null),
  contact: z.strictObject({
    phone: phoneSchema,
    whatsapp: phoneSchema.optional(),
    email: emailSchema,
    address: localizedText(200).optional(),
    mapUrl: httpsUrlSchema.optional(),
    hours: localizedText(120).optional(),
    social: z.partialRecord(z.enum(SOCIAL_NETWORKS), httpsUrlSchema).default({}),
  }),
  /** Individual agents and developers: the person behind the brand. */
  profile: z
    .strictObject({
      photo: mediaRefSchema,
      title: localizedText(80),
      bio: localizedText(3000),
    })
    .optional(),
  licenses: z
    .strictObject({
      /** REGA FAL licence: 10 digits (same rule as the ERP). */
      fal: z
        .string()
        .regex(/^\d{10}$/, { error: 'dsb.falLicense' })
        .optional(),
      /** Commercial registration number. */
      cr: z
        .string()
        .regex(/^\d{10}$/, { error: 'dsb.crNumber' })
        .optional(),
    })
    .default({}),
});
export type Brand = z.infer<typeof brandSchema>;

export const FORM_FIELD_KINDS = ['text', 'email', 'phone', 'textarea', 'select', 'date', 'checkbox'] as const;
/** Where a select's options come from when they are not listed in the form. */
export const OPTION_SOURCES = ['units.types', 'properties.types', 'properties.cities', 'projects'] as const;

export const formFieldSchema = z
  .strictObject({
    name: keySchema,
    kind: z.enum(FORM_FIELD_KINDS),
    required: z.boolean().default(false),
    label: localizedText(80),
    placeholder: localizedText(80).optional(),
    options: z
      .array(z.strictObject({ value: z.string().min(1).max(60), label: localizedText(60) }))
      .max(50)
      .optional(),
    optionsFrom: z.enum(OPTION_SOURCES).optional(),
  })
  .superRefine((field, ctx) => {
    if (field.kind === 'select' && !field.options?.length && !field.optionsFrom) {
      ctx.addIssue({ code: 'custom', message: 'dsb.selectNeedsOptions', path: ['options'] });
    }
  });

export const leadFormSchema = z
  .strictObject({
    /** What the bridge records as the lead source: register-interest, viewing, brochure, contact. */
    purpose: z.enum(['register-interest', 'viewing', 'brochure', 'contact', 'valuation']),
    title: localizedText(80),
    intro: localizedText(300).optional(),
    fields: z.array(formFieldSchema).min(1).max(20),
    submitLabel: localizedText(40),
    success: localizedText(200),
    /** Checkbox text for privacy consent; shown and required when set. */
    consent: localizedText(300).optional(),
    erp: z
      .strictObject({
        category: z.enum(ERP_CONTACT_CATEGORIES).default('buyer'),
        opportunity_stage: z.enum(ERP_OPPORTUNITY_STAGES).optional(),
        tag: slugSchema.optional(),
      })
      .default({ category: 'buyer' }),
  })
  .superRefine((form, ctx) => {
    const names = new Set<string>();
    form.fields.forEach((field, index) => {
      if (names.has(field.name))
        ctx.addIssue({
          code: 'custom',
          message: 'dsb.duplicate',
          path: ['fields', index, 'name'],
          params: { value: field.name },
        });
      names.add(field.name);
    });
    if (!form.fields.some((field) => field.name === 'name' && field.kind === 'text' && field.required)) {
      ctx.addIssue({ code: 'custom', message: 'dsb.formNeedsName', path: ['fields'] });
    }
    if (!form.fields.some((field) => (field.kind === 'phone' || field.kind === 'email') && field.required)) {
      ctx.addIssue({ code: 'custom', message: 'dsb.formNeedsContact', path: ['fields'] });
    }
  });
export type LeadForm = z.infer<typeof leadFormSchema>;

export const seoSchema = z.strictObject({
  title: localizedText(70),
  description: localizedText(170),
  ogImage: mediaRefSchema.optional(),
});

export const sectionInstanceSchema = z.strictObject({
  /** Stable id of the section within its page; also its HTML anchor (#uid). */
  uid: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/, { error: 'dsb.uid' }),
  type: slugSchema,
  enabled: z.boolean().default(true),
  /** Checked against the template's field definitions by validateSite(). */
  data: z.record(z.string(), z.unknown()).default({}),
  /** Look settings from the visual builder: of the section, and of elements in it by field ("title"). */
  style: elementStyleSchema.optional(),
  elements: sectionElementsSchema.optional(),
});
export type SectionInstance = z.infer<typeof sectionInstanceSchema>;

export const pageSchema = z.strictObject({
  sections: z.array(sectionInstanceSchema).max(60),
  /** Page-specific SEO; falls back to the site's. */
  seo: seoSchema.partial().optional(),
});

/** Every folder a design's pages can have under /<lang>/ (renderer PAGE_PATH). */
const PAGE_FOLDERS = [
  'projects',
  'properties',
  'about',
  'contact',
  'agents',
  'sell',
  'neighbourhoods',
  'journal',
  'off-market',
  'services',
  'countries',
  'knowledge-base',
  'reviews',
  'account',
  'corporate',
  'upcoming-projects',
  'careers',
  'media',
  'enquire',
  'destinations',
  'insights',
];

export const siteConfigSchema = z
  .strictObject({
    $schema: z.string().optional(),
    schemaVersion: z.literal(SCHEMA_VERSION),
    site: z.strictObject({
      /** The site's id in the ERP. */
      id: siteIdSchema,
      category: siteCategorySchema,
      template: z.strictObject({ id: slugSchema, version: semverSchema }),
      languages: z.strictObject({
        default: languageSchema,
        enabled: z.array(languageSchema).min(1).max(2),
        /** latn: 123, arab: ١٢٣ (Arabic pages only). */
        digits: z.enum(['latn', 'arab']).default('latn'),
      }),
      /** Where the site is published; null until the owner sets it. */
      domain: originSchema.nullable().default(null),
    }),
    brand: brandSchema,
    seo: seoSchema,
    pages: z.partialRecord(pageKeySchema, pageSchema),
    forms: z.record(slugSchema, leadFormSchema).default({}),
    /** Currencies visitors can switch to; left out, the design decides. */
    currencies: currenciesSchema.optional(),
    /** Other names for page folders in addresses. */
    permalinks: permalinksSchema.optional(),
    /** Connection status mirrored from the platform. The secret is never stored in the config. */
    erp: z
      .strictObject({ connected: z.boolean(), verifiedAt: isoDateTimeSchema.nullable() })
      .default({ connected: false, verifiedAt: null }),
  })
  .superRefine((config, ctx) => {
    const { languages } = config.site;
    if (!languages.enabled.includes(languages.default)) {
      ctx.addIssue({
        code: 'custom',
        message: 'dsb.defaultLanguageNotEnabled',
        path: ['site', 'languages', 'default'],
      });
    }
    if (new Set(languages.enabled).size !== languages.enabled.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'dsb.duplicate',
        path: ['site', 'languages', 'enabled'],
        params: { value: languages.enabled.join(', ') },
      });
    }
    // Two folders with one name would overwrite each other's pages.
    const renamed = Object.entries(config.permalinks ?? {}) as [string, string][];
    const taken = new Set([...PAGE_FOLDERS].filter((folder) => !renamed.some(([base]) => base === folder)));
    for (const [base, slug] of renamed) {
      if (taken.has(slug))
        ctx.addIssue({
          code: 'custom',
          message: 'dsb.duplicate',
          path: ['permalinks', base],
          params: { value: slug },
        });
      taken.add(slug);
    }
    // Section ids are the page's HTML anchors (#register), so they are unique within a page;
    // the same anchor on several pages is intended.
    for (const [page, value] of Object.entries(config.pages)) {
      const uids = new Set<string>();
      value?.sections.forEach((section, index) => {
        if (uids.has(section.uid)) {
          ctx.addIssue({
            code: 'custom',
            message: 'dsb.duplicate',
            path: ['pages', page, 'sections', index, 'uid'],
            params: { value: section.uid },
          });
        }
        uids.add(section.uid);
      });
    }
  });
export type SiteConfig = z.infer<typeof siteConfigSchema>;
/** What the builder edits before defaults are applied. */
export type SiteConfigInput = z.input<typeof siteConfigSchema>;
