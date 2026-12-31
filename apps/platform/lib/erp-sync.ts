/**
 * Delivers listing and unit changes to the ERP property store: POST {ERP}/api/sync/wordpress, signed with
 * the site's own key exactly as its bridge signs leads (HMAC-SHA256 of "<timestamp>.<body>").
 *
 * Changes wait in erp_outbox, one row per record (a newer change replaces an older one not yet sent), so
 * nothing is lost while the ERP is down or the site is not connected yet:
 *   2xx                       → the rows sent are removed (unless changed again meanwhile)
 *   401 (site not connected)  → kept, tried again in 10 minutes and right after the site connects (M8)
 *   409 (same request twice)  → kept, tried again 2 seconds later
 *   429, 5xx, network errors  → kept, tried again with growing pauses
 *   other 4xx                 → kept but marked failed; shown on the dashboard, sent again with "Send all again"
 */
import { createHmac } from 'node:crypto';
import { and, asc, eq, lte, sql } from 'drizzle-orm';
import type { SiteConfig, SiteContent } from '@dsb/schema';
import { decryptSecret } from './crypto';
import type { Db } from './db/index';
import { SAME_AGE, erpOutbox, sites, type ErpState } from './db/schema';
import { ERP_CLIENT, ERP_PLUGIN_VERSION, erpRecords, type ErpEvent } from './erp-records';
import { templateManifest } from './builder';

const BATCH = 200; // the ERP's limit per request
const TIMEOUT_MS = 15_000;
const BACKOFF_S = [60, 300, 900, 3600, 3 * 3600, 6 * 3600];
const NOT_CONNECTED_S = 600;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Records changes to send; inside the transaction that saves the content. */
export async function enqueue(tx: Db | Tx, siteId: string, events: ErpEvent[]): Promise<void> {
  const now = new Date();
  for (const event of events) {
    await tx
      .insert(erpOutbox)
      .values({
        siteId,
        kind: 'property',
        erpId: event.id,
        action: event.action,
        record: event.record,
        seq: 1,
        attempts: 0,
        nextAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          action: event.action,
          record: event.record,
          seq: sql`${erpOutbox.seq} + 1`,
          attempts: 0,
          nextAt: now,
          lastStatus: null,
          lastError: null,
          updatedAt: now,
        },
      });
  }
}

export function erpBaseUrl(): string | null {
  const url = (process.env.DSB_ERP_URL ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^\s]+$/.test(url) ? url : null;
}

export function signPush(secret: string, timestamp: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
}

export interface FlushResult {
  state: ErpState;
  sent: number;
  pending: number;
}

async function setState(db: Db, siteId: string, state: ErpState, error: string | null, synced = false) {
  await db
    .update(sites)
    .set({
      ...SAME_AGE,
      erpState: state,
      erpError: error?.slice(0, 255) ?? null,
      ...(synced ? { erpSyncedAt: new Date() } : {}),
    })
    .where(eq(sites.id, siteId));
}

const pendingCount = async (db: Db, siteId: string) =>
  Number(
    (
      await db
        .select({ n: sql<number>`COUNT(*)` })
        .from(erpOutbox)
        .where(eq(erpOutbox.siteId, siteId))
    )[0]?.n ?? 0,
  );

/** Sends what is due for one site, in batches, until done or the ERP answers with a problem. */
export async function flushOutbox(
  db: Db,
  siteId: string,
  options: { erpUrl?: string | null; fetch?: typeof fetch; force?: boolean } = {},
): Promise<FlushResult> {
  const erpUrl = options.erpUrl === undefined ? erpBaseUrl() : options.erpUrl;
  const doFetch = options.fetch ?? fetch;
  const [site] = await db
    .select({ erpSiteId: sites.erpSiteId, secretEnc: sites.secretEnc })
    .from(sites)
    .where(eq(sites.id, siteId));
  if (!site) return { state: 'failed', sent: 0, pending: 0 };
  if (!erpUrl) {
    await setState(db, siteId, 'no-erp', null);
    return { state: 'no-erp', sent: 0, pending: await pendingCount(db, siteId) };
  }
  const secret = decryptSecret(site.secretEnc);
  let sent = 0;
  for (;;) {
    const now = new Date();
    const rows = await db
      .select()
      .from(erpOutbox)
      .where(
        options.force
          ? eq(erpOutbox.siteId, siteId)
          : and(
              eq(erpOutbox.siteId, siteId),
              lte(erpOutbox.nextAt, now),
              sql`(${erpOutbox.lastStatus} IS NULL OR ${erpOutbox.lastStatus} < 400 OR ${erpOutbox.lastStatus} IN (401, 409, 429) OR ${erpOutbox.lastStatus} >= 500)`,
            ),
      )
      .orderBy(asc(erpOutbox.erpId))
      .limit(BATCH);
    if (!rows.length) break;
    const body = JSON.stringify({
      plugin_version: ERP_PLUGIN_VERSION,
      client: ERP_CLIENT,
      events: rows.map((row) => ({
        type: 'property',
        id: row.erpId,
        action: row.action,
        ...(row.action === 'upsert' ? { record: row.record } : {}),
      })),
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    let status = 0;
    let message = '';
    try {
      const res = await doFetch(`${erpUrl}/api/sync/wordpress`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Livix-Site': site.erpSiteId,
          'X-Livix-Timestamp': timestamp,
          'X-Livix-Signature': signPush(secret, timestamp, body),
          'User-Agent': ERP_CLIENT,
        },
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = res.status;
      const answer = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
      message = answer.message ?? answer.code ?? '';
    } catch (error) {
      message = error instanceof Error ? error.message : 'network error';
    }

    if (status >= 200 && status < 300) {
      for (const row of rows)
        await db
          .delete(erpOutbox)
          .where(
            and(
              eq(erpOutbox.siteId, siteId),
              eq(erpOutbox.kind, row.kind),
              eq(erpOutbox.erpId, row.erpId),
              eq(erpOutbox.seq, row.seq),
            ),
          );
      sent += rows.length;
      continue;
    }

    const attempts = rows[0]!.attempts + 1;
    const retryable = status === 0 || status === 409 || status === 429 || status >= 500;
    // 409: the ERP saw this exact request in the same second (sent twice quickly); a new timestamp fixes it.
    const waitS =
      status === 401
        ? NOT_CONNECTED_S
        : status === 409
          ? 2
          : retryable
            ? BACKOFF_S[Math.min(attempts - 1, BACKOFF_S.length - 1)]!
            : 0;
    const state: ErpState = status === 401 ? 'waiting' : retryable ? 'retrying' : 'failed';
    const ids = rows.map((r) => r.erpId);
    await db
      .update(erpOutbox)
      .set({
        attempts,
        nextAt: new Date(Date.now() + waitS * 1000),
        lastStatus: status || null,
        lastError: (message || `HTTP ${status}`).slice(0, 255),
      })
      .where(and(eq(erpOutbox.siteId, siteId), sql`${erpOutbox.erpId} IN (${sql.join(ids, sql`, `)})`));
    await setState(db, siteId, state, message || `HTTP ${status}`);
    return { state, sent, pending: await pendingCount(db, siteId) };
  }
  const pending = await pendingCount(db, siteId);
  if (pending === 0) await setState(db, siteId, 'synced', null, sent > 0);
  return { state: pending === 0 ? 'synced' : 'retrying', sent, pending };
}

/** Puts every current record in the outbox again (after connecting, or to repair the ERP's copy). */
export async function resyncAll(db: Db, siteId: string): Promise<number> {
  const [site] = await db
    .select({ config: sites.config, content: sites.content, templateId: sites.templateId })
    .from(sites)
    .where(eq(sites.id, siteId));
  if (!site) return 0;
  const records = erpRecords(
    site.config as SiteConfig,
    site.content as SiteContent,
    templateManifest(site.templateId).pages,
  );
  await enqueue(
    db,
    siteId,
    [...records].map(([id, record]) => ({ id, action: 'upsert', record })),
  );
  return records.size;
}

export interface SyncStatus {
  state: ErpState | null;
  syncedAt: string | null;
  error: string | null;
  pending: number;
  failed: number;
  erpConfigured: boolean;
}

export async function syncStatus(db: Db, siteId: string): Promise<SyncStatus> {
  const [site] = await db
    .select({ state: sites.erpState, syncedAt: sites.erpSyncedAt, error: sites.erpError })
    .from(sites)
    .where(eq(sites.id, siteId));
  const [counts] = await db
    .select({
      pending: sql<number>`COUNT(*)`,
      failed: sql<number>`COALESCE(SUM(${erpOutbox.lastStatus} >= 400 AND ${erpOutbox.lastStatus} < 500 AND ${erpOutbox.lastStatus} NOT IN (401, 409, 429)), 0)`,
    })
    .from(erpOutbox)
    .where(eq(erpOutbox.siteId, siteId));
  return {
    state: site?.state ?? null,
    syncedAt: site?.syncedAt?.toISOString() ?? null,
    error: site?.error ?? null,
    pending: Number(counts?.pending ?? 0),
    failed: Number(counts?.failed ?? 0),
    erpConfigured: erpBaseUrl() !== null,
  };
}

/** Sites with changes due now (for the scheduled job). */
export async function sitesWithDueChanges(db: Db, limit = 20): Promise<string[]> {
  const rows = await db
    .selectDistinct({ siteId: erpOutbox.siteId })
    .from(erpOutbox)
    .where(lte(erpOutbox.nextAt, new Date()))
    .limit(limit);
  return rows.map((r) => r.siteId);
}
