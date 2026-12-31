/**
 * Fonts and the site runtime for the builder's canvas: the same files for every site and design, named by their
 * content, so browsers and the CDN keep them. Nothing here belongs to a site.
 */
import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { fontByPath, runtimeBundle } from '@dsb/renderer';

export const runtime = 'nodejs';

const FOREVER = 'public, max-age=31536000, immutable';

export async function GET(_: Request, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join('/');
  const font = fontByPath(path);
  if (font)
    return new NextResponse(new Uint8Array(font.content), {
      headers: { 'Content-Type': 'font/woff2', 'Cache-Control': FOREVER },
    });
  if (/^assets\/js\/dsb\.[0-9a-f]{10}\.js$/.test(path)) {
    const js = await runtimeBundle();
    const current = path.includes(createHash('sha256').update(js).digest('hex').slice(0, 10));
    return new NextResponse(js, {
      // A page opened just before a deployment still gets a runtime, but its name is not this one's.
      headers: {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': current ? FOREVER : 'no-store',
      },
    });
  }
  return new NextResponse('Not found', { status: 404 });
}
