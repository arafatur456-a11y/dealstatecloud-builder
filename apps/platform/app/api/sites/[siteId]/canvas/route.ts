/**
 * POST { config, lang, path, css }: one page of the site drawn from the builder's unsaved config. Answers with the
 * page, and the stylesheet when it is not the one the builder already has.
 */
import type { NextRequest } from 'next/server';
import { validateSite, type SiteConfig } from '@dsb/schema';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { templateManifest } from '../../../../../lib/builder';
import { keepLockedParts } from '../../../../../lib/builder-model';
import { renderCanvas, sharedAssets } from '../../../../../lib/preview';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  // Changes nothing, but only the platform's own pages may ask for it.
  const owned = await ownedSite(request, (await context.params).siteId, { write: true });
  if (owned.error) return owned.error;
  const read = await readJson(request, 2 * 1024 * 1024);
  if (read.error) return read.error;
  const { config, lang, path, css } = read.body;
  if ((lang !== 'en' && lang !== 'ar') || typeof path !== 'string' || !config || typeof config !== 'object')
    return json({ error: 'bad-request' }, 400);
  const { site } = owned;
  const checked = validateSite(
    { config: keepLockedParts(config as SiteConfig, site.config as SiteConfig), content: site.content },
    templateManifest(site.templateId),
    'draft',
  );
  if (!checked.ok) return json({ error: 'invalid', problems: checked.problems }, 422);
  const page = await renderCanvas(
    { ...site, config: checked.value.config, content: checked.value.content },
    { lang, path: path.replace(/^\/+|\/+$/g, '') },
  );
  if (page.html === null) return json({ error: 'not-found' }, 404);
  return json({
    html: sharedAssets(page.html, site.id),
    cssPath: page.cssPath,
    ...(css === page.cssPath ? {} : { css: sharedAssets(page.css, site.id) }),
  });
}
