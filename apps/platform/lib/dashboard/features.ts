import 'server-only';
import { loadTemplate } from '@dsb/renderer';
import type { SiteContent } from '@dsb/schema';
import type { Lang } from '../i18n';
import { pick } from './model';

/** Features offered on the property form: the design's own, the site's own, and those its listings use. */
export function featureNames(templateId: string, content: SiteContent, lang: Lang) {
  const { strings } = loadTemplate(templateId);
  const found = new Map<string, { en: string; ar: string }>();
  for (const [key, en] of Object.entries(strings.en))
    if (/^feature\.[a-z][a-z0-9_]{0,39}$/.test(key))
      found.set(key.slice('feature.'.length), { en, ar: strings.ar[key] ?? en });
  for (const p of content.properties)
    for (const key of p.features) {
      const words = key.replace(/_/g, ' ');
      if (!found.has(key)) found.set(key, { en: words[0]!.toUpperCase() + words.slice(1), ar: words });
    }
  for (const { key, label } of content.taxonomies?.features ?? []) found.set(key, label);
  return [...found].map(([key, name]) => ({ key, name, label: pick(name, lang) }));
}
