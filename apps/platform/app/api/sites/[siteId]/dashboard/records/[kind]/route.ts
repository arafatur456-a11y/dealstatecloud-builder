/** Enquiries, packages and invoices. POST adds one; PATCH { ids, status | delete } changes many enquiries. */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../../lib/api';
import { SAVE_LIMIT } from '../../../../../../../lib/content-api';
import { LEAD_STATUSES } from '../../../../../../../lib/dashboard/records';
import { changeLeads, saveInvoice, saveLead, savePackage } from '../../../../../../../lib/dashboard/store';
import { getDb } from '../../../../../../../lib/db/index';

export const runtime = 'nodejs';
type Context = { params: Promise<{ siteId: string; kind: string }> };
const SAVE = { leads: saveLead, packages: savePackage, invoices: saveInvoice } as const;

export async function POST(request: NextRequest, context: Context) {
  const { siteId, kind } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  if (!Object.hasOwn(SAVE, kind)) return json({ error: 'kind' }, 404);
  const read = await readJson(request, 50_000);
  if (read.error) return read.error;
  const saved = await SAVE[kind as keyof typeof SAVE](getDb(), siteId, null, read.body);
  return json(saved, saved.ok ? 201 : 422);
}

export async function PATCH(request: NextRequest, context: Context) {
  const { siteId, kind } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  const read = await readJson(request, 200_000);
  if (read.error) return read.error;
  const ids = (Array.isArray(read.body.ids) ? read.body.ids : []).map(String).slice(0, 2000);
  const { status } = read.body;
  const known = (LEAD_STATUSES as readonly unknown[]).includes(status);
  if (kind !== 'leads' || !ids.length || (!known && read.body.delete !== true)) return json({ error: 'change' }, 400);
  const changed = await changeLeads(getDb(), siteId, ids, known ? { status: String(status) } : 'delete');
  return json({ ok: true, changed });
}
