/** POST { url, events }: adds a webhook and answers with its signing key, once. */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../lib/api';
import { addWebhook } from '../../../../../../lib/dashboard/webhooks';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'webhooks', max: 100, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const read = await readJson(request, 5_000);
  if (read.error) return read.error;
  const added = await addWebhook(getDb(), siteId, read.body);
  return json(added, added.ok ? 201 : 422);
}
