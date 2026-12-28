/** POST { insight }: adds a insight. 422 with problems (paths inside the insight). */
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
  if (!read.body.insight) return json({ error: 'insight' }, 400);
  return contentResponse(siteId, await saveEntry(getDb(), owned.site, 'insights', null, null, read.body.insight), true);
}
