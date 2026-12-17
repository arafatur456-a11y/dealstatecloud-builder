/**
 * @dsb/schema: the contracts shared by the builder, renderer, PHP bridge and WordPress theme.
 * The full schemas (LocalizedText, TemplateManifest, SiteConfig, Property, Project) arrive in M1;
 * see docs/ARCHITECTURE.md §3.
 */
export const SCHEMA_VERSION = 1 as const;

export const LANGUAGES = ['en', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Writing direction of a language: the only place direction is derived (never stored in data). */
export function directionOf(lang: Language): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}
