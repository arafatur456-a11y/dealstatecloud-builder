/**
 * GET ?p=/en/&s=…: the invisible picture on a published page (packages/publisher/src/export.ts). Adds one to the
 * page's count for today and keeps nothing about the visitor. The signature is made when the site is published, so
 * only its real pages can be counted; robots that say so are not.
 */
import { timingSafeEqual } from 'node:crypto';
import { viewSignature } from '@dsb/publisher';
import { eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { decryptSecret } from '../../../../../lib/crypto';
import { countView } from '../../../../../lib/dashboard/store';
import { getDb } from '../../../../../lib/db/index';
import { sites } from '../../../../../lib/db/schema';

export const runtime = 'nodejs';
const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const ROBOT = /bot|crawl|spider|slurp|preview|lighthouse|headless/i;

const picture = () =>
  new Response(PIXEL, {
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-store',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    },
  });

export async function GET(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const path = request.nextUrl.searchParams.get('p') ?? '';
  const given = Buffer.from(request.nextUrl.searchParams.get('s') ?? '');
  if (!/^[A-Za-z0-9_-]{8,24}$/.test(siteId) || !/^\/(en|ar)\/\S{0,180}$/.test(path)) return picture();
  if (ROBOT.test(request.headers.get('user-agent') ?? 'bot')) return picture();
  try {
    const db = getDb();
    const [site] = await db.select({ secretEnc: sites.secretEnc }).from(sites).where(eq(sites.id, siteId));
    const expected = site ? Buffer.from(viewSignature(decryptSecret(site.secretEnc), path)) : Buffer.alloc(0);
    if (site && given.length === expected.length && timingSafeEqual(given, expected)) await countView(db, siteId, path);
  } catch (error) {
    console.error('[views]', error instanceof Error ? error.message : error);
  }
  return picture();
}
