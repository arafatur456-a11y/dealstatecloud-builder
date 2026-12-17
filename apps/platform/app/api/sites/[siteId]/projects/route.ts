/** POST { project }: adds a project. 422 with problems (paths inside the project). */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { saveProject } from '../../../../../lib/content';
import { contentResponse, MAX_CONTENT_BODY, SAVE_LIMIT } from '../../../../../lib/content-api';
import { getDb } from '../../../../../lib/db/index';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, MAX_CONTENT_BODY);
  if (read.error) return read.error;
  if (!read.body.project) return json({ error: 'project' }, 400);
  return contentResponse(siteId, await saveProject(getDb(), owned.site, null, null, read.body.project), true);
}
