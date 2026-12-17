/**
 * Mock ERP: the two endpoints a published site depends on, with the checks the real ERP makes
 * (livix-crm-frontend: lib/site-registry.ts, lib/wordpress-push.ts, app/api/sync/wordpress/route.ts).
 *
 *   POST /api/sites/connect   {id, name, url, secret} → calls {url}/wp-json/livix-saas/v1/site/handshake
 *   POST /api/sync/wordpress  signed pushes: timestamp window, HMAC, single use, event rules; contacts and
 *                             deals stored as WordPress rows, properties as the ERP property store keeps them
 *
 * Differences on purpose: no ERP sign-in for connect, http:// and localhost sites are allowed, and the
 * state is in memory. Test controls: GET /__mock/state, POST /__mock/fail {status, times}, POST /__mock/reset,
 * POST /__mock/sites {id, secret} (register a site without the handshake).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export const SITE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;
const MAX_SKEW_SECONDS = 300;
const MAX_PUSH_EVENTS = 200;
const ERP_ID_BASE = 10_000_000;

export interface MockSite {
  id: string;
  name: string;
  url: string;
  secret: string;
  site_uid: string;
  plugin_version: string;
  client: string;
}

export interface PushRecord {
  at: string;
  status: number;
  code: string;
  site: string | null;
  events: { type: string; id: number; action: string; change?: string }[];
  plugin_version: string;
  client: string;
}

export interface MockState {
  sites: Map<string, MockSite>;
  /** site id → record id → record, as the ERP stores WordPress rows */
  contacts: Map<string, Map<number, Record<string, unknown>>>;
  deals: Map<string, Map<number, Record<string, unknown>>>;
  /** site id → property_id → property (lib/property-store.ts) */
  properties: Map<string, Map<number, StoredProperty>>;
  pushes: PushRecord[];
  nonces: Set<string>;
  failures: { status: number; code: string; times: number } | null;
}

export function emptyState(): MockState {
  return {
    sites: new Map(),
    contacts: new Map(),
    deals: new Map(),
    properties: new Map(),
    pushes: [],
    nonces: new Set(),
    failures: null,
  };
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage, limit = 1024 * 1024): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new HttpError(413, 'too_large', 'Request body too large.');
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function signatureMatches(secret: string, timestamp: string, body: string, supplied: string): boolean {
  const expected = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest();
  const given = Buffer.from(supplied.replace(/^sha256=/i, ''), 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function verifyPush(state: MockState, req: IncomingMessage, body: string): MockSite {
  const timestamp = String(req.headers['x-livix-timestamp'] ?? '');
  const signature = String(req.headers['x-livix-signature'] ?? '');
  if (!/^\d{9,11}$/.test(timestamp) || !/^sha256=[a-f0-9]{64}$/i.test(signature)) {
    throw new HttpError(401, 'unsigned', 'Missing or malformed signature headers.');
  }
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_SKEW_SECONDS) {
    throw new HttpError(401, 'stale', 'The request timestamp is too old or in the future (check the website clock).');
  }
  const named = String(req.headers['x-livix-site'] ?? '')
    .trim()
    .toLowerCase();
  const first = state.sites.get(named);
  const candidates = [...(first ? [first] : []), ...[...state.sites.values()].filter((s) => s !== first)];
  for (const site of candidates) {
    if (signatureMatches(site.secret, timestamp, body, signature)) {
      const nonce = signature.slice(7, 71).toLowerCase();
      if (state.nonces.has(nonce)) throw new HttpError(409, 'replay', 'This request was already received.');
      state.nonces.add(nonce);
      return site;
    }
  }
  throw new HttpError(401, 'bad_signature', 'The signature does not match any connected website’s internal key.');
}

type PushEvent = { type: string; id: number; action: string; change?: string; record?: Record<string, unknown> };

/** The ERP's parsePushEvents: invalid events are skipped, not refused. */
function parsePushEvents(payload: unknown): { events: PushEvent[]; pluginVersion: string; client: string } {
  const body = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  if (!Array.isArray(body.events)) throw new HttpError(422, 'invalid', 'events must be a list.');
  if (body.events.length > MAX_PUSH_EVENTS)
    throw new HttpError(413, 'too_many', `At most ${MAX_PUSH_EVENTS} events per request.`);
  const events: PushEvent[] = [];
  for (const raw of body.events) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = Number(item.id);
    if (!['contact', 'deal', 'property'].includes(String(item.type)) || !Number.isSafeInteger(id) || id <= 0) continue;
    if (item.action !== 'upsert' && item.action !== 'delete') continue;
    const record =
      item.record && typeof item.record === 'object' && !Array.isArray(item.record)
        ? (item.record as Record<string, unknown>)
        : undefined;
    if (
      item.action === 'upsert' &&
      (!record || Number(item.type === 'property' ? record.property_id : record.id) !== id)
    )
      continue;
    events.push({
      type: String(item.type),
      id,
      action: item.action,
      change: typeof item.change === 'string' ? item.change : undefined,
      record,
    });
  }
  return {
    events,
    pluginVersion: typeof body.plugin_version === 'string' ? body.plugin_version.slice(0, 20) : '',
    client: typeof body.client === 'string' ? body.client : '',
  };
}

export interface StoredProperty {
  property_id: number;
  property_title: string;
  price_sar: number;
  city: string;
  district: string;
  type: string;
  status: string;
  bedrooms: number;
  master_bedrooms: number;
  rooms: number;
  bathrooms: number;
  garage: number;
  driver_room: number;
  area_sqm: number;
  land_area_sqm: number;
  near_park?: boolean;
  features: string;
  url: string;
  updated_at: string;
}

const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const positive = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

/** The ERP's propertyFromPush (lib/property-store.ts): known fields only, anything else dropped. */
export function propertyFromPush(record: Record<string, unknown>): StoredProperty | null {
  const id = Number(record.property_id);
  if (!Number.isInteger(id) || id <= 0) return null;
  const url = text(record.url, 500);
  return {
    property_id: id,
    property_title: text(record.property_title),
    price_sar: positive(record.price_sar),
    city: text(record.city, 80),
    district: text(record.district, 80),
    type: text(record.type, 120),
    status: text(record.status, 120),
    bedrooms: Math.round(positive(record.bedrooms)),
    master_bedrooms: Math.round(positive(record.master_bedrooms)),
    rooms: Math.round(positive(record.rooms)),
    bathrooms: Math.round(positive(record.bathrooms)),
    garage: Math.round(positive(record.garage)),
    driver_room: Math.round(positive(record.driver_room)),
    area_sqm: positive(record.area_sqm),
    land_area_sqm: positive(record.land_area_sqm),
    ...(typeof record.near_park === 'boolean' ? { near_park: record.near_park } : {}),
    features: text(record.features, 1000),
    url: /^https?:\/\//i.test(url) ? url : '',
    updated_at: new Date().toISOString(),
  };
}

function store(map: Map<string, Map<number, Record<string, unknown>>>, site: string, record: Record<string, unknown>) {
  const id = Number(record.id);
  if (!Number.isSafeInteger(id) || id <= 0 || id >= ERP_ID_BASE) return false;
  if (!map.has(site)) map.set(site, new Map());
  map.get(site)!.set(id, { ...record, origin: 'wordpress' });
  return true;
}

async function handlePush(state: MockState, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readBody(req);
  const record: PushRecord = {
    at: new Date().toISOString(),
    status: 200,
    code: '',
    site: null,
    events: [],
    plugin_version: '',
    client: '',
  };
  state.pushes.push(record);
  try {
    if (state.failures && state.failures.times > 0) {
      state.failures.times -= 1;
      throw new HttpError(state.failures.status, state.failures.code, 'Simulated failure.');
    }
    const site = verifyPush(state, req, body);
    record.site = site.id;
    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch {
      throw new HttpError(422, 'invalid', 'The body is not valid JSON.');
    }
    const { events, pluginVersion, client } = parsePushEvents(payload);
    record.events = events.map(({ type, id, action, change }) => ({ type, id, action, change }));
    record.plugin_version = pluginVersion;
    record.client = client;
    let contacts = 0;
    let deals = 0;
    let properties = 0;
    if (!state.properties.has(site.id)) state.properties.set(site.id, new Map());
    const siteProperties = state.properties.get(site.id)!;
    for (const event of events) {
      if (event.type === 'property') {
        // As applyPush: deletes always apply; upserts keep only the known fields.
        if (event.action === 'delete') siteProperties.delete(event.id);
        else {
          const property = propertyFromPush(event.record!);
          if (property) {
            siteProperties.set(property.property_id, property);
            properties += 1;
          }
        }
        continue;
      }
      if (event.action !== 'upsert' || !event.record) continue;
      if (event.type === 'contact' && store(state.contacts, site.id, event.record)) contacts += 1;
      if (event.type === 'deal' && store(state.deals, site.id, event.record)) deals += 1;
    }
    json(res, 200, {
      success: true,
      site_id: site.id,
      at: record.at,
      events: events.length,
      contacts,
      deals,
      deleted: 0,
      plugin_version: pluginVersion,
      ...(properties ? { properties } : {}),
    });
  } catch (error) {
    const e = error instanceof HttpError ? error : new HttpError(503, 'error', 'The ERP could not apply the changes.');
    record.status = e.status;
    record.code = e.code;
    json(res, e.status, { success: false, code: e.code, message: e.message });
  }
}

/** The ERP's handshake(): no redirects, 10 s timeout, site_uid format, erp_site_id must match. */
async function handleConnect(state: MockState, req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const input = JSON.parse(await readBody(req, 64 * 1024)) as Record<string, unknown>;
    const id = String(input.id ?? '')
      .trim()
      .toLowerCase();
    const secret = String(input.secret ?? '');
    const url = String(input.url ?? '').replace(/\/+$/, '');
    if (!SITE_ID_PATTERN.test(id))
      throw new HttpError(422, 'invalid', 'Website ID: lowercase English letters, digits and - only (up to 32).');
    if (secret.length < 24) throw new HttpError(422, 'invalid', 'The internal key needs at least 24 characters.');
    if (!/^https?:\/\/[^\s/]+$/.test(url)) throw new HttpError(422, 'invalid', 'Invalid website URL.');
    let response: Response;
    try {
      response = await fetch(`${url}/wp-json/livix-saas/v1/site/handshake`, {
        method: 'POST',
        headers: { 'X-Internal-Secret': secret, Accept: 'application/json', 'User-Agent': 'LivixCRM/1.0 (mock)' },
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new HttpError(502, 'unreachable', 'Could not reach the website. Check the URL and that the website is up.');
    }
    if (response.status >= 300 && response.status < 400)
      throw new HttpError(422, 'redirect', 'The website redirects to another address. Enter its final URL.');
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (response.status === 404)
      throw new HttpError(422, 'no_plugin', 'The ProBro plugin was not found on this website.');
    if (!response.ok || !body || body.success === false) {
      throw new HttpError(
        422,
        'refused',
        typeof body?.message === 'string' ? body.message : 'The website refused the connection.',
      );
    }
    const site: MockSite = {
      id,
      name: String(input.name ?? body.name ?? '').slice(0, 60),
      url,
      secret,
      site_uid: String(body.site_uid ?? ''),
      plugin_version: String(body.plugin_version ?? '').slice(0, 20),
      client: String(body.client ?? ''),
    };
    if (!/^[a-f0-9-]{8,64}$/i.test(site.site_uid))
      throw new HttpError(502, 'invalid', 'Invalid response from the website.');
    if (String(body.erp_site_id ?? '') !== id)
      throw new HttpError(422, 'id_mismatch', `The website ID on the website is “${String(body.erp_site_id ?? '')}”.`);
    const existing = state.sites.get(id);
    if (existing && existing.site_uid !== site.site_uid)
      throw new HttpError(409, 'id_taken', 'This ID is used by another website.');
    const other = [...state.sites.values()].find((s) => s.site_uid === site.site_uid && s.id !== id);
    if (other) throw new HttpError(409, 'connected', `This website is already connected with the ID “${other.id}”.`);
    state.sites.set(id, site);
    // Same answer as app/api/sites/connect/route.ts.
    json(res, 201, {
      success: true,
      site: { id, name: site.name, host: new URL(url).host, verified_at: new Date().toISOString() },
    });
  } catch (error) {
    const e = error instanceof HttpError ? error : new HttpError(400, 'invalid', 'Invalid request.');
    json(res, e.status, { success: false, code: e.code, message: e.message });
  }
}

export function stateSnapshot(state: MockState) {
  const tables = (map: MockState['contacts']) =>
    Object.fromEntries([...map].map(([site, rows]) => [site, [...rows.values()]]));
  return {
    sites: [...state.sites.values()].map(({ secret: _secret, ...site }) => site),
    contacts: tables(state.contacts),
    deals: tables(state.deals),
    properties: Object.fromEntries([...state.properties].map(([site, rows]) => [site, [...rows.values()]])),
    pushes: state.pushes,
  };
}

export interface MockErp {
  url: string;
  state: MockState;
  server: Server;
  close(): Promise<void>;
}

export async function startMockErp(options: { port?: number; host?: string; log?: boolean } = {}): Promise<MockErp> {
  const state = emptyState();
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const route = `${req.method} ${path}`;
    if (options.log) console.log(`[mock-erp] ${route}`);
    const run = async () => {
      if (route === 'POST /api/sync/wordpress') return handlePush(state, req, res);
      if (route === 'POST /api/sites/connect') return handleConnect(state, req, res);
      if (route === 'GET /__mock/state') return json(res, 200, stateSnapshot(state));
      if (route === 'POST /__mock/fail') {
        const input = JSON.parse((await readBody(req)) || '{}') as { status?: number; times?: number; code?: string };
        state.failures = { status: input.status ?? 503, code: input.code ?? 'error', times: input.times ?? 1 };
        return json(res, 200, { success: true });
      }
      if (route === 'POST /__mock/sites') {
        const input = JSON.parse((await readBody(req)) || '{}') as { id?: string; secret?: string; name?: string };
        if (!SITE_ID_PATTERN.test(input.id ?? '') || (input.secret ?? '').length < 24)
          return json(res, 422, { success: false, code: 'invalid', message: 'id and secret (24+) needed.' });
        state.sites.set(input.id!, {
          id: input.id!,
          name: input.name ?? input.id!,
          url: 'http://registered.invalid',
          secret: input.secret!,
          site_uid: crypto.randomUUID(),
          plugin_version: '',
          client: '',
        });
        return json(res, 201, { success: true });
      }
      if (route === 'POST /__mock/reset') {
        Object.assign(state, emptyState());
        return json(res, 200, { success: true });
      }
      json(res, 404, { success: false, code: 'not_found', message: 'Not found.' });
    };
    run().catch((error: unknown) => json(res, 500, { success: false, message: String(error) }));
  });
  const host = options.host ?? '127.0.0.1';
  await new Promise<void>((resolve) => server.listen(options.port ?? 0, host, resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : options.port;
  return {
    url: `http://${host}:${port}`,
    state,
    server,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
