/** PUT { etag, destination }: saves over the version the editor loaded (409 if changed since). DELETE removes it. */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../lib/api';
import { deleteEntry, saveEntry } from '../../../../../../lib/content';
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
  if (typeof read.body.etag !== 'string' || !read.body.destination) return json({ error: 'etag' }, 400);
  return contentResponse(
    siteId,
    await saveEntry(getDb(), owned.site, 'destinations', slug, read.body.etag, read.body.destination),
  );
}

export async function DELETE(request: NextRequest, context: Context) {
  const { siteId, slug } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  return contentResponse(siteId, await deleteEntry(getDb(), owned.site, 'destinations', slug));
}
