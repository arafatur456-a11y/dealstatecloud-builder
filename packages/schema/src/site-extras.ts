import { z } from 'zod';
import {
  emailSchema,
  httpsUrlSchema,
  keySchema,
  localizedText,
  mediaRefSchema,
  phoneSchema,
  slugSchema,
} from './primitives';

/**
 * What the site dashboard manages beyond the designs' own content: names for types, statuses and features, labels,
 * places, custom fields, agencies, currencies and page addresses. Every value is optional: a site that uses none
 * of it is stored and published exactly as before.
 */

export const PROPERTY_TYPES = [
  'apartment',
  'villa',
  'townhouse',
  'duplex',
  'penthouse',
  'floor',
  'land',
  'building',
  'office',
  'shop',
  'warehouse',
  'chalet',
  'farm',
] as const;
export const PROPERTY_STATUSES = ['available', 'reserved', 'sold', 'rented'] as const;
export const PROPERTY_PURPOSES = ['sale', 'rent'] as const;

/** `base` is what the ERP and the designs know; a key equal to its base renames it. */
const named = <T extends readonly [string, ...string[]]>(base: T) =>
  z.strictObject({ key: keySchema, base: z.enum(base), label: localizedText(60) });

export const CUSTOM_FIELD_KINDS = ['text', 'number', 'select', 'toggle'] as const;
export const customFieldSchema = z
  .strictObject({
    key: keySchema,
    label: localizedText(60),
    kind: z.enum(CUSTOM_FIELD_KINDS),
    /** Shown after a number, e.g. "m". */
    unit: localizedText(20).optional(),
    options: z
      .array(z.strictObject({ value: keySchema, label: localizedText(60) }))
      .max(40)
      .optional(),
    /** Shown among the facts of the property's page. */
    show: z.boolean().default(true),
  })
  .superRefine((field, ctx) => {
    if (field.kind === 'select' && !field.options?.length)
      ctx.addIssue({ code: 'custom', message: 'dsb.selectNeedsOptions', path: ['options'] });
  });
export type CustomField = z.infer<typeof customFieldSchema>;

export const PLACE_KINDS = ['country', 'state', 'city', 'area'] as const;
export const placeSchema = z.strictObject({
  kind: z.enum(PLACE_KINDS),
  name: localizedText(80),
  /** English name of the place it is in (an area's city, a city's state, a state's country). */
  parent: z.string().max(80).optional(),
});
export type Place = z.infer<typeof placeSchema>;

const uniqueKeys = (items: { key: string }[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.key))
      ctx.addIssue({ code: 'custom', message: 'dsb.duplicate', path: [index, 'key'], params: { value: item.key } });
    seen.add(item.key);
  });
};

export const taxonomiesSchema = z.strictObject({
  types: z.array(named(PROPERTY_TYPES)).max(60).superRefine(uniqueKeys).optional(),
  statuses: z.array(named(PROPERTY_STATUSES)).max(20).superRefine(uniqueKeys).optional(),
  purposes: z.array(named(PROPERTY_PURPOSES)).max(2).superRefine(uniqueKeys).optional(),
  features: z
    .array(z.strictObject({ key: keySchema, label: localizedText(60) }))
    .max(200)
    .superRefine(uniqueKeys)
    .optional(),
  labels: z
    .array(z.strictObject({ key: keySchema, label: localizedText(40) }))
    .max(40)
    .superRefine(uniqueKeys)
    .optional(),
  places: z.array(placeSchema).max(1000).optional(),
  fields: z.array(customFieldSchema).max(40).superRefine(uniqueKeys).optional(),
});
export type Taxonomies = z.infer<typeof taxonomiesSchema>;

export const agencySchema = z.strictObject({
  slug: slugSchema,
  name: localizedText(100),
  about: localizedText(2000).optional(),
  logo: mediaRefSchema.optional(),
  phone: phoneSchema.optional(),
  whatsapp: phoneSchema.optional(),
  email: emailSchema.optional(),
  website: httpsUrlSchema.optional(),
  address: localizedText(200).optional(),
  fal: z
    .string()
    .regex(/^\d{10}$/, { error: 'dsb.falLicense' })
    .optional(),
});
export type Agency = z.infer<typeof agencySchema>;

/** Values of a property that only the dashboard sets. */
export const propertyExtras = {
  /** A type or status of the site's own (taxonomies); `type` and `status` keep its base. */
  subtype: keySchema.optional(),
  substatus: keySchema.optional(),
  labels: z.array(keySchema).max(8).optional(),
  country: localizedText(80).optional(),
  state: localizedText(80).optional(),
  agency: slugSchema.optional(),
  custom: z.record(keySchema, z.union([z.string().max(300), z.number(), z.boolean()])).optional(),
  /** Set by the platform when the listing is saved. */
  created_at: z.iso.datetime().optional(),
  updated_at: z.iso.datetime().optional(),
};

/** Prices are stored in SAR; these are the other currencies a visitor can read them in. */
export const CURRENCIES = ['USD', 'AED', 'EUR', 'GBP', 'KWD', 'QAR', 'BHD', 'OMR', 'EGP', 'MUR'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const currenciesSchema = z.strictObject({
  /** false takes a design's own switcher away too. */
  enabled: z.boolean(),
  /** Value of 1 SAR in each currency offered. */
  rates: z.partialRecord(z.enum(CURRENCIES), z.number().positive().max(100000)).default({}),
});
export type Currencies = z.infer<typeof currenciesSchema>;

/** Page folders whose name in the address can be changed: /en/properties/… → /en/listings/… */
export const PERMALINK_BASES = [
  'properties',
  'projects',
  'agents',
  'countries',
  'destinations',
  'insights',
  'about',
  'contact',
  'services',
] as const;
export type PermalinkBase = (typeof PERMALINK_BASES)[number];
export const permalinksSchema = z.partialRecord(z.enum(PERMALINK_BASES), slugSchema);
export type Permalinks = z.infer<typeof permalinksSchema>;
