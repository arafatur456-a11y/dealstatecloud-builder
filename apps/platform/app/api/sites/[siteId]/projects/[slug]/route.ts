/** PUT { etag, project }: saves over the version the editor loaded (409 if changed since). DELETE removes it. */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../lib/api';
import { deleteProject, saveProject } from '../../../../../../lib/content';
import { contentResponse, MAX_CONTENT_BODY, SAVE_LIMIT } from '../../../../../../lib/content-api';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

type Context = { params: Promise<{ siteId: string; slug: string }> };

export async function PUT(request: NextRequest, context: Context) {
  const { siteId, slug } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, MAX_CONTENT_BODY);
  if (read.error) return read.error;
  if (typeof read.body.etag !== 'string' || !read.body.project) return json({ error: 'etag' }, 400);
  return contentResponse(siteId, await saveProject(getDb(), owned.site, slug, read.body.etag, read.body.project));
}

export async function DELETE(request: NextRequest, context: Context) {
  const { siteId, slug } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  return contentResponse(siteId, await deleteProject(getDb(), owned.site, slug));
}
