/** The copy of each enquiry for the owner's dashboard: signed, kept while the platform is away, never sent twice. */
import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startMockErp, type MockErp } from '@dsb/mock-erp';
import { eventually, freePort, startBridge, type RunningBridge } from './helpers';

interface Received {
  url: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}
let erp: MockErp;
let bridge: RunningBridge;
let platform: Server;
let answer = 503;
const received: Received[] = [];
const last = () => JSON.parse(received.at(-1)!.body) as { site_uid: string; leads: { id: number; lead: any }[] };

beforeAll(async () => {
  const port = await freePort();
  platform = createServer((request, response) => {
    let body = '';
    request.on('data', (part) => (body += part));
    request.on('end', () => {
      received.push({ url: request.url ?? '', headers: request.headers, body });
      response.writeHead(answer, { 'Content-Type': 'application/json' }).end('{}');
    });
  });
  await new Promise<void>((done) => platform.listen(port, '127.0.0.1', done));
  erp = await startMockErp();
  bridge = await startBridge(erp.url, { platformUrl: `http://127.0.0.1:${port}` });
});
afterAll(async () => {
  bridge?.stop();
  await erp?.close();
  platform?.close();
});

describe('enquiries for the dashboard', () => {
  it('waits while the platform is away, then sends everything, signed with the site key', async () => {
    const first = await bridge.lead({ name: 'Sara', phone: '0501234567' }, { form: 'brochure' });
    expect(first).toMatchObject({ status: 200, body: { success: true } });
    await eventually(() => received.length === 1);

    answer = 200;
    await bridge.lead({ name: 'Omar', phone: '0551112233' }, { form: 'brochure' });
    await eventually(() => received.length === 2);
    expect(last().leads.map((l) => l.lead.contact.name)).toEqual(['Sara', 'Omar']);
    expect(last().site_uid).toBe(bridge.config.siteUid);

    const { url, headers, body } = received.at(-1)!;
    expect(url).toBe('/api/public/leads');
    expect(headers['x-livix-site']).toBe('aurum');
    const signature = createHmac('sha256', bridge.config.secret).update(`${headers['x-livix-timestamp']}.${body}`);
    expect(String(headers['x-livix-signature'])).toContain(signature.digest('hex'));
    expect(body).not.toContain(bridge.config.secret);
  });

  it('sends an enquiry once', async () => {
    await bridge.lead({ name: 'Lina', phone: '0559998877' }, { form: 'brochure' });
    await eventually(() => received.length === 3);
    expect(last().leads.map((l) => l.lead.contact.name)).toEqual(['Lina']);
  });

  it('gives up on a copy the platform will never take, and still answers the visitor', async () => {
    answer = 422;
    expect((await bridge.lead({ name: 'Noor', phone: '0551239999' }, { form: 'brochure' })).status).toBe(200);
    await eventually(() => received.length === 4);
    answer = 200;
    await bridge.lead({ name: 'Huda', phone: '0551238888' }, { form: 'brochure' });
    await eventually(() => received.length === 5);
    expect(last().leads.map((l) => l.lead.contact.name)).toEqual(['Huda']);
  });
});
