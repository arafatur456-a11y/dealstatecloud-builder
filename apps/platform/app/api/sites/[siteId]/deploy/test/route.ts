/** POST: signs in with the saved settings and checks the folder can be written; nothing is published. */
import type { NextRequest } from 'next/server';
import { json, ownedSite } from '../../../../../../lib/api';
import { getDb } from '../../../../../../lib/db/index';
import { testDeploy } from '../../../../../../lib/publish';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'deploy-test', max: 30, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  return json(await testDeploy(getDb(), siteId));
}
