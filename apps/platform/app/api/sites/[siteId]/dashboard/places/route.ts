/** POST { kind, from, to }: renames a country, state, city or area everywhere (to: { en, ar }), or removes it (null). */
import type { NextRequest } from 'next/server';
import { PLACE_KINDS, placeSchema } from '@dsb/schema';
import { json, ownedSite, readJson } from '../../../../../../lib/api';
import { contentResponse, SAVE_LIMIT } from '../../../../../../lib/content-api';
import { changePlace } from '../../../../../../lib/dashboard/content-ops';
import type { PlaceKind } from '../../../../../../lib/dashboard/model';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, 10_000);
  if (read.error) return read.error;
  const { kind, from, to } = read.body;
  if (!(PLACE_KINDS as readonly unknown[]).includes(kind) || typeof from !== 'string' || !from)
    return json({ error: 'place' }, 400);
  const name = to === null ? null : placeSchema.shape.name.safeParse(to);
  if (name && (!name.success || !(name.data.en || name.data.ar))) return json({ error: 'name' }, 400);
  return contentResponse(
    siteId,
    await changePlace(getDb(), owned.site, kind as PlaceKind, from, name ? name.data! : null),
  );
}
