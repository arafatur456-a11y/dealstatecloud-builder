/**
 * POST { domain }: the site as a ZIP for Apache/LiteSpeed hosting (Hostinger, cPanel) at that address. It
 * holds the bridge's config.php with the site's ERP key: upload it only to the site's server. The saved
 * FTP/SFTP/Vercel settings are kept; the address becomes the site's, for "Verify and connect".
 */
import { NextResponse, type NextRequest } from 'next/server';
import { originSchema } from '@dsb/schema';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { getDb } from '../../../../../lib/db/index';
import { exportZip } from '../../../../../lib/publish';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'export', max: 30, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1024);
  if (read.error) return read.error;
  const domain = originSchema.safeParse(read.body.domain);
  if (!domain.success) return json({ error: 'invalid', fields: ['domain'] }, 422);
  const result = await exportZip(getDb(), owned.site, domain.data);
  if (!result.ok) return json({ error: 'invalid', problems: result.problems }, 422);
  return new NextResponse(Buffer.from(result.zip), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${owned.site.erpSiteId}-site.zip"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
