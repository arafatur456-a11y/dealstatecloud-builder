/** Server helpers for the public pages: catalog entries joined with the designs on disk, and where buttons lead. */
import 'server-only';
import type { Lang } from './i18n';
import { erpBaseUrl } from './erp-sync';
import { templateCatalog, type Bilingual, type ProductAction, type TemplateTag } from './catalog';
import { listTemplates, type TemplateSummary } from './templates';

export const pick = (text: Bilingual, lang: Lang) => text[lang];

export interface GalleryTemplate extends TemplateSummary {
  tags: TemplateTag[];
  featured: boolean;
  /** Card picture: public/thumbnails/<id>.jpg (scripts/template-thumbnails.mjs). */
  thumbnail: string;
}

/** Designs in catalog order; a design missing from the catalog still shows, last. */
export function galleryTemplates(): GalleryTemplate[] {
  const order = new Map(templateCatalog.map((entry, index) => [entry.id, { entry, index }]));
  return listTemplates()
    .map((template) => {
      const found = order.get(template.id);
      return {
        ...template,
        tags: found?.entry.tags ?? [],
        featured: found?.entry.featured ?? false,
        thumbnail: `/thumbnails/${template.id}.jpg`,
        order: found?.index ?? Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((a, b) => a.order - b.order)
    .map(({ order: _order, ...template }) => template);
}

export type TemplateFilter = 'all' | 'developer' | 'agent' | 'bilingual' | TemplateTag;

export function matchesFilter(template: GalleryTemplate, filter: TemplateFilter): boolean {
  if (filter === 'all' || filter === 'bilingual') return true;
  if (filter === 'developer' || filter === 'agent') return template.category === filter;
  return template.tags.includes(filter);
}

/** "Use this template": straight into the wizard when signed in, through sign-up otherwise. */
export const useTemplateHref = (templateId: string, signedIn: boolean) =>
  `${signedIn ? '/onboarding' : '/sign-up'}?template=${encodeURIComponent(templateId)}`;

/** Where a product's main button goes. */
export function actionHref(to: ProductAction, signedIn: boolean): { href: string; external: boolean } {
  if (to === 'erp') {
    const erp = erpBaseUrl();
    return erp ? { href: erp, external: true } : actionHref('start', signedIn);
  }
  if (to === 'start') return { href: signedIn ? '/onboarding' : '/sign-up', external: false };
  return { href: to, external: false };
}

/** A ?template= value that names a design on disk, else null. */
export function knownTemplate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[a-z0-9-]{1,64}$/.test(value)) return null;
  return listTemplates().some((template) => template.id === value) ? value : null;
}
