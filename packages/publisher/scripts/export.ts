/**
 * Builds a site's export folder and ZIP:
 *
 *   npm run export -- [template] --domain https://my-site.vercel.app [--host vercel|apache] [--erp https://erp…]
 *                     [--site path/to/site.json] [--site-id id] [--site-url http://127.0.0.1:8081]
 *
 * --nginx-root, --php-fpm: the folder and PHP-FPM address written into <export>.nginx.conf (apache exports).
 * --site-url: where the site answers when that is not its domain (local test servers); the pages keep the domain.
 * --host vercel (default while testing on Vercel) or apache (Hostinger / cPanel). Without --site, the template's
 * demo site is exported. The ERP key and site uid are kept in .dsb/sites/<site-id>.json and reused next time.
 * Writes out/export/<site-id>-<host>/ and out/export/<site-id>-<host>.zip.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { loadTemplate, templatesRoot } from '@dsb/renderer';
import { formatProblems } from '@dsb/schema';
import {
  buildExport,
  contentSecurityPolicy,
  erpConnectLink,
  inlineScriptHashes,
  nginxConfig,
  zipFiles,
  type Host,
} from '../src/index';
import { option, recordFor, repoRoot, saveRecord } from './identity';

const args = process.argv.slice(2);
const values = new Set(
  ['host', 'domain', 'erp', 'site', 'site-id', 'site-url', 'nginx-root', 'php-fpm'].map(
    (n) => args.indexOf(`--${n}`) + 1,
  ),
);
const templateId = args.find((a, i) => !a.startsWith('--') && !values.has(i)) ?? 'dev-skyline';
const host = (option(args, 'host') ?? 'vercel') as Host;
if (host !== 'vercel' && host !== 'apache') throw new Error('--host must be vercel or apache');

const template = loadTemplate(templateId);
const sitePath = option(args, 'site') ?? join(templatesRoot(), templateId, 'demo', 'site.json');
const bundle = JSON.parse(readFileSync(sitePath, 'utf8')) as {
  config: { site: { id: string; domain: string | null; languages: { enabled: ('en' | 'ar')[] } } };
};
const domain = (option(args, 'domain') ?? bundle.config.site.domain ?? '').replace(/\/+$/, '');
if (!/^https?:\/\/[^\s/]+$/.test(domain)) {
  console.error('Give the site address with --domain, e.g. --domain https://my-site.vercel.app');
  process.exit(1);
}
bundle.config.site.domain = domain;
const siteId = option(args, 'site-id') ?? bundle.config.site.id;
const erpUrl = (option(args, 'erp') ?? process.env.DSB_ERP_URL ?? '').replace(/\/+$/, '');

const record = recordFor(siteId, { domain, erpUrl, host });
const result = await buildExport({
  bundle,
  template,
  mediaRoot: dirname(sitePath),
  host,
  identity: record,
  erpUrl,
  siteUrl: option(args, 'site-url'),
});
if (!result.ok) {
  for (const line of formatProblems(result.problems, 'en')) console.error(`✗ ${line}`);
  process.exit(1);
}
const recordFile = saveRecord({ ...record, name: result.connect.name });

const outDir = join(repoRoot, 'out', 'export', `${siteId}-${host}`);
// Replace the previous export, but keep .vercel/ (the folder's link to its Vercel project).
mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(outDir))
  if (name !== '.vercel') rmSync(join(outDir, name), { recursive: true, force: true });
for (const file of result.files) {
  const target = join(outDir, file.path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, file.content);
}
const zipPath = `${outDir}.zip`;
writeFileSync(zipPath, zipFiles(result.files));
// For servers that read no .htaccess (nginx + PHP-FPM): the same rules as a server block, kept outside the site.
const nginxPath = `${outDir}.nginx.conf`;
if (host === 'apache')
  writeFileSync(
    nginxPath,
    nginxConfig({
      languages: bundle.config.site.languages.enabled,
      csp: contentSecurityPolicy(inlineScriptHashes(result.files)),
      root: option(args, 'nginx-root') ?? `/var/www/${new URL(domain).hostname}`,
      serverName: new URL(domain).hostname,
      phpFpm: option(args, 'php-fpm') ?? 'unix:/run/php/php-fpm.sock',
    }),
  );

// npm runs this inside packages/publisher; show paths from where the command was typed.
const rel = (path: string) => relative(process.env.INIT_CWD ?? process.cwd(), path) || '.';
console.log(`✓ ${result.files.length} files for ${host} in ${rel(outDir)}/ and ${rel(zipPath)}`);
if (host === 'apache') console.log(`  nginx instead of Apache/LiteSpeed: ${rel(nginxPath)} (check root and PHP-FPM)`);
if (result.missingMedia.length) console.warn(`! Missing media:\n  ${result.missingMedia.join('\n  ')}`);
console.log(`  Site id ${result.connect.id}, uid ${record.siteUid}; key kept in ${rel(recordFile)}`);
if (!erpUrl)
  console.warn('! No ERP address (--erp): leads are kept by the bridge until the site is exported with one.');

if (host === 'vercel') {
  console.log(`
Deploy to Vercel (the project name must give ${domain}):
  cd ${rel(outDir)}
  npx vercel link
  npx vercel env add DSB_BRIDGE_SECRET production     # paste the "secret" from ${rel(recordFile)}
  npx vercel deploy --prod`);
} else {
  console.log(`
Upload: extract ${rel(zipPath)} into public_html (hidden files included: .htaccess), with PHP 7.4 or later.`);
}
console.log(`
Then connect it to the ERP:
  npm run connect -- ${siteId}${erpUrl ? `\n  or open ${erpConnectLink(erpUrl, result.connect)} and paste the key` : ''}`);
