/** Messages to the owner's other systems when something happens on a site. One try each; the last result is shown. */
import { and, asc, eq } from 'drizzle-orm';
import { checkHost } from '../publish';
import { decryptSecret, encryptSecret, randomId } from '../crypto';
import type { Db } from '../db/index';
import { siteWebhooks } from '../db/schema';
import { signPush } from '../erp-sync';
import { WEBHOOK_EVENTS, type WebhookEvent } from './records';

const MAX_WEBHOOKS = 10;
const TIMEOUT_MS = 8_000;

export async function listWebhooks(db: Db, siteId: string) {
  const rows = await db
    .select()
    .from(siteWebhooks)
    .where(eq(siteWebhooks.siteId, siteId))
    .orderBy(asc(siteWebhooks.createdAt));
  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    events: row.events.split(',') as WebhookEvent[],
    active: row.active,
    lastStatus: row.lastStatus,
    lastError: row.lastError,
    lastAt: row.lastAt?.toISOString() ?? null,
  }));
}
export type WebhookView = Awaited<ReturnType<typeof listWebhooks>>[number];

export type WebhookResult =
  { ok: true; id: string; secret: string } | { ok: false; code: 'url' | 'events' | 'too-many' };

const allowPrivate = () => process.env.DSB_ALLOW_PRIVATE_HOSTS === '1';

/** Adds a webhook; its signing key is shown this once. */
export async function addWebhook(
  db: Db,
  siteId: string,
  input: { url?: unknown; events?: unknown },
): Promise<WebhookResult> {
  const url = String(input.url ?? '').trim();
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, code: 'url' };
  }
  const secure = parsed.protocol === 'https:' || (allowPrivate() && parsed.protocol === 'http:');
  if (!secure || parsed.username || parsed.password || url.length > 500) return { ok: false, code: 'url' };
  const events = (Array.isArray(input.events) ? input.events : []).filter((e): e is WebhookEvent =>
    (WEBHOOK_EVENTS as readonly unknown[]).includes(e),
  );
  if (!events.length) return { ok: false, code: 'events' };
  const existing = await db.select({ id: siteWebhooks.id }).from(siteWebhooks).where(eq(siteWebhooks.siteId, siteId));
  if (existing.length >= MAX_WEBHOOKS) return { ok: false, code: 'too-many' };
  const secret = randomId(32);
  const id = randomId();
  await db.insert(siteWebhooks).values({
    id,
    siteId,
    url: parsed.toString(),
    events: [...new Set(events)].join(','),
    secretEnc: encryptSecret(secret),
    active: true,
    createdAt: new Date(),
  });
  return { ok: true, id, secret };
}

const mine = (siteId: string, id: string) => and(eq(siteWebhooks.siteId, siteId), eq(siteWebhooks.id, id));
export const setWebhookActive = (db: Db, siteId: string, id: string, active: boolean) =>
  db.update(siteWebhooks).set({ active }).where(mine(siteId, id));
export const deleteWebhook = (db: Db, siteId: string, id: string) => db.delete(siteWebhooks).where(mine(siteId, id));

async function send(db: Db, hook: typeof siteWebhooks.$inferSelect, event: string, data: unknown) {
  const at = new Date();
  const body = JSON.stringify({ event, siteId: hook.siteId, at: at.toISOString(), data });
  const timestamp = String(Math.floor(at.getTime() / 1000));
  let status: number | null = null;
  let error: string | null = null;
  try {
    // Never the platform's own network, whatever the address says.
    await checkHost(new URL(hook.url).hostname);
    const response = await fetch(hook.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'DealState-Webhooks/1',
        'X-DealState-Event': event,
        'X-DealState-Timestamp': timestamp,
        'X-DealState-Signature': signPush(decryptSecret(hook.secretEnc), timestamp, body),
      },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = response.status;
    if (!response.ok) error = `HTTP ${status}`;
    await response.body?.cancel();
  } catch (e) {
    error = (e instanceof Error ? e.message : String(e)).slice(0, 250);
  }
  await db
    .update(siteWebhooks)
    .set({ lastStatus: status, lastError: error, lastAt: at })
    .where(eq(siteWebhooks.id, hook.id));
  return { ok: error === null, status, error };
}

/** Tells every active webhook that asked for this event. Never throws. */
export async function notify(db: Db, siteId: string, event: WebhookEvent, data: unknown): Promise<void> {
  try {
    const hooks = await db
      .select()
      .from(siteWebhooks)
      .where(and(eq(siteWebhooks.siteId, siteId), eq(siteWebhooks.active, true)));
    await Promise.all(hooks.filter((h) => h.events.split(',').includes(event)).map((h) => send(db, h, event, data)));
  } catch (error) {
    console.error('[webhooks]', error instanceof Error ? error.message : error);
  }
}

export async function testWebhook(db: Db, siteId: string, id: string) {
  const [hook] = await db.select().from(siteWebhooks).where(mine(siteId, id));
  return hook ? send(db, hook, 'test', { message: 'Hello from DealState Cloud' }) : null;
}
