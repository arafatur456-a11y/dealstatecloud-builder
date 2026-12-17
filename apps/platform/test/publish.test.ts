/**
 * Publishing end to end: deploy settings stored encrypted, a publish job uploads by FTP into a folder that
 * PHP serves like Apache (with the site's .htaccess rules), the platform connects the site to the mock ERP
 * by itself, and the bridge's health then says Connected. Then incremental uploads, pause/resume, key
 * rotation, the ZIP and its "Verify and connect".
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer as createNetServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { FtpSrv } from 'ftp-srv';
import { unzipSync } from 'fflate';
import type mysql from 'mysql2/promise';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startMockErp, type MockErp } from '@dsb/mock-erp';
import { registerUser } from '../lib/auth';
import { decryptSecret } from '../lib/crypto';
import { createDb, type Db } from '../lib/db/index';
import { migrate } from '../lib/db/migrate';
import { erpOutbox, publishJobs, siteDeploy, sites } from '../lib/db/schema';
import {
  checkSiteHealth,
  connectSite,
  exportZip,
  getDeploy,
  isPrivateAddress,
  publishStatus,
  runPublish,
  saveDeploy,
  startPublish,
  testDeploy,
  unfinishedJobs,
} from '../lib/publish';
import { createSite, onboardingSchema, siteForOwner } from '../lib/sites';

process.env.DSB_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
// The FTP server of these tests is on 127.0.0.1, which production refuses.
process.env.DSB_ALLOW_PRIVATE_HOSTS = '1';
const url = `${process.env.DSB_TEST_DATABASE_URL ?? 'mysql://dsb:dsb@127.0.0.1:3306/dsb_test'}_publish`;
const router = resolve(import.meta.dirname, '../../../packages/bridge-php/dev/router.php');

const answers = onboardingSchema.parse({
  category: 'developer',
  templateId: 'dev-skyline',
  nameEn: 'Noura Homes',
  nameAr: 'نورة هومز',
  phone: '0551234567',
  email: 'sales@noura.example',
  defaultLang: 'en',
});

async function freePort(): Promise<number> {
  return new Promise((done) => {
    const server = createNetServer();
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      server.close(() => done(port));
    });
  });
}

const quiet: any = { child: () => quiet, info() {}, debug() {}, trace() {}, warn() {}, error() {}, fatal() {} };

describe('publishing', () => {
  let db: Db;
  let pool: mysql.Pool;
  let erp: MockErp;
  let ftp: FtpSrv;
  let ftpPort: number;
  let php: ChildProcess;
  let base: string;
  let webroot: string;
  let siteId: string;
  let ownerId: number;

  beforeAll(async () => {
    ({ db, pool } = createDb(url));
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of [
      'publish_jobs',
      'site_deploy',
      'erp_outbox',
      'site_media',
      'sites',
      'sessions',
      'rate_limits',
      'users',
      'schema_migrations',
    ])
      await pool.query(`DROP TABLE IF EXISTS ${table}`);
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    await migrate(pool, join(import.meta.dirname, '..', 'migrations'));
    erp = await startMockErp();

    base = mkdtempSync(join(tmpdir(), 'dsb-publish-'));
    webroot = join(base, 'public_html');
    mkdirSync(webroot);
    ftpPort = await freePort();
    ftp = new FtpSrv({
      url: `ftp://127.0.0.1:${ftpPort}`,
      pasv_url: '127.0.0.1',
      pasv_min: 31000,
      anonymous: false,
      log: quiet,
    });
    ftp.on('login', ({ username, password }, accept, reject) =>
      username === 'noura' && password === 'ftp-pass-1' ? accept({ root: base }) : reject(new Error('Bad login')),
    );
    await ftp.listen();
    const sitePort = await freePort();
    process.env.DSB_TEST_SITE_URL = `http://127.0.0.1:${sitePort}`;
    php = spawn('php', ['-S', `127.0.0.1:${sitePort}`, '-t', webroot, router], { stdio: 'ignore' });
    for (let i = 0; i < 100; i += 1) {
      if (
        await fetch(process.env.DSB_TEST_SITE_URL).then(
          () => true,
          () => false,
        )
      )
        break;
      await new Promise((r) => setTimeout(r, 50));
    }

    const user = await registerUser(db, {
      name: 'Noura',
      email: 'noura@example.com',
      password: 'correct horse battery',
      lang: 'en',
    });
    if (!user.ok) throw new Error(user.error);
    ownerId = user.user.id;
    const created = await createSite(db, ownerId, answers);
    if (!created.ok) throw new Error('site');
    siteId = created.id;
  }, 30_000);

  afterAll(async () => {
    delete process.env.DSB_TEST_SITE_URL;
    php?.kill();
    await ftp?.close();
    await erp?.close();
    await pool?.end();
    if (base) rmSync(base, { recursive: true, force: true });
  });

  const site = async () => (await siteForOwner(db, siteId, ownerId))!;
  const ftpInput = (more: Record<string, unknown> = {}) => ({
    method: 'ftp',
    domain: 'https://noura.example',
    host: '127.0.0.1',
    port: ftpPort,
    user: 'noura',
    password: 'ftp-pass-1',
    secure: 'none',
    root: 'public_html',
    ...more,
  });
  const publish = async (
    options: Parameters<typeof startPublish>[2] = {},
    run: Parameters<typeof runPublish>[2] = {},
  ) => {
    const started = await startPublish(db, await site(), options);
    if (!started.ok) throw new Error(started.code);
    return (await runPublish(db, started.job.id, { erpUrl: erp.url, ...run }))!;
  };

  it('stores deploy settings with the password encrypted, and never shows it', async () => {
    expect(await saveDeploy(db, siteId, { ...ftpInput(), password: '' })).toEqual({
      ok: false,
      code: 'secret-required',
      fields: ['password'],
    });
    expect(await saveDeploy(db, siteId, ftpInput({ domain: 'http://x', port: 0 }))).toMatchObject({
      ok: false,
      code: 'invalid',
      fields: expect.arrayContaining(['domain', 'port']),
    });
    const saved = await saveDeploy(db, siteId, ftpInput());
    expect(saved.ok).toBe(true);
    const [row] = await db.select().from(siteDeploy).where(eq(siteDeploy.siteId, siteId));
    expect(JSON.stringify(row!.settings)).not.toContain('ftp-pass-1');
    expect(row!.secretEnc).not.toContain('ftp-pass-1');
    expect(JSON.parse(decryptSecret(row!.secretEnc!))).toEqual({ password: 'ftp-pass-1' });
    const view = await getDeploy(db, siteId);
    expect(JSON.stringify(view)).not.toContain('ftp-pass-1');
    expect(view).toMatchObject({
      method: 'ftp',
      stored: { password: true },
      settings: { host: '127.0.0.1', root: 'public_html' },
    });
    // An empty password keeps the stored one.
    expect((await saveDeploy(db, siteId, { ...ftpInput(), password: '' })).ok).toBe(true);
    expect(await testDeploy(db, siteId)).toMatchObject({ ok: true, root: '/public_html' });
  });

  it('refuses servers on private networks unless allowed (tests only)', async () => {
    expect(
      [
        '127.0.0.1',
        '10.0.0.5',
        '172.20.1.1',
        '192.168.1.1',
        '169.254.169.254',
        '::1',
        'fd00::1',
        '::ffff:127.0.0.1',
        // Loopback and metadata written as IPv4-mapped IPv6 in hex, and other special ranges.
        '::ffff:7f00:1',
        '0:0:0:0:0:ffff:a9fe:a9fe',
        '[::1]',
        'fe80::1%eth0',
        '0.0.0.0',
        '198.18.0.1',
        '224.0.0.1',
        '255.255.255.255',
        '64:ff9b::a00:1',
        'not-an-address',
      ].every(isPrivateAddress),
    ).toBe(true);
    expect(['8.8.8.8', '172.32.0.1', '2a00:1450::1', '100.128.0.1', '::ffff:808:808'].some(isPrivateAddress)).toBe(
      false,
    );
    process.env.DSB_ALLOW_PRIVATE_HOSTS = '';
    try {
      expect(await testDeploy(db, siteId)).toMatchObject({ ok: false, code: 'private-host' });
    } finally {
      process.env.DSB_ALLOW_PRIVATE_HOSTS = '1';
    }
  });

  it('reports a wrong password as such', async () => {
    await saveDeploy(db, siteId, ftpInput({ password: 'wrong' }));
    expect(await testDeploy(db, siteId)).toMatchObject({ ok: false, code: 'auth' });
    await saveDeploy(db, siteId, ftpInput());
  });

  it('publish → uploaded, connected to the ERP, health OK, listings sent — with no manual step', async () => {
    const before = await site();
    expect((await db.select().from(erpOutbox).where(eq(erpOutbox.siteId, siteId))).length).toBeGreaterThan(0);
    const job = await publish();
    expect(job).toMatchObject({ status: 'done', step: 'done', errorCode: null });
    expect(job.uploaded).toBeGreaterThan(50);
    expect(existsSync(join(webroot, 'en/index.html'))).toBe(true);
    expect(readFileSync(join(webroot, 'erp-bridge/config.php'), 'utf8')).toContain(decryptSecret(before.secretEnc));

    // The ERP has the site, with the bridge's site_uid, and every listing.
    const registered = erp.state.sites.get(before.erpSiteId);
    expect(registered).toMatchObject({
      id: before.erpSiteId,
      site_uid: before.siteUid,
      url: process.env.DSB_TEST_SITE_URL,
    });
    expect(await db.select().from(erpOutbox).where(eq(erpOutbox.siteId, siteId))).toEqual([]);
    expect(erp.state.properties.get(before.erpSiteId)?.size).toBeGreaterThan(0);

    const status = (await publishStatus(db, siteId))!;
    expect(status.site).toMatchObject({
      status: 'published',
      domain: 'https://noura.example',
      connection: 'connected',
      changed: false,
    });
    expect(status.site.health).toMatchObject({ status: 200, erp: true });
    expect(status.job).toMatchObject({ status: 'done' });
    expect(((await site()).config as { site: { domain: string } }).site.domain).toBe('https://noura.example');
  }, 60_000);

  it('publishes again with only what changed', async () => {
    const again = await publish();
    expect(again).toMatchObject({ status: 'done', uploaded: 0, removed: 0 });
    await db
      .update(sites)
      .set({ revision: (await site()).revision + 1 })
      .where(eq(sites.id, siteId));
    expect((await publishStatus(db, siteId))!.site.changed).toBe(true);
  }, 60_000);

  it('pauses when time runs out and the next run (or the cron) finishes it', async () => {
    const started = await startPublish(db, await site(), { full: true });
    if (!started.ok) throw new Error(started.code);
    const paused = (await runPublish(db, started.job.id, { erpUrl: erp.url, deadline: Date.now() - 1 }))!;
    expect(paused).toMatchObject({ status: 'paused', step: 'upload', uploaded: 0 });
    expect(await startPublish(db, await site())).toMatchObject({ ok: true });
    // The newer job replaced the paused one; finish that.
    const [latest] = await db.select().from(publishJobs).where(eq(publishJobs.status, 'queued'));
    expect(await unfinishedJobs(db)).toContain(latest!.id);
    const done = (await runPublish(db, latest!.id, { erpUrl: erp.url }))!;
    expect(done.status).toBe('done');
    expect((await db.select().from(publishJobs).where(eq(publishJobs.id, started.job.id)))[0]).toMatchObject({
      status: 'failed',
      errorCode: 'replaced',
    });
    // A job that is running cannot be started twice.
    const one = await startPublish(db, await site());
    expect(await startPublish(db, await site())).toEqual({ ok: false, code: 'busy' });
    if (one.ok) await runPublish(db, one.job.id, { erpUrl: erp.url });
  }, 60_000);

  it('rotates the ERP key: new key on the server and in the ERP, old one refused', async () => {
    const old = decryptSecret((await site()).secretEnc);
    const job = await publish({ rotateKey: true });
    expect([job.status, job.errorCode, job.error]).toEqual(['done', null, null]);
    const fresh = decryptSecret((await site()).secretEnc);
    expect(fresh).not.toBe(old);
    expect(readFileSync(join(webroot, 'erp-bridge/config.php'), 'utf8')).toContain(fresh);
    expect(erp.state.sites.get((await site()).erpSiteId)?.secret).toBe(fresh);
    const handshake = (secret: string) =>
      fetch(`${process.env.DSB_TEST_SITE_URL}/wp-json/livix-saas/v1/site/handshake`, {
        method: 'POST',
        headers: { 'X-Internal-Secret': secret },
      }).then((r) => r.status);
    expect(await handshake(old)).toBe(403);
    expect(await handshake(fresh)).toBe(200);
  }, 60_000);

  it('a failed connection says why: the bridge cannot be reached', async () => {
    const saved = process.env.DSB_TEST_SITE_URL;
    process.env.DSB_TEST_SITE_URL = `http://127.0.0.1:${await freePort()}`;
    try {
      const job = await publish();
      expect(job).toMatchObject({ status: 'failed', step: 'connect', errorCode: 'unreachable' });
      expect((await publishStatus(db, siteId))!.site.connection).toBe('unreachable');
    } finally {
      process.env.DSB_TEST_SITE_URL = saved;
    }
    expect(await checkSiteHealth(db, siteId, { erpUrl: erp.url })).toMatchObject({ connection: 'connected' });
  }, 60_000);

  it('without an ERP address the site is published and waits for it', async () => {
    const job = await publish({}, { erpUrl: null });
    expect(job.status).toBe('done');
    expect((await publishStatus(db, siteId))!.site.connection).toBe('no-erp');
  }, 60_000);

  it('ZIP: the export for Apache, then "Verify and connect" once it is uploaded', async () => {
    await saveDeploy(db, siteId, { method: 'zip', domain: 'https://noura.example' });
    expect(await startPublish(db, await site())).toEqual({ ok: false, code: 'zip' });
    const zip = await exportZip(db, await site(), 'https://noura.example');
    if (!zip.ok) throw new Error('zip');
    const files = unzipSync(zip.zip);
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['.htaccess', 'erp-bridge/config.php', 'en/index.html']));
    // The files from the ZIP are already on the server (the FTP publish above): connect.
    expect(await connectSite(db, siteId, { erpUrl: erp.url })).toEqual({ ok: true, connection: 'connected' });
  }, 60_000);
});
