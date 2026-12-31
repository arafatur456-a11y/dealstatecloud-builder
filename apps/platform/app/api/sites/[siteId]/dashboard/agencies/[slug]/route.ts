/** PUT { etag, agency } saves an agency, DELETE removes it (its agents and listings stay). */
import type { NextRequest } from 'next/server';
import { ownedSite, readJson } from '../../../../../../../lib/api';
import { contentResponse, SAVE_LIMIT } from '../../../../../../../lib/content-api';
import { deleteAgency, saveAgency } from '../../../../../../../lib/dashboard/content-ops';
import { getDb } from '../../../../../../../lib/db/index';

export const runtime = 'nodejs';
type Context = { params: Promise<{ siteId: string; slug: string }> };

export async function PUT(request: NextRequest, context: Context) {
  const { siteId, slug } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, 100_000);
  if (read.error) return read.error;
  return contentResponse(
    siteId,
    await saveAgency(getDb(), owned.site, slug, String(read.body.etag ?? ''), read.body.agency),
  );
}

export async function DELETE(request: NextRequest, context: Context) {
  const { siteId, slug } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  return contentResponse(siteId, await deleteAgency(getDb(), owned.site, slug));
}
