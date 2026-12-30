/** POST { templateId, revision }: gives the site another design of the same kind (lib/template-switch.ts). */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { getDb } from '../../../../../lib/db/index';
import { switchTemplate } from '../../../../../lib/template-switch';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const owned = await ownedSite(request, (await context.params).siteId, {
    write: true,
    limit: { name: 'design', max: 60, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1024);
  if (read.error) return read.error;
  const { templateId, revision } = read.body;
  if (typeof templateId !== 'string' || typeof revision !== 'number') return json({ error: 'bad-request' }, 400);
  const result = await switchTemplate(getDb(), owned.site, revision, templateId);
  return json(result, result.ok ? 200 : result.reason === 'conflict' ? 409 : 422);
}
