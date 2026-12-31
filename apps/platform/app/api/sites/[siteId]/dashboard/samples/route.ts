/** POST { what: leads | billing }: a few rows marked as samples, where the module is still empty. */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../lib/api';
import { SAVE_LIMIT } from '../../../../../../lib/content-api';
import { addSamples } from '../../../../../../lib/dashboard/store';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1_000);
  if (read.error) return read.error;
  const { what } = read.body;
  if (what !== 'leads' && what !== 'billing') return json({ error: 'what' }, 400);
  return json({ ok: await addSamples(getDb(), siteId, what) });
}
