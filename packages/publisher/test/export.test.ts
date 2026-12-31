import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newSecret, newSiteUid } from '@dsb/bridge';
import { startMockErp, type MockErp } from '@dsb/mock-erp';
import { loadTemplate, templatesRoot, type LoadedTemplate } from '@dsb/renderer';
import { createHash } from 'node:crypto';
import { assertSecretContained, ExportError } from '../src/export';
import {
  buildExport,
  erpConnectLink,
  connectToErp,
  inlineScriptHashes,
  zipFiles,
  viewSignature,
  type ExportOptions,
  type ExportResult,
  type Host,
} from '../src/index';
import { emulateVercel, type VercelEmulator } from './vercel-emulator';

const demoDir = join(templatesRoot(), 'dev-skyline', 'demo');
const demo = () => JSON.parse(readFileSync(join(demoDir, 'site.json'), 'utf8')) as { config: any; content: any };
const identity = { secret: newSecret(), siteUid: newSiteUid() };
let template: LoadedTemplate;

async function exportFor(host: Host, erpUrl = '', domain = 'https://aurum.example', more: Partial<ExportOptions> = {}) {
  const bundle = (more.bundle as ReturnType<typeof demo>) ?? demo();
  bundle.config.site.domain = domain;
  const result = await buildExport({
    template,
    mediaRoot: demoDir,
    host,
    identity,
    erpUrl,
    year: 2026,
    ...more,
    bundle,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result;
}

const fileText = (result: Extract<ExportResult, { ok: true }>, path: string) =>
  String(result.files.find((f) => f.path === path)?.content ?? '');

beforeAll(() => {
  template = loadTemplate('dev-skyline');
});

describe('what the owner’s dashboard needs', () => {
  const platform = { url: 'https://build.example/', siteId: 'site-1' };

  it('counts views with a signed picture on every page, and only when the platform is known', async () => {
    const without = await exportFor('apache');
    expect(without.files.some((f) => /\.html$/.test(f.path) && String(f.content).includes('/api/public/'))).toBe(false);
    expect(fileText(without, 'erp-bridge/config.php')).not.toContain('platform_url');

    const result = await exportFor('apache', '', undefined, { platform });
    const pages = result.files.filter((f) => /^(en|ar)\/.*index\.html$/.test(f.path));
    expect(pages.length).toBeGreaterThan(10);
    for (const { path, content } of pages) {
      const address = `/${path.replace(/index\.html$/, '')}`;
      expect(String(content), path).toContain(
        `https://build.example/api/public/views/site-1?p=${encodeURIComponent(address)}&amp;s=${viewSignature(identity.secret, address)}`,
      );
      expect(String(content)).not.toContain(identity.secret);
    }
    expect(fileText(result, 'erp-bridge/config.php')).toContain("'platform_url' => 'https://build.example'");
  }, 30_000);

  it.each(['apache', 'vercel'] as const)(
    '%s leads renamed folders from their old addresses',
    async (host) => {
      const bundle = demo();
      bundle.config.permalinks = { projects: 'communities' };
      const result = await exportFor(host, '', undefined, { bundle });
      expect(result.files.some((f) => f.path.startsWith('en/communities/'))).toBe(true);
      expect(result.files.some((f) => f.path.startsWith('en/projects/'))).toBe(false);
      const rules = fileText(result, host === 'apache' ? '.htaccess' : 'vercel.json');
      expect(rules).toContain('communities');
      expect(rules).toContain('projects');
    },
    30_000,
  );
});

describe('buildExport', () => {
  it('refuses a site that is not ready to publish (no address)', async () => {
    const result = await buildExport({
      bundle: demo(),
      template,
      mediaRoot: demoDir,
      host: 'apache',
      identity,
      erpUrl: '',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.map((p) => p.path)).toContain('site.domain');
  });

  it('apache: pages, bridge with its key, .htaccess per language, nothing for Vercel', async () => {
    const result = await exportFor('apache', 'https://erp.example');
    const paths = result.files.map((f) => f.path);
    expect(paths).toEqual(expect.arrayContaining(['.htaccess', 'ar/.htaccess', 'en/.htaccess', 'assets/.htaccess']));
    expect(paths).toEqual(expect.arrayContaining(['erp-bridge/index.php', 'erp-bridge/config.php', 'en/404.html']));
    expect(paths.some((p) => p === 'vercel.json' || p.startsWith('api/'))).toBe(false);
    expect(fileText(result, '.htaccess')).toContain(
      'RewriteRule ^wp-json/livix-saas/v1/?(.*)$ erp-bridge/index.php?route=$1',
    );
    expect(fileText(result, 'ar/.htaccess')).toBe('ErrorDocument 404 /ar/404.html\n');
    expect(fileText(result, 'erp-bridge/config.php')).toContain(`'secret' => '${identity.secret}'`);
    expect(result.env).toEqual({});
    expect(result.connect).toEqual({
      id: 'aurum-demo',
      name: 'أوروم للتطوير العقاري',
      url: 'https://aurum.example',
      secret: identity.secret,
    });
  }, 30_000);

  it('vercel: the key is in no file, only in the environment the deploy needs', async () => {
    const result = await exportFor('vercel', 'https://erp.example');
    for (const file of result.files) expect(String(file.content), file.path).not.toContain(identity.secret);
    expect(result.env).toEqual({ DSB_BRIDGE_SECRET: identity.secret });
    const vercel = JSON.parse(fileText(result, 'vercel.json'));
    expect(Object.keys(vercel.functions)).toEqual(['api/erp-bridge.php']);
    expect(result.files.some((f) => f.path === '.htaccess' || f.path === 'en/.htaccess')).toBe(false);
  }, 30_000);

  it('makes the same ZIP from the same site, and the ZIP holds every file', async () => {
    const result = await exportFor('apache');
    const a = zipFiles(result.files);
    const b = zipFiles([...result.files].reverse());
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
    const unzipped = unzipSync(a);
    expect(Object.keys(unzipped).sort()).toEqual(result.files.map((f) => f.path).sort());
    expect(new TextDecoder().decode(unzipped['.htaccess'])).toBe(fileText(result, '.htaccess'));
  }, 30_000);

  it('apache: the key is only in erp-bridge/config.php', async () => {
    const result = await exportFor('apache', 'https://erp.example');
    const holders = result.files.filter((f) => String(f.content).includes(identity.secret)).map((f) => f.path);
    expect(holders).toEqual(['erp-bridge/config.php']);
  }, 30_000);

  it('refuses to publish the key anywhere but the bridge config', () => {
    const files = [
      { path: 'erp-bridge/config.php', content: `<?php return ['secret' => 'k${'x'.repeat(40)}'];` },
      { path: 'en/index.html', content: `<p>k${'x'.repeat(40)}</p>` },
    ];
    expect(() => assertSecretContained(files, `k${'x'.repeat(40)}`)).toThrow(ExportError);
    expect(() => assertSecretContained(files.slice(0, 1), `k${'x'.repeat(40)}`)).not.toThrow();
  });

  it('sends a Content-Security-Policy that allows exactly the inline scripts the pages carry', async () => {
    for (const host of ['apache', 'vercel'] as const) {
      const result = await exportFor(host);
      const csp =
        host === 'apache'
          ? /Content-Security-Policy "([^"]+)"/.exec(fileText(result, '.htaccess'))![1]!
          : JSON.parse(fileText(result, 'vercel.json')).routes.find((r: any) => r.headers?.['Content-Security-Policy'])
              .headers['Content-Security-Policy'];
      const hashes = inlineScriptHashes(result.files);
      expect(hashes.length).toBeGreaterThanOrEqual(2); // the no-js switch and the root language redirect
      for (const hash of hashes) expect(csp).toContain(`'sha256-${hash}'`);
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain('frame-src https://www.openstreetmap.org');
      expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    }
  }, 60_000);

  it('hashes executable inline scripts only', () => {
    const page = {
      path: 'en/index.html',
      content:
        '<script>a()</script><script type="module">b()</script><script src="/x.js"></script>' +
        '<script type="application/ld+json">{}</script><script type="application/json" id="i">{}</script>',
    };
    const hash = (code: string) => createHash('sha256').update(code).digest('base64');
    expect(inlineScriptHashes([page]).sort()).toEqual([hash('a()'), hash('b()')].sort());
  });

  it('links to the ERP connect page with everything but the key', () => {
    const link = erpConnectLink('https://erp.example/', {
      id: 'aurum',
      name: 'Aurum',
      url: 'https://a.example',
      secret: 'x',
    });
    expect(link).toBe('https://erp.example/connect?site=aurum&name=Aurum&url=https%3A%2F%2Fa.example');
  });
});

describe('Vercel export, served like Vercel, end to end with the mock ERP', () => {
  let erp: MockErp;
  let site: VercelEmulator;
  let dir: string;

  beforeAll(async () => {
    erp = await startMockErp();
    const result = await exportFor('vercel', erp.url);
    dir = mkdtempSync(join(tmpdir(), 'dsb-export-'));
    for (const file of result.files) {
      mkdirSync(dirname(join(dir, file.path)), { recursive: true });
      writeFileSync(join(dir, file.path), file.content);
    }
    // /tmp of a function instance; kept apart per test run.
    const config = join(dir, 'erp-bridge', 'config.php');
    writeFileSync(config, readFileSync(config, 'utf8').replace("'/tmp/dsb-bridge'", `'${join(dir, '.tmp-storage')}'`));
    site = await emulateVercel(dir, result.env);
  }, 30_000);

  afterAll(async () => {
    await site?.close();
    await erp?.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const get = (path: string) => fetch(site.url + path, { redirect: 'manual' });

  it('serves pages with caching and security headers, and adds the trailing slash', async () => {
    const page = await get('/en/about/');
    expect(page.status).toBe(200);
    expect(page.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await page.text()).toContain('<html lang="en" dir="ltr"');
    const redirect = await get('/ar/about');
    expect([redirect.status, redirect.headers.get('location')]).toEqual([308, '/ar/about/']);
    const html = await (await get('/en/')).text();
    const css = /href="(\/assets\/css\/[^"]+)"/.exec(html)![1]!;
    expect((await get(css)).headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('answers unknown addresses with the 404 page of their language', async () => {
    const ar = await get('/ar/no-such-page/');
    expect(ar.status).toBe(404);
    expect(await ar.text()).toContain('الصفحة غير موجودة');
    const en = await get('/en/projects/missing/');
    expect(en.status).toBe(404);
    expect(await en.text()).toContain('Page not found');
  });

  it('never serves the bridge files or the function source', async () => {
    for (const path of [
      '/erp-bridge/config.php',
      '/erp-bridge/forms.json',
      '/erp-bridge/lib/push.php',
      '/api/erp-bridge.php',
    ]) {
      const response = await get(path);
      expect(response.status, path).toBe(404);
      expect(await response.text(), path).not.toContain('<?php');
    }
  });

  it('connects to the ERP and delivers a lead sent from the page', async () => {
    const health = await (await get('/wp-json/livix-saas/v1/health')).json();
    expect(health).toMatchObject({ success: true, configured: true, erp: true });

    // The test site has no public address, so the ERP is told where it really is.
    const result = await exportFor('vercel', erp.url);
    const connected = await connectToErp(erp.url, { ...result.connect, url: site.url });
    expect(connected).toMatchObject({ ok: true, status: 201 });

    const lead = await fetch(`${site.url}/erp-bridge/index.php?route=lead`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: site.url },
      body: JSON.stringify({
        form: 'contact',
        lang: 'ar',
        page: '/ar/contact/',
        fields: { name: 'زائر الاختبار', phone: '0507654321', consent: true },
        hp: '',
        elapsed_ms: 4000,
      }),
    });
    expect(await lead.json()).toEqual({ success: true, received: true });
    const contacts = [...(erp.state.contacts.get('aurum-demo')?.values() ?? [])];
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({ name: 'زائر الاختبار', phone: '+966507654321', source: 'website' });
  });
});
