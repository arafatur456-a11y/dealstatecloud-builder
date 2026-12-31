/** POST { agency }: adds an agency. */
import type { NextRequest } from 'next/server';
import { ownedSite, readJson } from '../../../../../../lib/api';
import { contentResponse, SAVE_LIMIT } from '../../../../../../lib/content-api';
import { saveAgency } from '../../../../../../lib/dashboard/content-ops';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, 100_000);
  if (read.error) return read.error;
  return contentResponse(siteId, await saveAgency(getDb(), owned.site, null, null, read.body.agency), true);
}
