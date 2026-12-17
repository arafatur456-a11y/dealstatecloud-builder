/** GET: where the site is published (no password, key or token, only whether one is stored). PUT: save it. */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { getDb } from '../../../../../lib/db/index';
import { getDeploy, saveDeploy } from '../../../../../lib/publish';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId);
  if (owned.error) return owned.error;
  return json({ deploy: await getDeploy(getDb(), siteId) });
}

export async function PUT(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'deploy-save', max: 120, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const read = await readJson(request, 64 * 1024);
  if (read.error) return read.error;
  const result = await saveDeploy(getDb(), siteId, read.body);
  return result.ok ? json({ deploy: result.view }) : json({ error: result.code, fields: result.fields }, 422);
}
