/** Renders a site for preview under /preview/<id>/, cached per site version. */
import { loadTemplate, rebaseFiles, renderSite, type LoadedTemplate } from '@dsb/renderer';
import type { SiteConfig, SiteContent } from '@dsb/schema';
import { starterMediaRoot } from './templates';

const templates = new Map<string, LoadedTemplate>();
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
    let template = templates.get(site.templateId);
    if (!template) {
      template = loadTemplate(site.templateId);
      // Templates change only with a new deployment; reload in development to see edits.
      if (process.env.NODE_ENV === 'production') templates.set(site.templateId, template);
    }
    const media = await site.media();
    const result = await renderSite({
      config: site.config as SiteConfig,
      content: site.content as SiteContent,
      template,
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
