/** PUT { etag, property }: saves over the version the editor loaded (409 if changed since). DELETE removes it. */
import { after, type NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../lib/api';
import { deleteProperty, saveProperty } from '../../../../../../lib/content';
import { contentResponse, SAVE_LIMIT } from '../../../../../../lib/content-api';
import { notify } from '../../../../../../lib/dashboard/webhooks';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

const MAX_BODY = 512 * 1024;
type Context = { params: Promise<{ siteId: string; propertyId: string }> };

const idOf = (value: string) => (/^[1-9]\d{0,9}$/.test(value) ? Number(value) : null);

export async function PUT(request: NextRequest, context: Context) {
  const { siteId, propertyId } = await context.params;
  const id = idOf(propertyId);
  if (id === null) return json({ ok: false, reason: 'not-found' }, 404);
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, MAX_BODY);
  if (read.error) return read.error;
  if (typeof read.body.etag !== 'string' || !read.body.property) return json({ error: 'etag' }, 400);
  const result = await saveProperty(getDb(), owned.site, id, read.body.etag, read.body.property);
  if (result.ok) after(() => notify(getDb(), siteId, 'property.updated', result.item));
  return contentResponse(siteId, result);
}

export async function DELETE(request: NextRequest, context: Context) {
  const { siteId, propertyId } = await context.params;
  const id = idOf(propertyId);
  if (id === null) return json({ ok: false, reason: 'not-found' }, 404);
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const result = await deleteProperty(getDb(), owned.site, id);
  if (result.ok) after(() => notify(getDb(), siteId, 'property.deleted', { ids: [id] }));
  return contentResponse(siteId, result);
}
