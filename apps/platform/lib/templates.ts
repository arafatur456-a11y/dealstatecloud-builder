/** The designs a site can start from: packages/templates/<id>/manifest.json + demo/site.json. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { templatesRoot } from '@dsb/renderer';
import type { LocalizedText } from '@dsb/schema';

export interface TemplateSummary {
  id: string;
  version: string;
  category: 'developer' | 'agent';
  name: LocalizedText;
  description: LocalizedText;
  colors: Record<string, string>;
  fonts: Record<'en' | 'ar', { heading: string; body: string }>;
}

export function listTemplates(): TemplateSummary[] {
  const root = templatesRoot();
  return readdirSync(root)
    .filter(
      (id) =>
        !id.startsWith('_') &&
        existsSync(join(root, id, 'manifest.json')) &&
        existsSync(join(root, id, 'demo', 'site.json')),
    )
    .map((id) => {
      const manifest = JSON.parse(readFileSync(join(root, id, 'manifest.json'), 'utf8'));
      return {
        id,
        version: manifest.version,
        category: manifest.category,
        name: manifest.name,
        description: manifest.description,
        colors: manifest.tokens?.colors ?? {},
        fonts: manifest.tokens?.fonts ?? { en: { heading: '', body: '' }, ar: { heading: '', body: '' } },
      } satisfies TemplateSummary;
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Demo site JSON as read from disk, edited in place before it is validated as a SiteConfig. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- unvalidated JSON, checked by validateSite afterwards
export type StarterJson = Record<string, any>;

/** The design's demo site: the starting content of a new site. */
export function starterBundle(templateId: string): { config: StarterJson; content: StarterJson } {
  if (!/^[a-z0-9-]+$/.test(templateId)) throw new Error('bad template id');
  return JSON.parse(readFileSync(join(templatesRoot(), templateId, 'demo', 'site.json'), 'utf8'));
}

/** Folder of the design's demo media (starter images until the customer uploads their own in the builder). */
export const starterMediaRoot = (templateId: string) => join(templatesRoot(), templateId, 'demo');
