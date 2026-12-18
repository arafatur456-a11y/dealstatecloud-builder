/**
 * Lighthouse (mobile) on the WordPress theme's pages, on the test WordPress:
 *
 *   node scripts/lighthouse-theme.mjs [http://127.0.0.1:8090] --design dev-skyline [--min 90] [--out dir]
 *
 * Chooses the design, imports its demo content, and runs Lighthouse's mobile audit (performance,
 * accessibility, best practices, SEO) on the home page and one detail page (a project or a property) in both
 * languages. PHP's built-in server does not compress, while real hosts do (mod_deflate, LiteSpeed), so pages
 * are served through a small gzip proxy, as the platform's preview does. Lighthouse runs with `npx lighthouse@12`
 * (or LIGHTHOUSE_BIN) and Playwright's Chromium. Exits 1 if a score is below --min.
 */
import { chromium } from 'playwright';
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:8090').replace(/\/$/, '');
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const design = option('design') ?? 'dev-skyline';
const min = Number(option('min') ?? 90);
const out = option('out');
if (out) mkdirSync(out, { recursive: true });

const root = resolve(import.meta.dirname, '..');
const wp = (...a) => execFileSync(join(root, '.tmp/wordpress/wp'), a, { cwd: root, encoding: 'utf8' }).trim();
wp('theme', 'mod', 'set', 'dealstate_design', design);
wp('eval-file', 'wordpress/dealstate-theme/tests/content-roundtrip.php', design);
const pages = JSON.parse(
  wp('eval', 'echo wp_json_encode( array_column( DealState\\Theme::site()->pages(), "path", "key" ) );'),
);
const detail = pages.project ?? pages.property;

// The gzip proxy: same paths, text compressed, the WordPress address in bodies pointed at the proxy.
const upstream = new URL(base);
const proxy = http.createServer((req, res) => {
  const forward = http.request(
    {
      host: upstream.hostname,
      port: upstream.port,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: upstream.host, 'accept-encoding': 'identity' },
    },
    (answer) => {
      const chunks = [];
      answer.on('data', (c) => chunks.push(c));
      answer.on('end', () => {
        let body = Buffer.concat(chunks);
        const headers = { ...answer.headers };
        const type = String(headers['content-type'] ?? '');
        if (headers.location) headers.location = String(headers.location).replace(base, origin);
        if (/text\/|javascript|json|svg|xml/.test(type)) {
          body = Buffer.from(body.toString('utf8').replaceAll(base, origin));
          body = gzipSync(body);
          headers['content-encoding'] = 'gzip';
        }
        if (/\/wp-content\//.test(req.url ?? '')) headers['cache-control'] = 'public, max-age=31536000';
        headers['content-length'] = String(body.length);
        delete headers['transfer-encoding'];
        res.writeHead(answer.statusCode ?? 502, headers);
        res.end(body);
      });
    },
  );
  forward.on('error', () => {
    res.writeHead(502);
    res.end();
  });
  req.pipe(forward);
});
await new Promise((r) => proxy.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${proxy.address().port}`;

const chrome = chromium.executablePath();
const categories = ['performance', 'accessibility', 'best-practices', 'seo'];
const failures = [];
for (const lang of ['en', 'ar']) {
  for (const path of ['', detail]) {
    const url = `${origin}/${lang}/${path ? `${path}/` : ''}`;
    const report = join(out ?? root, `.lighthouse-${design}-${lang}-${path ? 'detail' : 'home'}.json`);
    const command = process.env.LIGHTHOUSE_BIN ? [process.env.LIGHTHOUSE_BIN] : ['npx', '--yes', 'lighthouse@12'];
    // Asynchronous: the proxy runs in this process and must answer while Lighthouse loads the page.
    const run = await new Promise((done) =>
      execFile(
        command[0],
        [
          ...command.slice(1),
          url,
          '--quiet',
          `--only-categories=${categories.join(',')}`,
          '--output=json',
          `--output-path=${report}`,
          `--chrome-path=${chrome}`,
          '--chrome-flags=--headless=new --no-sandbox',
        ],
        { encoding: 'utf8', env: { ...process.env, CHROME_PATH: chrome }, maxBuffer: 64 * 1024 * 1024 },
        (error, _stdout, stderr) => done({ status: error ? 1 : 0, stderr: String(stderr) }),
      ),
    );
    if (run.status !== 0) {
      failures.push(`${url}: lighthouse failed: ${run.stderr.slice(-500)}`);
      continue;
    }
    const result = JSON.parse(readFileSync(report, 'utf8'));
    const scores = Object.fromEntries(categories.map((c) => [c, Math.round((result.categories[c]?.score ?? 0) * 100)]));
    const low = categories.filter((c) => scores[c] < min);
    const line = categories.map((c) => `${c} ${scores[c]}`).join(', ');
    console.log(`${low.length ? '✗' : '✓'} ${design} /${lang}/${path ? `${path}/` : ''}: ${line}`);
    if (low.length) {
      // What cost the most, for the report.
      const audits = Object.values(result.audits)
        .filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== 'informative')
        .slice(0, 8)
        .map((a) => `${a.id} (${a.displayValue ?? a.score})`);
      failures.push(`${design} /${lang}/${path}: ${line}; ${audits.join(', ')}`);
    }
    if (out)
      writeFileSync(join(out, `${design}-${lang}-${path ? 'detail' : 'home'}.scores.json`), JSON.stringify(scores));
  }
}
proxy.close();
if (failures.length) {
  console.error(`\n${failures.length} below ${min}:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
