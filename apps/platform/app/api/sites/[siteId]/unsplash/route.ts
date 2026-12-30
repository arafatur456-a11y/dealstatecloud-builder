/**
 * Photo search for the owner's builder: GET ?q=&page= searches, POST { id } copies a photo into the site's media.
 * The Unsplash key never leaves the server.
 */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { addMedia } from '../../../../../lib/builder';
import { getDb } from '../../../../../lib/db/index';
import { downloadPhoto, searchPhotos, UnsplashError } from '../../../../../lib/unsplash';

export const runtime = 'nodejs';

type Context = { params: Promise<{ siteId: string }> };

const problem = (error: unknown) => {
  const code = error instanceof UnsplashError ? error.code : 'failed';
  return json({ error: code }, code === 'off' ? 404 : code === 'busy' ? 429 : 502);
};

export async function GET(request: NextRequest, context: Context) {
  const owned = await ownedSite(request, (await context.params).siteId, {
    limit: { name: 'photo-search', max: 60, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 80);
  const page = Math.min(20, Math.max(1, Math.floor(Number(request.nextUrl.searchParams.get('page')) || 1)));
  if (!query) return json({ photos: [], more: false });
  try {
    return json(await searchPhotos(query, page));
  } catch (error) {
    return problem(error);
  }
}

export async function POST(request: NextRequest, context: Context) {
  const owned = await ownedSite(request, (await context.params).siteId, {
    write: true,
    limit: { name: 'upload', max: 120, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1024);
  if (read.error) return read.error;
  const { id } = read.body;
  if (typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id)) return json({ error: 'bad-request' }, 400);
  try {
    const photo = await downloadPhoto(id);
    const result = await addMedia(getDb(), owned.site.id, photo.name, photo.bytes);
    return result.ok ? json(result, 201) : json({ error: result.code }, 400);
  } catch (error) {
    return problem(error);
  }
}
