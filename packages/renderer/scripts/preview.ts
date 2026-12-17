/**
 * Local preview: renders a template's demo site to out/<template> and serves it.
 *
 *   npm run preview -w @dsb/renderer -- [template] [--port 4173] [--no-serve]
 *
 * The server also answers the lead endpoint with {success:true}, so forms can be tried without the PHP bridge.
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createGzip } from 'node:zlib';
import { extname, join, normalize, resolve } from 'node:path';
import { formatProblems, validateSite } from '@dsb/schema';
import { loadTemplate, renderSite, templatesRoot, writeSite } from '../src/index';

const args = process.argv.slice(2);
const templateId = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) ?? 'dev-skyline';
const portIndex = args.indexOf('--port');
const port = portIndex >= 0 ? Number(args[portIndex + 1]) : 4173;
const serve = !args.includes('--no-serve');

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

if (serve) {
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
