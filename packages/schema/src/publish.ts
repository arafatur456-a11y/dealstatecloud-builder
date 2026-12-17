import type { LocalizedText, Language } from './primitives';
import { problem, type Problem } from './messages';
import type { TemplateManifest } from './template-manifest';
import { validateSite, type SiteBundleInput } from './validate';

/**
 * Everything that must be true before a site is published:
 * - the site validates in "publish" mode (required section fields filled in every enabled language);
 * - the site address is set;
 * - no visible text is translated in one enabled language but empty in another.
 *   (Text empty in every language is an optional field left blank, which is fine.)
 */
export function checkPublishReadiness(input: SiteBundleInput, manifest: TemplateManifest): Problem[] {
  const result = validateSite(input, manifest, 'publish');
  if (!result.ok) return result.problems;
  const { config, content } = result.value;
  const problems: Problem[] = [];
  if (!config.site.domain) problems.push(problem('dsb.domainRequired', ['site', 'domain']));
  const languages = config.site.languages.enabled;
  for (const lang of languages) {
    if (config.brand.name[lang].trim() === '')
      problems.push(problem('dsb.missingTranslation', ['brand', 'name', lang], { language: lang }));
    if (config.seo.title[lang].trim() === '')
      problems.push(problem('dsb.missingTranslation', ['seo', 'title', lang], { language: lang }));
  }
  const seen = new Set(problems.map((p) => p.path));
  const add = (found: Problem[]) => found.forEach((p) => !seen.has(p.path) && (seen.add(p.path), problems.push(p)));
  add(findPartialTranslations(config, languages));
  add(findPartialTranslations(content, languages, ['content']));
  return problems;
}

function isLocalizedText(value: unknown): value is LocalizedText {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return (
    keys.length === 2 &&
    keys.includes('en') &&
    keys.includes('ar') &&
    Object.values(value).every((v) => typeof v === 'string')
  );
}

/** Paths of bilingual texts filled in some enabled language and empty in another. */
export function findPartialTranslations(
  value: unknown,
  languages: readonly Language[],
  path: PropertyKey[] = [],
): Problem[] {
  if (isLocalizedText(value)) {
    const empty = languages.filter((lang) => value[lang].trim() === '');
    if (empty.length === 0 || empty.length === languages.length) return [];
    return empty.map((lang) => problem('dsb.missingTranslation', [...path, lang], { language: lang }));
  }
  if (Array.isArray(value))
    return value.flatMap((item, index) => findPartialTranslations(item, languages, [...path, index]));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => findPartialTranslations(item, languages, [...path, key]));
  }
  return [];
}
