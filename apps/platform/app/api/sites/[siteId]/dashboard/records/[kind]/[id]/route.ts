/** PUT saves one enquiry, package or invoice; DELETE removes it. */
import type { NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../../../../lib/api';
import { SAVE_LIMIT } from '../../../../../../../../lib/content-api';
import {
  changeLeads,
  deleteInvoice,
  deletePackage,
  saveInvoice,
  saveLead,
  savePackage,
} from '../../../../../../../../lib/dashboard/store';
import { getDb } from '../../../../../../../../lib/db/index';

export const runtime = 'nodejs';
type Context = { params: Promise<{ siteId: string; kind: string; id: string }> };
const SAVE = { leads: saveLead, packages: savePackage, invoices: saveInvoice } as const;

export async function PUT(request: NextRequest, context: Context) {
  const { siteId, kind, id } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  if (!Object.hasOwn(SAVE, kind)) return json({ error: 'kind' }, 404);
  const read = await readJson(request, 50_000);
  if (read.error) return read.error;
  const saved = await SAVE[kind as keyof typeof SAVE](getDb(), siteId, id, read.body);
  return json(saved, saved.ok ? 200 : saved.reason === 'not-found' ? 404 : 422);
}

export async function DELETE(request: NextRequest, context: Context) {
  const { siteId, kind, id } = await context.params;
  const owned = await ownedSite(request, siteId, { write: true, limit: SAVE_LIMIT });
  if (owned.error) return owned.error;
  if (kind === 'leads') await changeLeads(getDb(), siteId, [id], 'delete');
  else if (kind === 'packages') await deletePackage(getDb(), siteId, id);
  else if (kind === 'invoices') await deleteInvoice(getDb(), siteId, id);
  else return json({ error: 'kind' }, 404);
  return json({ ok: true });
}
