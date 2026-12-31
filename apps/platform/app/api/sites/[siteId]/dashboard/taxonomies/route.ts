/** PUT { etag, taxonomies, dropFeatures? }: the site's own names, labels, places and custom fields. */
import type { NextRequest } from 'next/server';
import { ownedSite, readJson } from '../../../../../../lib/api';
import { contentResponse, SAVE_LIMIT } from '../../../../../../lib/content-api';
import { saveTaxonomies } from '../../../../../../lib/dashboard/content-ops';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

export async function PUT(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1024 * 1024);
  if (read.error) return read.error;
  const drop = Array.isArray(read.body.dropFeatures) ? read.body.dropFeatures.map(String).slice(0, 200) : [];
  return contentResponse(
    siteId,
    await saveTaxonomies(getDb(), owned.site, String(read.body.etag ?? ''), read.body.taxonomies, drop),
  );
}
