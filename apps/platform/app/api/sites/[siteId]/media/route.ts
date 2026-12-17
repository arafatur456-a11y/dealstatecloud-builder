/** The site's media library: GET lists it, POST uploads an image (form field "file"), DELETE ?path= removes one. */
import type { NextRequest } from 'next/server';
import { json, ownedSite } from '../../../../../lib/api';
import { addMedia, deleteMedia, listMedia } from '../../../../../lib/builder';
import { getDb } from '../../../../../lib/db/index';
import { MAX_UPLOAD_BYTES } from '../../../../../lib/media';

export const runtime = 'nodejs';

type Context = { params: Promise<{ siteId: string }> };

export async function GET(request: NextRequest, context: Context) {
  const owned = await ownedSite(request, (await context.params).siteId);
  if (owned.error) return owned.error;
  return json({ items: await listMedia(getDb(), owned.site.id, owned.site.templateId) });
}

export async function POST(request: NextRequest, context: Context) {
  const owned = await ownedSite(request, (await context.params).siteId, {
    write: true,
    limit: { name: 'upload', max: 120, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024)
    return json({ error: 'size' }, 413);
  let file: FormDataEntryValue | null = null;
  try {
    file = (await request.formData()).get('file');
  } catch {
    return json({ error: 'type' }, 400);
  }
  if (!file || typeof file === 'string') return json({ error: 'type' }, 400);
  const result = await addMedia(getDb(), owned.site.id, file.name, new Uint8Array(await file.arrayBuffer()));
  if (!result.ok) return json({ error: result.code }, result.code === 'size' ? 413 : 400);
  return json(result, 201);
}

export async function DELETE(request: NextRequest, context: Context) {
  const owned = await ownedSite(request, (await context.params).siteId, { write: true });
  if (owned.error) return owned.error;
  const result = await deleteMedia(getDb(), owned.site, request.nextUrl.searchParams.get('path') ?? '');
  // A file still in use is an expected answer, not an error.
  return json({ result }, result === 'not-found' ? 404 : 200);
}
