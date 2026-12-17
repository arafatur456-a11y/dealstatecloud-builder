/** One media file of the site, for the builder's library. Served so that it can never run as a page. */
import { NextResponse, type NextRequest } from 'next/server';
import { ownedSite } from '../../../../../../lib/api';
import { readMediaFile } from '../../../../../../lib/builder';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, context: { params: Promise<{ siteId: string; path: string[] }> }) {
  const { siteId, path } = await context.params;
  const owned = await ownedSite(request, siteId);
  if (owned.error) return owned.error;
  const file = await readMediaFile(
    getDb(),
    owned.site.id,
    owned.site.templateId,
    path.map(decodeURIComponent).join('/'),
  );
  if (!file) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.mime,
      'Cache-Control': 'private, max-age=3600',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'X-Content-Type-Options': 'nosniff',
      // Browsers' PDF viewers do not run in a sandbox: brochures are downloaded instead.
      ...(file.mime === 'application/pdf'
        ? { 'Content-Disposition': `attachment; filename="${path[path.length - 1]!.replace(/[^\w.-]/g, '_')}"` }
        : {}),
    },
  });
}
