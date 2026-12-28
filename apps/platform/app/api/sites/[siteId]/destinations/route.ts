/** POST { destination }: adds a destination. 422 with problems (paths inside the destination). */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { saveEntry } from '../../../../../lib/content';
import { contentResponse, MAX_CONTENT_BODY, SAVE_LIMIT } from '../../../../../lib/content-api';
import { getDb } from '../../../../../lib/db/index';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, MAX_CONTENT_BODY);
  if (read.error) return read.error;
  if (!read.body.destination) return json({ error: 'destination' }, 400);
  return contentResponse(
    siteId,
    await saveEntry(getDb(), owned.site, 'destinations', null, null, read.body.destination),
    true,
  );
}
