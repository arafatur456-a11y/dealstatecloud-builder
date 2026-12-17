/** PUT { revision, config }: the builder's autosave. 409 when another tab saved first, 422 with problems. */
import type { NextRequest } from 'next/server';
import { json, ownedSite } from '../../../../../lib/api';
import { saveConfig } from '../../../../../lib/builder';
import { getDb } from '../../../../../lib/db/index';

export const runtime = 'nodejs';

const MAX_BODY = 2 * 1024 * 1024;

export async function PUT(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'save', max: 1500, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'too-large' }, 413);
  let body: { revision?: unknown; config?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'bad-json' }, 400);
  }
  if (typeof body.revision !== 'number') return json({ error: 'revision' }, 400);
  const result = await saveConfig(getDb(), owned.site, body.revision, body.config);
  if (result.ok) return json(result);
  if (result.reason === 'conflict') return json(result, 409);
  return json(result, 422);
}
