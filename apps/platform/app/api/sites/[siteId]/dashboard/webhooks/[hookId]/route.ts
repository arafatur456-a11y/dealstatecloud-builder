/** POST sends a test message, PATCH { active } turns a webhook on or off, DELETE removes it. */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../../lib/api';
import { deleteWebhook, setWebhookActive, testWebhook } from '../../../../../../../lib/dashboard/webhooks';
import { getDb } from '../../../../../../../lib/db/index';

export const runtime = 'nodejs';
type Context = { params: Promise<{ siteId: string; hookId: string }> };
const LIMIT = { name: 'webhooks', max: 100, windowMs: 3_600_000 };

export async function POST(request: NextRequest, context: Context) {
  const { siteId, hookId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: LIMIT });
  if (owned.error) return owned.error;
  const result = await testWebhook(getDb(), siteId, hookId);
  return result ? json(result) : json({ error: 'not-found' }, 404);
}

export async function PATCH(request: NextRequest, context: Context) {
  const { siteId, hookId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1_000);
  if (read.error) return read.error;
  await setWebhookActive(getDb(), siteId, hookId, read.body.active === true);
  return json({ ok: true });
}

export async function DELETE(request: NextRequest, context: Context) {
  const { siteId, hookId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: LIMIT });
  if (owned.error) return owned.error;
  await deleteWebhook(getDb(), siteId, hookId);
  return json({ ok: true });
}
