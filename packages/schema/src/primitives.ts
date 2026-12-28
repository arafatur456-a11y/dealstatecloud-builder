import { z } from 'zod';

/**
 * Building blocks shared by every schema. Messages are keys from the bilingual catalog
 * (src/messages.ts), never English text, so the builder can show them in either language.
 */

export const LANGUAGES = ['en', 'ar'] as const;
export const languageSchema = z.enum(LANGUAGES);
export type Language = z.infer<typeof languageSchema>;

/** Writing direction of a language: the only place direction is derived (it is never stored in data). */
export function directionOf(lang: Language): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

/** Text a visitor sees, in both languages. Empty strings are allowed while drafting (see publish.ts). */
export function localizedText(max = 500) {
  return z.strictObject({
    en: z.string().trim().max(max),
    ar: z.string().trim().max(max),
  });
}
export const localizedTextSchema = localizedText();
export type LocalizedText = z.infer<typeof localizedTextSchema>;

/** Same pattern as the ERP's site id (livix-crm-frontend app/api/sites/connect). */
export const SITE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const siteIdSchema = z.string().regex(SITE_ID_PATTERN, { error: 'dsb.siteId' });

export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'dsb.slug' })
  .max(80);

/** Machine key: section field names, form field names, feature keys. */
export const keySchema = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, { error: 'dsb.key' });

/** Template field name, used in Mustache partials and JS: camelCase allowed (headline, showLegend). */
export const fieldKeySchema = z.string().regex(/^[a-z][a-zA-Z0-9_]{0,39}$/, { error: 'dsb.fieldKey' });

export const hexColorSchema = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, { error: 'dsb.hexColor' });

export const httpsUrlSchema = z
  .string()
  .max(500)
  .regex(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d{2,5})?(?:[/?#]\S*)?$/i, { error: 'dsb.httpsUrl' });

/** A site origin, without path: https://example.sa */
export const originSchema = z
  .string()
  .max(200)
  .regex(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d{2,5})?$/i, { error: 'dsb.origin' });

/** An uploaded file in the site's media library (media/…) or an absolute https URL. No "..". */
export const mediaRefSchema = z.union([
  z
    .string()
    .max(300)
    .regex(/^media\/(?!.*\.\.)[A-Za-z0-9._\-/]+\.[A-Za-z0-9]{2,5}$/, { error: 'dsb.mediaRef' }),
  httpsUrlSchema,
]);

/** Phone in international E.164 format: +966500000000 */
export const phoneSchema = z.string().regex(/^\+[1-9]\d{7,14}$/, { error: 'dsb.phone' });

export const emailSchema = z
  .string()
  .max(200)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, { error: 'dsb.email' });

/** Where a link or button goes: an anchor, a site path, https, tel:, mailto:. */
export const hrefSchema = z
  .string()
  .max(500)
  .regex(/^(?:#[A-Za-z][\w-]*|\/[^\s]*|https:\/\/\S+|tel:\+?\d{6,16}|mailto:[^\s@]+@[^\s@]+)$/, {
    error: 'dsb.href',
  });

export const semverSchema = z.string().regex(/^\d+\.\d+\.\d+$/, { error: 'dsb.semver' });

export const isoDateTimeSchema = z.iso.datetime({ error: 'dsb.dateTime' });

/** Year and month, or year and quarter: 2026-09, 2028-Q4 */
/** A calendar day, e.g. 2026-11-04. */
export const isoDateSchema = z.iso.date({ error: 'dsb.date' });
export const periodSchema = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2]|Q[1-4])$/, { error: 'dsb.period' });

export const nonNegative = () => z.number().min(0);
export const count = (max = 99) => z.int().min(0).max(max);

/** A heading/body font pair (font family names). */
/** A font family name. Written into the page's CSS, so only characters a family name needs. */
export const fontNameSchema = z
  .string()
  .min(1)
  .max(60)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, { error: 'dsb.fontName' });

export const fontPairSchema = z.strictObject({
  heading: fontNameSchema,
  body: fontNameSchema,
});
