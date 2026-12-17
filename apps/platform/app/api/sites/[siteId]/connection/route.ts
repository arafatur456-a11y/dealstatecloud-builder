/**
 * POST { action: "check" } asks the published site's bridge how it is. { action: "connect" } connects it to
 * the ERP (after a ZIP upload, or to reconnect): the ERP calls the bridge back with the site's key.
 */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { getDb } from '../../../../../lib/db/index';
import { checkSiteHealth, connectSite, publishStatus } from '../../../../../lib/publish';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'connection', max: 120, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1024);
  if (read.error) return read.error;
  const db = getDb();
  if (read.body.action === 'check') {
    if (!owned.site.domain) return json({ error: 'no-domain' }, 422);
    await checkSiteHealth(db, siteId);
    return json({ result: { ok: true }, status: await publishStatus(db, siteId) });
  }
  if (read.body.action !== 'connect') return json({ error: 'action' }, 400);
  const result = await connectSite(db, siteId, { settleMs: 6_000 });
  return json({ result, status: await publishStatus(db, siteId) });
}
