import { z } from 'zod';
import {
  fieldKeySchema,
  fontPairSchema,
  hexColorSchema,
  keySchema,
  localizedText,
  localizedTextSchema,
  semverSchema,
  slugSchema,
} from './primitives';
import { sectionDataSchema } from './section-data';
import { describeIssue } from './messages';

/** Pages a template can provide. Detail pages ("property", "project", "agent") render once per item. */
export const PAGE_KEYS = [
  'home',
  'listings',
  'property',
  'projects',
  'project',
  'about',
  'contact',
  // Optional pages a design may add, each at its own address (/sell/, /neighbourhoods/, …).
  'sell',
  'neighbourhoods',
  'agents',
  'journal',
  // One page per agent, at /agents/<slug>/.
  'agent',
  // More optional pages: /off-market/, /services/, /countries/, /knowledge-base/, /reviews/, /account/.
  'off-market',
  'services',
  'countries',
  'knowledge',
  'reviews',
  'account',
  // One page per country, at /countries/<slug>/.
  'country',
  // Developer pages: /corporate/, /upcoming-projects/, /careers/, /media/, /enquire/.
  'corporate',
  'upcoming',
  'careers',
  'media',
  'enquire',
  // One page per destination (/destinations/<slug>/) and per insight article (/insights/<slug>/).
  'destination',
  'insight',
] as const;
export const pageKeySchema = z.enum(PAGE_KEYS);
export type PageKey = z.infer<typeof pageKeySchema>;

export const SITE_CATEGORIES = ['developer', 'agent'] as const;
export const siteCategorySchema = z.enum(SITE_CATEGORIES);
export type SiteCategory = z.infer<typeof siteCategorySchema>;

/** Content a "ref" field can point to. */
export const REF_COLLECTIONS = ['properties', 'projects'] as const;
export const refCollectionSchema = z.enum(REF_COLLECTIONS);

const fieldBase = {
  label: localizedTextSchema,
  help: localizedTextSchema.optional(),
  required: z.boolean().default(false),
};

const textField = z.strictObject({
  ...fieldBase,
  kind: z.literal('text'),
  localized: z.boolean().default(true),
  max: z.int().min(1).max(5000).default(200),
  multiline: z.boolean().default(false),
});
const richTextField = z.strictObject({
  ...fieldBase,
  kind: z.literal('richtext'),
  localized: z.boolean().default(true),
  max: z.int().min(1).max(20000).default(5000),
});
const imageField = z.strictObject({ ...fieldBase, kind: z.literal('image') });
const imagesField = z.strictObject({
  ...fieldBase,
  kind: z.literal('images'),
  min: z.int().min(0).default(0),
  max: z.int().min(1).max(60).default(12),
});
const linkField = z.strictObject({ ...fieldBase, kind: z.literal('link'), localized: z.boolean().default(true) });
const numberField = z.strictObject({
  ...fieldBase,
  kind: z.literal('number'),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  unit: localizedTextSchema.optional(),
});
const selectField = z.strictObject({
  ...fieldBase,
  kind: z.literal('select'),
  options: z
    .array(z.strictObject({ value: keySchema, label: localizedTextSchema }))
    .min(1)
    .max(50),
});
const toggleField = z.strictObject({ ...fieldBase, kind: z.literal('toggle') });
const colorField = z.strictObject({ ...fieldBase, kind: z.literal('color') });
const refField = z.strictObject({
  ...fieldBase,
  kind: z.literal('ref'),
  collection: refCollectionSchema,
  maxItems: z.int().min(1).max(48).default(12),
});
const formField = z.strictObject({ ...fieldBase, kind: z.literal('form') });

/** Fields allowed inside a list item (one level of nesting keeps the builder UI simple). */
const leafField = z.discriminatedUnion('kind', [
  textField,
  richTextField,
  imageField,
  imagesField,
  linkField,
  numberField,
  selectField,
  toggleField,
  colorField,
  refField,
  formField,
]);

const listField = z.strictObject({
  ...fieldBase,
  kind: z.literal('list'),
  item: z.record(fieldKeySchema, leafField),
  itemLabel: localizedTextSchema.optional(),
  min: z.int().min(0).default(0),
  max: z.int().min(1).max(100).default(20),
});

export const fieldDefSchema = z.discriminatedUnion('kind', [
  textField,
  richTextField,
  imageField,
  imagesField,
  linkField,
  numberField,
  selectField,
  toggleField,
  colorField,
  refField,
  formField,
  listField,
]);
export type FieldDef = z.infer<typeof fieldDefSchema>;
export type LeafFieldDef = z.infer<typeof leafField>;
export type FieldKind = FieldDef['kind'];

export const sectionDefSchema = z.strictObject({
  type: slugSchema,
  label: localizedTextSchema,
  description: localizedTextSchema.optional(),
  pages: z.array(pageKeySchema).min(1),
  /** May appear more than once on the same page (e.g. a rich text block). */
  repeatable: z.boolean().default(false),
  fields: z.record(fieldKeySchema, fieldDefSchema),
  /** Starting content for a new section; validated in both languages (see refinement below). */
  defaults: z.record(fieldKeySchema, z.unknown()).default({}),
});
export type SectionDef = z.infer<typeof sectionDefSchema>;

export const designTokensSchema = z.strictObject({
  colors: z
    .strictObject({
      primary: hexColorSchema,
      surface: hexColorSchema,
      text: hexColorSchema,
      accent: hexColorSchema,
    })
    .catchall(hexColorSchema),
  fonts: z.strictObject({ en: fontPairSchema, ar: fontPairSchema }),
  radius: z.enum(['none', 'sm', 'md', 'lg', 'xl']).default('lg'),
  motion: z.enum(['full', 'reduced', 'none']).default('full'),
});
export type DesignTokens = z.infer<typeof designTokensSchema>;

export const templateManifestSchema = z
  .strictObject({
    $schema: z.string().optional(),
    id: slugSchema,
    version: semverSchema,
    category: siteCategorySchema,
    name: localizedText(60),
    description: localizedText(300),
    tokens: designTokensSchema,
    pages: z.array(pageKeySchema).min(1),
    /**
     * Shared sections from packages/templates/_core/sections that this design uses. The loader adds their
     * definitions (limited to this design's pages) before the design's own; a design restyles them in its
     * CSS and may replace their markup with sections/<type>.mustache.
     */
    use: z.array(slugSchema).max(80).optional(),
    sections: z.array(sectionDefSchema).min(1),
  })
  .superRefine((manifest, ctx) => {
    const prefix = manifest.category === 'developer' ? 'dev-' : 'agent-';
    if (!manifest.id.startsWith(prefix)) {
      ctx.addIssue({ code: 'custom', message: 'dsb.templateIdCategory', path: ['id'] });
    }
    const seen = new Set<string>();
    manifest.sections.forEach((section, index) => {
      if (seen.has(section.type)) {
        ctx.addIssue({
          code: 'custom',
          message: 'dsb.duplicate',
          path: ['sections', index, 'type'],
          params: { value: section.type },
        });
      }
      seen.add(section.type);
      section.pages.forEach((page, pageIndex) => {
        if (!manifest.pages.includes(page)) {
          ctx.addIssue({
            code: 'custom',
            message: 'dsb.pageNotInTemplate',
            path: ['sections', index, 'pages', pageIndex],
            params: { page },
          });
        }
      });
      // Defaults are what a new site starts with, so they must be complete in both languages.
      const result = sectionDataSchema(section, { languages: ['en', 'ar'], mode: 'publish', partial: true }).safeParse(
        section.defaults,
      );
      if (!result.success) {
        for (const issue of result.error.issues) {
          const nested = describeIssue(issue);
          ctx.addIssue({
            code: 'custom',
            message: 'dsb.nested',
            path: ['sections', index, 'defaults', ...issue.path],
            params: { message: nested.message, code: nested.code },
          });
        }
      }
    });
  });
export type TemplateManifest = z.infer<typeof templateManifestSchema>;
