import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { createServer as createNetServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FtpSrv } from 'ftp-srv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newSecret, newSiteUid } from '@dsb/bridge';
import { startMockErp, type MockErp } from '@dsb/mock-erp';
import { loadTemplate, templatesRoot, type LoadedTemplate } from '@dsb/renderer';
import {
  buildExport,
  checkHealth,
  connectToErp,
  DeployError,
  openFtp,
  openSftp,
  planDeploy,
  syncFiles,
  testFtp,
  testSftp,
  testVercel,
  vercelDeploy,
  vercelProject,
  type ExportFile,
  type Manifest,
} from '../src/index';
import { startSftp, type SftpTestServer } from './sftp-server';

const demoDir = join(templatesRoot(), 'dev-skyline', 'demo');
const router = resolve(__dirname, '../../bridge-php/dev/router.php');
const identity = { secret: newSecret(), siteUid: newSiteUid() };
let template: LoadedTemplate;

async function freePort(): Promise<number> {
  return new Promise((done) => {
    const server = createNetServer();
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      server.close(() => done(port));
    });
  });
}

async function apacheExport(domain: string, erpUrl: string, brand?: string) {
  const bundle = JSON.parse(readFileSync(join(demoDir, 'site.json'), 'utf8'));
  bundle.config.site.domain = 'https://aurum.example';
  if (brand) bundle.config.brand.name.en = brand;
  const result = await buildExport({
    bundle,
    template,
    mediaRoot: demoDir,
    host: 'apache',
    identity,
    erpUrl,
    siteUrl: domain,
    year: 2026,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result;
}

/** Serves a folder like Apache with the site's .htaccess (PHP's server with the bridge router). */
async function servePhp(dir: string, port: number): Promise<ChildProcess> {
  const php = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', dir, router], { stdio: 'ignore' });
  for (let i = 0; i < 100; i += 1) {
    if (
      await fetch(`http://127.0.0.1:${port}/`).then(
        () => true,
        () => false,
      )
    )
      break;
    await new Promise((r) => setTimeout(r, 50));
  }
  return php;
}

beforeAll(() => {
  template = loadTemplate('dev-skyline');
});

describe('planDeploy', () => {
  const files: ExportFile[] = [
    { path: '.htaccess', content: 'a' },
    { path: 'en/index.html', content: 'b' },
    { path: 'assets/x.css', content: 'c' },
    { path: 'en/.htaccess', content: 'd' },
  ];

  it('uploads everything the first time, assets first and the root .htaccess last', () => {
    const plan = planDeploy(files, null);
    expect(plan.upload.map((f) => f.path)).toEqual(['assets/x.css', 'en/index.html', 'en/.htaccess', '.htaccess']);
    expect(plan.remove).toEqual([]);
  });

  it('then only what changed, and removes what is gone', () => {
    const first = planDeploy(files, null).manifest;
    const plan = planDeploy(
      [...files.slice(0, 3), { path: 'en/about/index.html', content: 'e' }].map((f) =>
        f.path === 'assets/x.css' ? { ...f, content: 'changed' } : f,
      ),
      first,
    );
    expect(plan.upload.map((f) => f.path)).toEqual(['assets/x.css', 'en/about/index.html']);
    expect(plan.remove).toEqual(['en/.htaccess']);
    expect(plan.unchanged).toBe(2);
    expect(planDeploy(files, first, { full: true }).upload).toHaveLength(4);
  });

  it('refuses unsafe paths', async () => {
    const plan = planDeploy([{ path: '../etc/passwd', content: 'x' }], null);
    const remote = { put: async () => undefined, remove: async () => undefined, close: async () => undefined };
    await expect(syncFiles(remote, plan)).rejects.toThrow(/unsafe path/);
  });
});

const quiet: any = { child: () => quiet, info() {}, debug() {}, trace() {}, warn() {}, error() {}, fatal() {} };

describe('FTP: publish, connect to the ERP, health, then incremental', () => {
  let erp: MockErp;
  let ftp: FtpSrv;
  let ftpPort: number;
  let php: ChildProcess;
  let base: string;
  let site: string;
  let domain: string;
  const settings = () => ({
    host: '127.0.0.1',
    port: ftpPort,
    user: 'deploy',
    password: 'pw-123456',
    secure: 'none' as const,
    root: 'public_html',
  });

  beforeAll(async () => {
    erp = await startMockErp();
    base = mkdtempSync(join(tmpdir(), 'dsb-ftp-'));
    site = join(base, 'public_html');
    mkdirSync(site);
    ftpPort = await freePort();
    ftp = new FtpSrv({
      url: `ftp://127.0.0.1:${ftpPort}`,
      pasv_url: '127.0.0.1',
      pasv_min: 30000,
      anonymous: false,
      log: quiet,
    });
    ftp.on('login', ({ username, password }, accept, reject) =>
      username === 'deploy' && password === 'pw-123456' ? accept({ root: base }) : reject(new Error('Bad login')),
    );
    await ftp.listen();
    const port = await freePort();
    domain = `http://127.0.0.1:${port}`;
    php = await servePhp(site, port);
  }, 30_000);

  afterAll(async () => {
    php?.kill();
    await ftp?.close();
    await erp?.close();
    if (base) rmSync(base, { recursive: true, force: true });
  });

  it('tests the connection: wrong password, missing folder, then OK', async () => {
    await expect(testFtp({ ...settings(), password: 'nope' })).rejects.toMatchObject({ code: 'auth' });
    await expect(testFtp({ ...settings(), root: 'no-such-dir' })).rejects.toMatchObject({ code: 'folder' });
    const report = await testFtp(settings());
    expect(report.root).toBe('/public_html');
    expect(report.entries).toEqual([]);
    await expect(testFtp({ ...settings(), port: await freePort() })).rejects.toBeInstanceOf(DeployError);
  });

  let manifest: Manifest;

  it('uploads every file, the ERP connects through the bridge, and health says connected', async () => {
    const result = await apacheExport(domain, erp.url);
    const plan = planDeploy(result.files, null);
    const remote = await openFtp(settings());
    const progress: number[] = [];
    const sync = await syncFiles(remote, plan, { onProgress: (p) => void progress.push(p.done) });
    await remote.close();
    manifest = sync.manifest;
    expect(sync).toMatchObject({ complete: true, uploaded: result.files.length, removed: 0 });
    expect(progress.at(-1)).toBe(result.files.length);
    expect(readFileSync(join(site, 'erp-bridge/config.php'), 'utf8')).toContain(identity.secret);
    expect(existsSync(join(site, '.htaccess'))).toBe(true);

    const page = await fetch(`${domain}/en/`);
    expect(page.status).toBe(200);

    const connected = await connectToErp(erp.url, result.connect);
    expect(connected).toMatchObject({ ok: true, status: 201 });
    const health = await checkHealth(domain);
    expect(health).toMatchObject({ ok: true, erp: true, problem: undefined });
    expect(health.connectedAt).toBeTruthy();
  }, 60_000);

  it('uploads nothing when nothing changed, and only the changed pages after an edit', async () => {
    const same = planDeploy((await apacheExport(domain, erp.url)).files, manifest);
    expect(same.upload).toEqual([]);

    const edited = await apacheExport(domain, erp.url, 'Aurum Renamed');
    const plan = planDeploy(edited.files, { ...manifest, 'old/index.html': 'x' });
    writeFileSync(join(site, 'old.html'), 'not ours');
    mkdirSync(join(site, 'old'));
    writeFileSync(join(site, 'old/index.html'), 'stale');
    const remote = await openFtp(settings());
    const sync = await syncFiles(remote, plan, { previous: manifest });
    await remote.close();
    expect(sync.uploaded).toBeGreaterThan(0);
    expect(sync.uploaded).toBeLessThan(edited.files.length / 2);
    expect(sync.removed).toBe(1);
    expect(existsSync(join(site, 'old/index.html'))).toBe(false);
    expect(existsSync(join(site, 'old.html'))).toBe(true);
    expect(await (await fetch(`${domain}/en/`)).text()).toContain('Aurum Renamed');
    // The bridge's own storage survives a deploy, so the site stays connected.
    expect((await checkHealth(domain)).connectedAt).toBeTruthy();
  }, 60_000);

  it('stops at a deadline with a checkpoint, and the next run finishes the rest', async () => {
    const result = await apacheExport(domain, erp.url, 'Aurum Again');
    const plan = planDeploy(result.files, manifest, { full: true });
    let saved: Manifest | null = null;
    const remote = await openFtp(settings());
    let calls = 0;
    const first = await syncFiles(
      {
        ...remote,
        put: async (p, c) => {
          calls += 1;
          await remote.put(p, c);
        },
      },
      plan,
      { deadline: Date.now() - 1, onCheckpoint: (m) => void (saved = m), previous: manifest },
    );
    expect(first.complete).toBe(false);
    expect(calls).toBe(0);
    expect(saved).toEqual(manifest);
    const rest = planDeploy(result.files, saved);
    const second = await syncFiles(remote, rest, { previous: saved });
    await remote.close();
    expect(second.complete).toBe(true);
    expect(planDeploy(result.files, second.manifest).upload).toEqual([]);
  }, 60_000);
});

describe('SFTP', () => {
  let server: SftpTestServer;
  let root: string;
  const settings = (more = {}) => ({
    host: '127.0.0.1',
    port: server.port,
    user: 'deploy',
    password: 'pw-123456',
    root: 'site',
    ...more,
  });

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'dsb-sftp-'));
    mkdirSync(join(root, 'site'));
    server = await startSftp(root, 'deploy', 'pw-123456');
  });

  afterAll(async () => {
    await server?.close();
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it('reports the host key, refuses a wrong password and a changed host key', async () => {
    const report = await testSftp(settings());
    expect(report).toMatchObject({ ok: true, root: '/site', hostKey: server.hostKey });
    await expect(testSftp(settings({ password: 'nope' }))).rejects.toMatchObject({ code: 'auth' });
    await expect(testSftp(settings({ hostKey: 'SHA256:somethingelse' }))).rejects.toMatchObject({ code: 'hostkey' });
    await expect(testSftp(settings({ hostKey: server.hostKey, root: 'missing' }))).rejects.toMatchObject({
      code: 'folder',
    });
  });

  it('uploads into nested folders, replaces files and removes old ones', async () => {
    const files: ExportFile[] = [
      { path: 'en/about/index.html', content: 'one' },
      { path: 'assets/a.css', content: Buffer.from('css') },
      { path: '.htaccess', content: 'rules' },
    ];
    const remote = await openSftp(settings({ hostKey: server.hostKey }));
    const first = await syncFiles(remote, planDeploy(files, null));
    const changed = [{ ...files[0]!, content: 'two' }, files[1]!];
    const second = await syncFiles(remote, planDeploy(changed, first.manifest), { previous: first.manifest });
    await remote.close();
    expect(second).toMatchObject({ uploaded: 1, removed: 1 });
    expect(readFileSync(join(root, 'site/en/about/index.html'), 'utf8')).toBe('two');
    expect(existsSync(join(root, 'site/.htaccess'))).toBe(false);
  });
});

describe('Vercel API', () => {
  const calls: string[] = [];
  const blobs = new Map<string, Buffer>();
  let deployments = 0;
  let api: { url: string; close(): void };
  let env: Record<string, unknown> = {};

  const body = (req: IncomingMessage) =>
    new Promise<Buffer>((done) => {
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => done(Buffer.concat(chunks)));
    });

  beforeAll(async () => {
    const server = createServer(async (req, res) => {
      const url = new URL(req.url!, 'http://x');
      const send = (status: number, json: unknown) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(json));
      };
      calls.push(`${req.method} ${url.pathname}`);
      if (req.headers.authorization !== 'Bearer good-token') return send(403, { error: { message: 'Not authorized' } });
      const raw = await body(req);
      if (url.pathname === '/v2/user') return send(200, { user: { username: 'demo' } });
      if (url.pathname === '/v9/projects/aurum-site') return send(404, { error: { code: 'not_found' } });
      if (url.pathname === '/v11/projects') return send(200, { id: 'prj_1', name: JSON.parse(String(raw)).name });
      if (url.pathname === '/v9/projects/prj_1/domains')
        return send(200, { domains: [{ name: 'aurum-site.vercel.app', verified: true }] });
      if (url.pathname === '/v10/projects/prj_1/env') {
        env = JSON.parse(String(raw));
        return send(200, { created: env });
      }
      if (url.pathname === '/v2/files') {
        blobs.set(String(req.headers['x-vercel-digest']), raw);
        return send(200, {});
      }
      if (url.pathname === '/v13/deployments' && req.method === 'POST') {
        const input = JSON.parse(String(raw)) as { files: { sha: string }[] };
        const missing = [...new Set(input.files.map((f) => f.sha).filter((sha) => !blobs.has(sha)))];
        if (missing.length) return send(400, { error: { code: 'missing_files', missing } });
        deployments += 1;
        return send(200, {
          id: `dpl_${deployments}`,
          url: `aurum-site-${deployments}.vercel.app`,
          readyState: 'QUEUED',
        });
      }
      if (url.pathname.startsWith('/v13/deployments/')) return send(200, { readyState: 'READY' });
      send(404, { error: { message: `no route ${url.pathname}` } });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    api = { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
  });

  afterAll(() => api?.close());

  it('checks the token, creates the project, sets the secret, uploads only missing files', async () => {
    const settings = { token: 'good-token', project: 'aurum-site', apiUrl: api.url };
    await expect(testVercel({ ...settings, token: 'bad' })).rejects.toMatchObject({ code: 'auth' });
    await expect(testVercel({ ...settings, project: 'Bad Name' })).rejects.toMatchObject({ code: 'vercel' });
    expect(await testVercel(settings)).toEqual({ ok: true, exists: false, user: 'demo' });

    const project = await vercelProject(settings);
    expect(project).toEqual({
      id: 'prj_1',
      name: 'aurum-site',
      domain: 'https://aurum-site.vercel.app',
      created: true,
    });
    const files: ExportFile[] = [
      { path: 'en/index.html', content: 'page' },
      { path: 'ar/index.html', content: 'page' },
      { path: 'vercel.json', content: '{}' },
    ];
    const first = await vercelDeploy(settings, project, files, { DSB_BRIDGE_SECRET: 's3cret' }, { pollMs: 1 });
    expect(first).toEqual({ deploymentId: 'dpl_1', url: 'https://aurum-site-1.vercel.app', uploaded: 2 });
    expect(env).toMatchObject({ key: 'DSB_BRIDGE_SECRET', value: 's3cret', type: 'encrypted' });
    for (const blob of blobs.values()) expect(String(blob)).not.toContain('s3cret');
    const second = await vercelDeploy(
      settings,
      project,
      [...files, { path: 'en/about/index.html', content: 'new' }],
      {},
      { pollMs: 1 },
    );
    expect(second.uploaded).toBe(1);
  });
});

describe('checkHealth: a server that hands out the bridge config', () => {
  const answer = (configBody: string, configStatus = 200) =>
    (async (url: string | URL | Request) =>
      String(url).endsWith('/erp-bridge/config.php')
        ? new Response(configBody, { status: configStatus })
        : Response.json({ success: true, configured: true, connected_at: null })) as typeof fetch;

  it('flags config.php served as text as exposed (the key is public)', async () => {
    const health = await checkHealth('https://a.example', {
      fetch: answer("<?php\nreturn ['secret' => 'k'];"),
    });
    expect(health).toMatchObject({ ok: false, exposed: true });
  });

  it('is fine when config.php is refused or runs (PHP answers nothing)', async () => {
    for (const fetch of [answer('Forbidden', 403), answer('', 200), answer('Not found', 404)])
      expect(await checkHealth('https://a.example', { fetch })).toMatchObject({ ok: true });
  });
});
