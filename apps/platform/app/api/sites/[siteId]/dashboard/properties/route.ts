/**
 * GET ?id=…: one listing as stored, with every address in use (for a copy of it).
 * POST { ids, action, value? }: one change to many listings (feature, status, label, agent, delete).
 */
import type { SiteContent } from '@dsb/schema';
import { after, type NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../lib/api';
import { contentResponse, SAVE_LIMIT } from '../../../../../../lib/content-api';
import { bulkProperties, type BulkAction } from '../../../../../../lib/dashboard/content-ops';
import { notify } from '../../../../../../lib/dashboard/webhooks';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';

function actionOf(body: Record<string, unknown>): BulkAction | null {
  const { action, value } = body;
  if (action === 'delete') return { action };
  if (action === 'featured' && typeof value === 'boolean') return { action, value };
  if (typeof value !== 'string' || value.length > 80) return null;
  if (action === 'agent') return { action, value };
  if ((action === 'status' || action === 'label' || action === 'unlabel') && value) return { action, value };
  return null;
}

export async function GET(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId);
  if (owned.error) return owned.error;
  const { properties } = owned.site.content as SiteContent;
  const property = properties.find((p) => String(p.property_id) === request.nextUrl.searchParams.get('id'));
  return property ? json({ property, slugs: properties.map((p) => p.slug) }) : json({ error: 'not-found' }, 404);
}

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, 200_000);
  if (read.error) return read.error;
  const ids = Array.isArray(read.body.ids) ? read.body.ids.filter((id): id is number => Number.isInteger(id)) : [];
  const change = actionOf(read.body);
  if (!ids.length || ids.length > 5000 || !change) return json({ error: 'action' }, 400);
  const result = await bulkProperties(getDb(), owned.site, ids, change);
  if (result.ok)
    after(() =>
      notify(getDb(), siteId, change.action === 'delete' ? 'property.deleted' : 'property.updated', { ids, ...change }),
    );
  return contentResponse(siteId, result);
}
