/**
 * GET: the state of the site's ERP sync. POST { action: "send" } sends what waits now (also refused changes);
 * { action: "resend" } first puts every listing and unit in the outbox again.
 */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { getDb } from '../../../../../lib/db/index';
import { flushOutbox, resyncAll, syncStatus } from '../../../../../lib/erp-sync';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId);
  if (owned.error) return owned.error;
  return json(await syncStatus(getDb(), siteId));
}

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'erp-sync', max: 60, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1024);
  if (read.error) return read.error;
  const action = read.body.action;
  if (action !== 'send' && action !== 'resend') return json({ error: 'action' }, 400);
  if (action === 'resend') await resyncAll(getDb(), siteId);
  await flushOutbox(getDb(), siteId, { force: true });
  return json(await syncStatus(getDb(), siteId));
}
