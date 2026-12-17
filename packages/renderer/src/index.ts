import { directionOf, type Language } from '@dsb/schema';

/**
 * @dsb/renderer: SiteConfig + template → static files for /en and /ar (M4).
 * For now it only provides the <html> attributes every page starts with.
 */
export function htmlAttributes(lang: Language): { lang: Language; dir: 'ltr' | 'rtl' } {
  return { lang, dir: directionOf(lang) };
}
