/**
 * Local preview: renders a template's demo site to out/<template> and serves it.
 *
 *   npm run preview -w @dsb/renderer -- [template] [--port 4173] [--no-serve] [--bridge]
 *
 * By default the server answers the lead endpoint with {success:true}, so forms can be tried without PHP.
 * With --bridge (needs php on PATH) the real erp-bridge/ is written next to the pages and served by PHP's
 * built-in server, a mock ERP is started, and the site is connected to it, so a form goes all the way
 * through to the ERP's push endpoint. See the mock's state at the printed /__mock/state address.
 */
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { createGzip } from 'node:zlib';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { bridgeFiles, bridgeRoot, newSecret, newSiteUid } from '@dsb/bridge';
import { startMockErp } from '@dsb/mock-erp';
import { formatProblems, validateSite } from '@dsb/schema';
import { loadTemplate, renderSite, templatesRoot, writeSite } from '../src/index';

const args = process.argv.slice(2);
const templateId = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) ?? 'dev-skyline';
const portIndex = args.indexOf('--port');
const port = portIndex >= 0 ? Number(args[portIndex + 1]) : 4173;
const serve = !args.includes('--no-serve');
const withBridge = args.includes('--bridge');

const template = loadTemplate(templateId);
const demoDir = join(templatesRoot(), templateId, 'demo');
const bundle = JSON.parse(readFileSync(join(demoDir, 'site.json'), 'utf8'));
const checked = validateSite(bundle, template.manifest, 'draft');
if (!checked.ok) {
  for (const line of formatProblems(checked.problems, 'en')) console.error(`✗ ${line}`);
  process.exit(1);
}

const outDir = resolve(process.env.DSB_OUT ?? join(templatesRoot(), '..', '..', 'out', templateId));
// Demo sites have no domain yet; serving them as localhost renders absolute canonical/hreflang links like a published site.
const site = checked.value;
if (!site.config.site.domain) site.config.site.domain = `http://localhost:${port}`;
const result = await renderSite({ ...site, template, mediaRoot: demoDir });
writeSite(result.files, outDir);
console.log(`Rendered ${result.files.length} files to ${outDir}`);
if (result.missingMedia.length) console.warn(`Missing media:\n  ${result.missingMedia.join('\n  ')}`);

async function freePort(): Promise<number> {
  return new Promise((done) => {
    const server = createNetServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => done(typeof address === 'object' && address ? address.port : 0));
    });
  });
}

/** Writes and serves the real bridge for this site, and connects it to a mock ERP. Returns PHP's port. */
async function startBridge(): Promise<number> {
  const erp = await startMockErp({ log: true });
  const phpPort = await freePort();
  const config = {
    siteId: site.config.site.id,
    secret: newSecret(),
    siteUid: newSiteUid(),
    name: site.config.brand.name.en ?? site.config.site.id,
    url: `http://localhost:${port}`,
    erpUrl: erp.url,
  };
  for (const file of bridgeFiles({ config, site: site.config, content: site.content })) {
    const target = join(outDir, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
  const php = spawn('php', ['-S', `127.0.0.1:${phpPort}`, '-t', outDir, join(bridgeRoot(), 'dev', 'router.php')], {
    stdio: 'inherit',
    env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4' },
  });
  php.on('error', (error) => {
    console.error(`Could not start php (${error.message}); run without --bridge.`);
    process.exit(1);
  });
  process.on('exit', () => php.kill());
  for (let i = 0; i < 100; i += 1) {
    if (
      await fetch(`http://127.0.0.1:${phpPort}/erp-bridge/index.php?route=health`).then(
        () => true,
        () => false,
      )
    )
      break;
    await new Promise((r) => setTimeout(r, 50));
  }
  // The mock calls the handshake on the site's public address, which this server proxies to PHP.
  const connect = (): Promise<Response> =>
    fetch(`${erp.url}/api/sites/connect`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: config.siteId, name: config.name, url: config.url, secret: config.secret }),
    });
  setTimeout(() => {
    connect().then(
      async (response) => console.log(`Bridge connected to mock ERP: ${response.status} ${await response.text()}`),
      (error: unknown) => console.error(`Bridge connect failed: ${String(error)}`),
    );
  }, 300);
  console.log(`Mock ERP: ${erp.url}  (state: ${erp.url}/__mock/state)`);
  return phpPort;
}

if (serve) {
  const phpPort = withBridge ? await startBridge() : 0;
  const types: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.pdf': 'application/pdf',
  };
  createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (phpPort && (url.pathname.startsWith('/erp-bridge/') || url.pathname.startsWith('/wp-json/'))) {
      const upstream = request(
        { host: '127.0.0.1', port: phpPort, path: req.url, method: req.method, headers: req.headers },
        (answer) => {
          res.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(res);
        },
      );
      upstream.on('error', () => res.writeHead(502).end());
      req.pipe(upstream);
      return;
    }
    if (url.pathname === '/erp-bridge/index.php') {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        console.log(`lead ${url.searchParams.get('route')}: ${body}`);
        res.writeHead(200, { 'content-type': 'application/json' }).end('{"success":true}');
      });
      return;
    }
    let file = join(outDir, normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, ''));
    if (!file.startsWith(outDir)) return void res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return void res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    // Compress text like the production server (mod_deflate on Hostinger) so Lighthouse numbers are realistic.
    const type = types[extname(file)] ?? 'application/octet-stream';
    const compress = /text|javascript|json|svg/.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding']));
    res.writeHead(200, {
      'content-type': type,
      ...(compress ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}),
    });
    const stream = createReadStream(file);
    if (compress) stream.pipe(createGzip()).pipe(res);
    else stream.pipe(res);
  }).listen(port, () => console.log(`Preview: http://localhost:${port}/`));
}
