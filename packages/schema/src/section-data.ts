import { z } from 'zod';
import type { FieldDef, LeafFieldDef, SectionDef } from './template-manifest';
import {
  hexColorSchema,
  hrefSchema,
  keySchema,
  localizedText,
  mediaRefSchema,
  slugSchema,
  type Language,
} from './primitives';

/**
 * Builds the validator for one section's `data` from the field definitions in its template manifest.
 *
 * - mode "draft": structure only; text may be empty (the builder autosaves half-finished work).
 * - mode "publish": required fields must be filled in every enabled language, and required image lists
 *   need at least one image.
 * - partial: every field optional (used for template defaults).
 */
export interface SectionDataOptions {
  languages: readonly Language[];
  mode: 'draft' | 'publish';
  partial?: boolean;
}

type AnySchema = z.ZodType;

function filledIn(languages: readonly Language[]) {
  return (value: { en: string; ar: string }, ctx: z.core.$RefinementCtx) => {
    for (const language of languages) {
      if (value[language].trim() === '') {
        ctx.addIssue({ code: 'custom', message: 'dsb.missingTranslation', path: [language], params: { language } });
      }
    }
  };
}

function textValue(localized: boolean, max: number, mustFill: boolean, languages: readonly Language[]): AnySchema {
  if (localized) {
    const schema = localizedText(max);
    return mustFill ? schema.superRefine(filledIn(languages)) : schema;
  }
  const schema = z.string().trim().max(max);
  return mustFill ? schema.min(1) : schema;
}

function leafValue(field: LeafFieldDef, options: SectionDataOptions): AnySchema {
  const mustFill = options.mode === 'publish' && field.required;
  const { languages } = options;
  switch (field.kind) {
    case 'text':
    case 'richtext':
      return textValue(field.localized, field.max, mustFill, languages);
    case 'image':
      return mediaRefSchema;
    case 'images':
      return z
        .array(mediaRefSchema)
        .min(mustFill ? Math.max(1, field.min) : options.mode === 'publish' ? field.min : 0)
        .max(field.max);
    case 'link':
      return z.strictObject({ label: textValue(field.localized, 60, mustFill, languages), href: hrefSchema });
    case 'number': {
      let schema = z.number();
      if (field.min !== undefined) schema = schema.min(field.min);
      if (field.max !== undefined) schema = schema.max(field.max);
      return schema;
    }
    case 'select':
      return z.enum(field.options.map((option) => option.value) as [string, ...string[]]);
    case 'toggle':
      return z.boolean();
    case 'color':
      return hexColorSchema;
    case 'ref':
      // Which items to show: explicit ids, or a filter over the collection. Ids are checked against content in validate.ts.
      return z.strictObject({
        ids: z
          .array(z.union([z.int().positive(), z.string().min(1).max(80)]))
          .max(field.maxItems)
          .optional(),
        filter: z.record(keySchema, z.union([z.string().max(80), z.number(), z.boolean()])).optional(),
        sort: z.enum(['newest', 'price_asc', 'price_desc', 'featured']).optional(),
        limit: z.int().min(1).max(field.maxItems).optional(),
      });
    case 'form':
      return slugSchema;
  }
}

function fieldValue(field: FieldDef, options: SectionDataOptions): AnySchema {
  if (field.kind !== 'list') return leafValue(field, options);
  const item = z.strictObject(
    Object.fromEntries(
      Object.entries(field.item).map(([key, def]) => [key, wrap(def, leafValue(def, options), options)]),
    ),
  );
  const min = options.mode === 'publish' ? Math.max(field.min, field.required ? 1 : 0) : 0;
  return z.array(item).min(min).max(field.max);
}

function wrap(field: FieldDef, schema: AnySchema, options: SectionDataOptions): AnySchema {
  return field.required && !options.partial ? schema : schema.optional();
}

export function sectionDataSchema(section: Pick<SectionDef, 'fields'>, options: SectionDataOptions) {
  return z.strictObject(
    Object.fromEntries(
      Object.entries(section.fields).map(([key, field]) => [key, wrap(field, fieldValue(field, options), options)]),
    ),
  );
}
