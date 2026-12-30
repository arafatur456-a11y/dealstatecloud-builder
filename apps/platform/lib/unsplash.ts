/**
 * Photo search for the builder, through Unsplash. The key (UNSPLASH_ACCESS_KEY) stays on the server: browsers
 * only see the platform's own /api/sites/<id>/unsplash. A chosen photo is copied into the site's media library,
 * so built sites never call Unsplash.
 */
import 'server-only';
import { z } from 'zod';

const API = 'https://api.unsplash.com';

export interface UnsplashPhoto {
  id: string;
  /** Small picture for the picker, on images.unsplash.com. */
  thumb: string;
  alt: string;
  author: string;
  /** The photographer's Unsplash page. */
  authorUrl: string;
}

const photoSchema = z.object({
  id: z.string().regex(/^[\w-]{1,40}$/),
  alt_description: z.string().nullish(),
  urls: z.object({ raw: z.string(), small: z.string() }),
  links: z.object({ download_location: z.string() }),
  user: z.object({ name: z.string(), links: z.object({ html: z.string() }) }),
});

const key = () => process.env.UNSPLASH_ACCESS_KEY?.trim() ?? '';
export const unsplashEnabled = () => key() !== '';

export class UnsplashError extends Error {
  constructor(readonly code: 'off' | 'busy' | 'failed') {
    super(code);
  }
}

const isOn = (url: string, host: string) => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && hostname === host;
  } catch {
    return false;
  }
};

async function api(path: string): Promise<unknown> {
  if (!unsplashEnabled()) throw new UnsplashError('off');
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Client-ID ${key()}`, 'Accept-Version': 'v1' },
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  }).catch(() => null);
  if (!res) throw new UnsplashError('failed');
  if (res.status === 403 || res.status === 429) throw new UnsplashError('busy');
  if (!res.ok) throw new UnsplashError('failed');
  return res.json();
}

const REFERRAL = '?utm_source=dealstate_builder&utm_medium=referral';

export async function searchPhotos(query: string, page: number): Promise<{ photos: UnsplashPhoto[]; more: boolean }> {
  const params = new URLSearchParams({ query, page: String(page), per_page: '24', content_filter: 'high' });
  const body = z
    .object({ total_pages: z.number(), results: z.array(z.unknown()) })
    .safeParse(await api(`/search/photos?${params}`));
  if (!body.success) throw new UnsplashError('failed');
  const photos = body.data.results.flatMap((item) => {
    const photo = photoSchema.safeParse(item);
    if (!photo.success || !isOn(photo.data.urls.small, 'images.unsplash.com')) return [];
    const { id, urls, user, alt_description: alt } = photo.data;
    return [
      {
        id,
        thumb: urls.small,
        alt: alt ?? '',
        author: user.name,
        authorUrl: isOn(user.links.html, 'unsplash.com')
          ? user.links.html + REFERRAL
          : `https://unsplash.com/${REFERRAL}`,
      },
    ];
  });
  return { photos, more: page < body.data.total_pages };
}

/** The photo's file, at most 2000 px wide, after telling Unsplash it is used (their API rules ask for that). */
export async function downloadPhoto(id: string): Promise<{ name: string; bytes: Uint8Array }> {
  const photo = photoSchema.safeParse(await api(`/photos/${encodeURIComponent(id)}`));
  if (!photo.success || !isOn(photo.data.urls.raw, 'images.unsplash.com')) throw new UnsplashError('failed');
  const { urls, links, user } = photo.data;
  if (isOn(links.download_location, 'api.unsplash.com')) {
    const { pathname, search } = new URL(links.download_location);
    await api(`${pathname}${search}`).catch(() => undefined);
  }
  const file = new URL(urls.raw);
  for (const [name, value] of Object.entries({ w: '2000', fit: 'max', fm: 'webp', q: '78' }))
    file.searchParams.set(name, value);
  const res = await fetch(file, { signal: AbortSignal.timeout(20_000), redirect: 'error' }).catch(() => null);
  if (!res?.ok) throw new UnsplashError('failed');
  return { name: `unsplash-${user.name}.webp`, bytes: new Uint8Array(await res.arrayBuffer()) };
}
