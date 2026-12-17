import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startMockErp, type MockErp } from '@dsb/mock-erp';
import { PLUGIN_COMPAT_VERSION, BRIDGE_VERSION } from '../src/index';
import { eventually, startBridge, type RunningBridge } from './helpers';

const NOOR_LEAD = {
  name: 'Sara Al-Qahtani',
  phone: '050 123 4567',
  email: 'Sara@Example.com',
  unit_type: 'th-a',
  consent: true,
};

let erp: MockErp;
let bridge: RunningBridge;

const contacts = () => [...(erp.state.contacts.get('aurum')?.values() ?? [])];
const deals = () => [...(erp.state.deals.get('aurum')?.values() ?? [])];
const health = async () => (await bridge.fetch('/erp-bridge/index.php?route=health')).body;
const connect = (secret = bridge.config.secret) =>
  fetch(`${erp.url}/api/sites/connect`, {
    method: 'POST',
    body: JSON.stringify({ id: 'aurum', name: 'Aurum', url: bridge.url, secret }),
  }).then(async (r) => ({ status: r.status, body: (await r.json()) as Record<string, any> }));

beforeAll(async () => {
  erp = await startMockErp();
  bridge = await startBridge(erp.url);
});

afterAll(async () => {
  bridge?.stop();
  await erp?.close();
});

describe('bridge ↔ ERP (PHP built-in server + mock ERP)', () => {
  it('reports its health before it is connected', async () => {
    const body = await health();
    expect(body).toMatchObject({
      success: true,
      configured: true,
      erp: true,
      storage: 'sqlite',
      plugin_version: PLUGIN_COMPAT_VERSION,
      client: `dsb-bridge/${BRIDGE_VERSION}`,
      connected_at: null,
      queue: { pending: 0, failed: 0, delivered: 0 },
    });
  });

  it('answers the WordPress namespace index through the /wp-json rewrite', async () => {
    const { status, body } = await bridge.fetch('/wp-json/livix-saas/v1');
    expect(status).toBe(200);
    expect(Object.keys(body.routes)).toContain('/livix-saas/v1/site/handshake');
  });

  it('never serves its config, form definitions, code or storage', async () => {
    for (const path of ['config.php', 'forms.json', 'lib/push.php', 'storage/', '.htaccess']) {
      const { status, body } = await bridge.fetch(`/erp-bridge/${path}`);
      expect(status, path).toBe(403);
      expect(JSON.stringify(body)).not.toContain(bridge.config.secret);
    }
    // Run directly (a server that ignores .htaccess and executes it), config.php prints nothing.
    const out = execFileSync('php', [join(bridge.dir, 'erp-bridge', 'config.php')], { encoding: 'utf8' });
    expect(out).toBe('');
  });

  it('refuses a wrong key at the handshake, like livix-saas', async () => {
    const { status, body } = await bridge.fetch('/wp-json/livix-saas/v1/site/handshake', {
      method: 'POST',
      headers: { 'X-Internal-Secret': 'x'.repeat(48) },
    });
    expect(status).toBe(403);
    expect(body).toMatchObject({ code: 'livix_wrong_secret', data: { status: 403 } });
    expect((await connect('y'.repeat(48))).status).toBe(422);
  });

  it('keeps a lead sent before the site is connected and delivers it once the ERP connects', async () => {
    const sent = await bridge.lead(NOOR_LEAD, { fields: { ...NOOR_LEAD, project: 'noor-heights', unit: 'T-01' } });
    expect(sent).toMatchObject({ status: 200, body: { success: true } });
    // The ERP does not know the site yet: 401, kept for retry.
    await eventually(() => erp.state.pushes.find((p) => p.code === 'bad_signature'));
    await eventually(async () => (await health()).queue.pending === 1);
    expect((await health()).last_push).toMatchObject({ ok: false, code: 'bad_signature' });

    const connected = await connect();
    expect(connected).toMatchObject({ status: 201, body: { success: true, site: { id: 'aurum' } } });
    expect(erp.state.sites.get('aurum')).toMatchObject({
      site_uid: bridge.config.siteUid,
      plugin_version: PLUGIN_COMPAT_VERSION,
    });

    const contact = await eventually(() => contacts()[0]);
    expect(contact).toMatchObject({
      name: 'Sara Al-Qahtani',
      phone: '+966501234567',
      email: 'sara@example.com',
      contact_type: 'individual',
      categories: ['buyer'],
      source: 'website',
      origin: 'wordpress',
    });
    expect(String(contact.tags).split(',')).toEqual(['website', 'register-interest', 'noor-heights']);
    // Demo site's default language is Arabic: the summary for the ERP team is in Arabic.
    expect(contact.internal_notes).toContain('المشروع: مرتفعات النور');
    expect(contact.internal_notes).toContain('الوحدة: T-01');
    expect(contact.internal_notes).toContain('الحملة: source=google, campaign=launch');
    expect(contact.internal_notes).toContain('/en/projects/noor-heights/');

    const deal = deals()[0]!;
    expect(deal).toMatchObject({
      id: contact.id,
      contact_id: contact.id,
      stage: 'interested',
      client_phone: '+966501234567',
    });
    expect(deal.title).toContain('مرتفعات النور · T-01');

    const push = erp.state.pushes.at(-1)!;
    expect(push).toMatchObject({
      status: 200,
      plugin_version: PLUGIN_COMPAT_VERSION,
      client: `dsb-bridge/${BRIDGE_VERSION}`,
    });
    expect(push.events.map((e) => `${e.type}:${e.action}:${e.change}`)).toEqual([
      'contact:upsert:create',
      'deal:upsert:create',
    ]);
    expect(await health()).toMatchObject({ queue: { pending: 0, delivered: 1 }, last_push: { ok: true } });
  });

  it('gives each lead a new id the ERP accepts (below 10,000,000, above the minute floor)', async () => {
    await bridge.lead({ name: 'Omar', phone: '+966551112233' }, { form: 'brochure' });
    await bridge.lead({ name: 'Lina', phone: '0559998877' }, { form: 'brochure' });
    const rows = await eventually(() => (contacts().length === 3 ? contacts() : null));
    const ids = rows.map((c) => Number(c.id)).sort((a, b) => a - b);
    const floor = Math.floor((Date.now() / 1000 - 1767225600) / 60);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBeGreaterThanOrEqual(floor - 5);
    expect(ids[2]).toBeLessThan(10_000_000);
  });

  it('reports field errors with the codes the site shows', async () => {
    const { status, body } = await bridge.lead({ name: '', phone: '12', email: 'nope', unit_type: 'penthouse' });
    expect(status).toBe(422);
    expect(body.errors).toEqual({
      name: 'required',
      phone: 'phone',
      email: 'email',
      unit_type: 'invalid',
      consent: 'consent',
    });
    expect((await bridge.lead(NOOR_LEAD, { form: 'unknown' })).body.errors).toEqual({ form: 'invalid' });
  });

  it('accepts Arabic digits and normalises Saudi numbers', async () => {
    const before = contacts().length;
    await bridge.lead({ name: 'نورة', phone: '٠٥٠٧٦٥٤٣٢١' }, { form: 'brochure', lang: 'ar' });
    const contact = await eventually(() => (contacts().length > before ? contacts().at(-1) : null));
    expect(contact!.phone).toBe('+966507654321');
    expect(contact!.internal_notes).toContain('لغة الزائر: العربية');
  });

  it('drops bot submissions silently (honeypot, too fast) and refuses other websites', async () => {
    const before = (await health()).queue;
    expect((await bridge.lead(NOOR_LEAD, { hp: 'http://spam.example' })).body.success).toBe(true);
    expect((await bridge.lead(NOOR_LEAD, { elapsed_ms: 300 })).body.success).toBe(true);
    expect((await health()).queue).toEqual(before);

    const foreign = await bridge.fetch('/erp-bridge/index.php?route=lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ form: 'brochure', fields: { name: 'x', phone: '0501234567' }, elapsed_ms: 5000 }),
    });
    expect(foreign.status).toBe(403);
  });

  it('answers the ERP sync pulls with empty lists, only with the key', async () => {
    expect((await bridge.fetch('/wp-json/livix-saas/v1/contacts')).status).toBe(401);
    const { status, body } = await bridge.fetch('/wp-json/livix-saas/v1/contacts?page=1', {
      headers: { 'X-Internal-Secret': bridge.config.secret },
    });
    expect(status).toBe(200);
    expect(body).toMatchObject({ success: true, contacts: [] });
  });

  it('rate-limits leads per visitor', async () => {
    let last = 0;
    for (let i = 0; i < 9; i += 1) last = (await bridge.lead({ name: '', phone: '' }, { form: 'brochure' })).status;
    expect(last).toBe(429);
  });
});

describe('delivery failures (own bridge, fresh rate limits)', () => {
  let busyErp: MockErp;
  let busy: RunningBridge;
  const connectTo = (target: MockErp, site: RunningBridge) =>
    fetch(`${target.url}/api/sites/connect`, {
      method: 'POST',
      body: JSON.stringify({ id: 'aurum', name: 'Aurum', url: site.url, secret: site.config.secret }),
    });

  beforeAll(async () => {
    busyErp = await startMockErp();
    busy = await startBridge(busyErp.url);
    await connectTo(busyErp, busy);
  });

  afterAll(async () => {
    busy?.stop();
    await busyErp?.close();
  });

  it('retries when the ERP is busy and marks a batch the ERP will never accept as failed', async () => {
    await fetch(`${busyErp.url}/__mock/fail`, { method: 'POST', body: JSON.stringify({ status: 503, times: 1 }) });
    await busy.lead({ name: 'Retry', phone: '0501111111' }, { form: 'brochure' });
    await eventually(
      async () => (await busy.fetch('/erp-bridge/index.php?route=health')).body.last_push?.code === 'error',
    );
    expect((await busy.fetch('/erp-bridge/index.php?route=health')).body.queue.pending).toBe(1);
    // A new handshake (the ERP re-checking the site) makes waiting leads due at once.
    await connectTo(busyErp, busy);
    await eventually(async () => (await busy.fetch('/erp-bridge/index.php?route=health')).body.queue.pending === 0);

    await fetch(`${busyErp.url}/__mock/fail`, {
      method: 'POST',
      body: JSON.stringify({ status: 422, code: 'invalid', times: 1 }),
    });
    await busy.lead({ name: 'Bad batch', phone: '0502222222' }, { form: 'brochure' });
    await eventually(async () => (await busy.fetch('/erp-bridge/index.php?route=health')).body.queue.failed === 1);
  });
});

describe('mock ERP parity', () => {
  it('refuses a replayed signature and a stale timestamp, like lib/wordpress-push.ts', async () => {
    const body = JSON.stringify({ plugin_version: '1.24.0', events: [] });
    const send = (timestamp: string) =>
      fetch(`${erp.url}/api/sync/wordpress`, {
        method: 'POST',
        headers: {
          'X-Livix-Site': 'aurum',
          'X-Livix-Timestamp': timestamp,
          'X-Livix-Signature':
            'sha256=' + createHmac('sha256', bridge.config.secret).update(`${timestamp}.${body}`).digest('hex'),
        },
        body,
      });
    const now = String(Math.floor(Date.now() / 1000));
    expect((await send(now)).status).toBe(200);
    expect((await send(now)).status).toBe(409);
    expect((await send(String(Number(now) - 600))).status).toBe(401);
  });
});

describe('JSON storage fallback', () => {
  it('runs the same lead flow without SQLite', async () => {
    const jsonErp = await startMockErp();
    const jsonBridge = await startBridge(jsonErp.url, { storage: 'json' });
    try {
      expect((await jsonBridge.fetch('/erp-bridge/index.php?route=health')).body.storage).toBe('json');
      await jsonBridge.fetch('/wp-json/livix-saas/v1'); // warm up
      await fetch(`${jsonErp.url}/api/sites/connect`, {
        method: 'POST',
        body: JSON.stringify({ id: 'aurum', name: 'Aurum', url: jsonBridge.url, secret: jsonBridge.config.secret }),
      });
      await jsonBridge.lead({ name: 'Json', phone: '0501231231' }, { form: 'brochure' });
      const contact = await eventually(() => [...(jsonErp.state.contacts.get('aurum')?.values() ?? [])][0]);
      expect(contact).toMatchObject({ name: 'Json', phone: '+966501231231' });
    } finally {
      jsonBridge.stop();
      await jsonErp.close();
    }
  });
});

describe('config.php', () => {
  it('round-trips quotes and backslashes in values', async () => {
    const { bridgeConfigPhp } = await import('../src/index');
    const php = bridgeConfigPhp({
      siteId: 'aurum',
      secret: 'a'.repeat(48),
      siteUid: '0f8e2b7c-1d2e-4f3a-9b8c-7d6e5f4a3b2c',
      name: "O'Neil \\ Sons ?> <?php",
      url: 'https://aurum.example',
      erpUrl: 'https://erp.example/',
    });
    const file = join(bridge.dir, 'cfg-test.php');
    writeFileSync(file, php);
    const out = execFileSync('php', ['-r', `define('DSB_BRIDGE', true); echo json_encode(require '${file}');`], {
      encoding: 'utf8',
    });
    expect(JSON.parse(out)).toMatchObject({ name: "O'Neil \\ Sons ?> <?php", erp_url: 'https://erp.example' });
  });
});

describe('Vercel (vercel-php runtime: one worker, api/erp-bridge.php as router, secret in the environment)', () => {
  let vErp: MockErp;
  let site: RunningBridge;
  const vContacts = () => [...(vErp.state.contacts.get('aurum')?.values() ?? [])];

  beforeAll(async () => {
    vErp = await startMockErp();
    site = await startBridge(vErp.url, {}, 'vercel');
  });

  afterAll(async () => {
    site?.stop();
    await vErp?.close();
  });

  it('keeps the key out of config.php and reads it from the environment', async () => {
    const { readFileSync } = await import('node:fs');
    const config = readFileSync(join(site.dir, 'erp-bridge', 'config.php'), 'utf8');
    expect(config).not.toContain(site.config.secret);
    expect(config).toContain("'secret' => (string) getenv('DSB_BRIDGE_SECRET'),");
    expect(config).toContain("'delivery' => 'before',");
    expect((await site.fetch('/api/erp-bridge.php?route=health')).body).toMatchObject({
      success: true,
      configured: true,
      storage: 'sqlite',
    });
  });

  it('answers on the original and on the rewritten address', async () => {
    const original = await site.fetch('/wp-json/livix-saas/v1/');
    const rewritten = await site.fetch('/api/erp-bridge.php?route=');
    expect(original.body.namespace).toBe('livix-saas/v1');
    expect(rewritten.body).toEqual(original.body);
  });

  it('delivers a lead before answering once connected, and queued ones at the next call', async () => {
    // Before the connection the ERP refuses the push; the lead is still received and kept.
    const early = await site.lead({ name: 'Early Visitor', phone: '0551112222', consent: true });
    expect(early.body).toEqual({ success: true, received: true });
    expect(vContacts()).toHaveLength(0);

    const started = Date.now();
    const connected = await fetch(`${vErp.url}/api/sites/connect`, {
      method: 'POST',
      body: JSON.stringify({ id: 'aurum', name: 'Aurum', url: site.url, secret: site.config.secret }),
    });
    expect(connected.status).toBe(201);
    // No waiting after the handshake: the ERP has a 10 s limit and Vercel would freeze the work anyway.
    expect(Date.now() - started).toBeLessThan(2000);

    // The handshake makes the queued lead due again; the next call (here the platform's health check) sends it.
    const checked = await site.fetch('/api/erp-bridge.php?route=health');
    expect(checked.body.queue).toMatchObject({ pending: 0, delivered: 1 });
    expect(vContacts().map((c) => c.name)).toEqual(['Early Visitor']);

    // Connected: the push happens inside the request, so the ERP has it when the visitor gets the answer.
    const lead = await site.lead({ name: 'Second Visitor', phone: '0553334444', consent: true });
    expect(lead.body).toEqual({ success: true, received: true });
    expect(vContacts().map((c) => c.name)).toEqual(['Early Visitor', 'Second Visitor']);
  });
});
