/** POST { property }: adds a listing; the platform gives it its ERP id (property_id). */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { saveProperty } from '../../../../../lib/content';
import { contentResponse, SAVE_LIMIT } from '../../../../../lib/content-api';
import { getDb } from '../../../../../lib/db/index';

export const runtime = 'nodejs';

const MAX_BODY = 512 * 1024;

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, MAX_BODY);
  if (read.error) return read.error;
  if (!read.body.property) return json({ error: 'property' }, 400);
  return contentResponse(siteId, await saveProperty(getDb(), owned.site, null, null, read.body.property), true);
}
