/** Renders a site for preview under /preview/<id>/, cached per site version. */
import { rebaseFiles, renderSite } from '@dsb/renderer';
import type { Language, SiteConfig, SiteContent } from '@dsb/schema';
import { siteTemplate } from './builder';
import { starterMediaRoot } from './templates';

const cache = new Map<string, Promise<Map<string, Buffer>>>();
const MAX_CACHED = 20;

export const previewBase = (siteId: string) => `/preview/${siteId}`;

export function renderPreview(site: {
  id: string;
  templateId: string;
  config: unknown;
  content: unknown;
  updatedAt: Date;
  revision?: number;
  media: () => Promise<Map<string, Buffer>>;
  /** Where the pages are served; the owner's preview by default. */
  base?: string;
}): Promise<Map<string, Buffer>> {
  const key = `${site.id}:${site.revision ?? 0}:${site.updatedAt.getTime()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  for (const old of cache.keys()) if (old.startsWith(`${site.id}:`)) cache.delete(old);
  while (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!);

  const job = (async () => {
    const media = await site.media();
    const result = await renderSite({
      config: site.config as SiteConfig,
      content: site.content as SiteContent,
      template: siteTemplate(site.templateId),
      mediaRoot: starterMediaRoot(site.templateId),
      readMedia: (ref) => media.get(ref),
    });
    const files = rebaseFiles(result.files, site.base ?? previewBase(site.id));
    return new Map(files.map((f) => [f.path, Buffer.isBuffer(f.content) ? f.content : Buffer.from(f.content, 'utf8')]));
  })();
  cache.set(key, job);
  job.catch(() => cache.delete(key));
  return job;
}

/** Where the builder's own version of the pages is served: /preview/<site>/~edit/en/… */
export const EDIT = '~edit';
export const editBase = (siteId: string) => `${previewBase(siteId)}/${EDIT}`;

/**
 * Keeps the page as it was drawn, before its scripts change it (they are deferred, this is not): the builder
 * compares later versions with it to update only what changed.
 */
const KEEP_SOURCE = '<script data-dsb-source>window.__dsbSource=document.documentElement.outerHTML</script>';
/** Pages fade into each other on the site; in the builder, where the page also changes size, they just open. */
const NO_FADE = '<style data-dsb-css>@view-transition{navigation:none}</style>';

/** One page as the builder shows it (with its notes for editing), and the site's stylesheet. */
export async function renderCanvas(
  site: { id: string; templateId: string; config: unknown; content: unknown },
  only: { lang: Language; path: string },
): Promise<{ html: string | null; css: string; cssPath: string; files: Map<string, Buffer> }> {
  const result = await renderSite({
    config: site.config as SiteConfig,
    content: site.content as SiteContent,
    template: siteTemplate(site.templateId),
    edit: true,
    only,
  });
  const files = rebaseFiles(result.files, editBase(site.id));
  const page = files.find((f) => f.path === `${only.lang}/${only.path ? `${only.path}/` : ''}index.html`);
  const css = files.find((f) => f.path.endsWith('.css'))!;
  return {
    html: page
      ? String(page.content).replace('</head>', `${NO_FADE}</head>`).replace('</body>', `${KEEP_SOURCE}</body>`)
      : null,
    css: String(css.content),
    cssPath: `${editBase(site.id)}/${css.path}`,
    files: new Map(files.map((f) => [f.path, Buffer.isBuffer(f.content) ? f.content : Buffer.from(f.content, 'utf8')])),
  };
}
