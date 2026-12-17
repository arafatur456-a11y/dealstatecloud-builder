/**
 * The scheduled job: sends ERP changes that are due (retries after errors, sites connected since).
 * Vercel Cron calls it with "Authorization: Bearer <CRON_SECRET>"; on other hosts, any scheduler can.
 */
import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { json } from '../../../../lib/api';
import { getDb } from '../../../../lib/db/index';
import { flushOutbox, sitesWithDueChanges } from '../../../../lib/erp-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET ?? '';
  if (secret.length < 16) return false;
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return json({ error: 'unauthorized' }, 401);
  const db = getDb();
  const started = Date.now();
  const results: Record<string, string> = {};
  // Stays well inside a serverless function's time limit; the rest waits for the next run.
  for (const siteId of await sitesWithDueChanges(db, 50)) {
    if (Date.now() - started > 40_000) break;
    results[siteId] = (await flushOutbox(db, siteId).catch(() => ({ state: 'error' }))).state;
  }
  return json({ sites: results });
}
