/**
 * Web server settings written next to the pages, per host:
 *   apache: .htaccess files for Apache / LiteSpeed (Hostinger, any cPanel host)
 *   vercel: vercel.json (static files, plus the bridge as a function on the vercel-php runtime)
 * Both give the same behaviour: /wp-json/livix-saas/v1/* reaches the bridge, nothing else in erp-bridge/ is
 * served, fingerprinted assets are cached for a year, pages are revalidated, unknown addresses get the 404
 * page of their language, and /en/about gains its trailing slash.
 */
import { createHash } from 'node:crypto';
import { HTACCESS_RULES, type BridgeHost } from '@dsb/bridge';
import type { Language } from '@dsb/schema';

export type Host = BridgeHost;

export interface HostFile {
  path: string;
  content: string;
}

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
/**
 * Content-Security-Policy for the exported pages. Scripts run only from the site itself plus the exact inline
 * scripts the pages carry (by hash, collected from the export); the only third party is the OpenStreetMap
 * frame a visitor asks for. style-src keeps 'unsafe-inline' for style attributes (animation delays, bar widths).
 */
export function contentSecurityPolicy(inlineScriptHashes: string[], imageOrigins: string[] = []): string {
  const hashes = [...new Set(inlineScriptHashes)].sort().map((hash) => `'sha256-${hash}'`);
  return [
    "default-src 'self'",
    `script-src 'self'${hashes.length ? ` ${hashes.join(' ')}` : ''}`,
    "style-src 'self' 'unsafe-inline'",
    // https: covers the photos and the view counter; an origin on http is a local run's.
    ["img-src 'self' data: blob: https:", ...imageOrigins].join(' '),
    "font-src 'self' data:",
    "connect-src 'self'",
    'frame-src https://www.openstreetmap.org',
    "frame-ancestors 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
}

/** sha256 (base64) of every executable inline <script> in the pages; data blocks (JSON, JSON-LD) do not run. */
export function inlineScriptHashes(pages: { path: string; content: string | Buffer }[]): string[] {
  const hashes = new Set<string>();
  for (const page of pages) {
    if (!page.path.endsWith('.html')) continue;
    const html = page.content.toString();
    for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
      const attributes = match[1] ?? '';
      if (/\ssrc=/i.test(attributes)) continue;
      const type = /\stype=["']?([^"'\s>]+)/i.exec(attributes)?.[1]?.toLowerCase();
      if (type && type !== 'module' && !type.includes('javascript')) continue;
      hashes.add(createHash('sha256').update(match[2]!, 'utf8').digest('base64'));
    }
  }
  return [...hashes];
}

export const ASSET_CACHE = 'public, max-age=31536000, immutable';
export const MEDIA_CACHE = 'public, max-age=604800';
export const PAGE_CACHE = 'public, max-age=0, must-revalidate';

/** The vercel-php version: 0.7.x runs PHP 8.3, the newest version the bridge tests run on in CI. */
export const VERCEL_PHP_RUNTIME = 'vercel-php@0.7.4';

function securityHeaders(csp: string): Record<string, string> {
  return { ...SECURITY_HEADERS, 'Content-Security-Policy': csp };
}

/** A page folder renamed in the dashboard: its old addresses lead to the new ones. */
export interface FolderRedirect {
  from: string;
  to: string;
}

function htaccess(languages: Language[], csp: string, redirects: FolderRedirect[]): HostFile[] {
  const headers = Object.entries(securityHeaders(csp))
    .map(([name, value]) => `  Header always set ${name} "${value}"`)
    .join('\n');
  const root = [
    '# Written by DealState: pages, the ERP bridge and caching for Apache / LiteSpeed (Hostinger, cPanel).',
    'Options -Indexes',
    'DirectoryIndex index.html index.php',
    'ErrorDocument 404 /404.html',
    '',
    HTACCESS_RULES,
    '',
    '<IfModule mod_rewrite.c>',
    '  # Hidden files (.htaccess, .git, ...) are never served; .well-known stays open for SSL certificates.',
    '  RewriteRule (^|/)\\.(?!well-known/) - [F]',
    "  # Only erp-bridge/index.php may be requested. The folder's own .htaccess says the same with Require; this",
    '  # rewrite also holds on servers that read only the rewrite rules of .htaccess files (OpenLiteSpeed).',
    '  RewriteRule ^erp-bridge/(?!index\\.php$) - [F]',
    ...redirects.map(({ from, to }) => `  RewriteRule ^(${languages.join('|')})/${from}(/.*)?$ /$1/${to}$2 [R=301,L]`),
    '</IfModule>',
    '',
    '<IfModule mod_headers.c>',
    headers,
    '  <FilesMatch "\\.html$">',
    `    Header set Cache-Control "${PAGE_CACHE}"`,
    '  </FilesMatch>',
    '</IfModule>',
    '',
    '<IfModule mod_deflate.c>',
    '  AddOutputFilterByType DEFLATE text/html text/css text/javascript application/javascript application/json image/svg+xml application/xml text/plain',
    '</IfModule>',
    '',
  ].join('\n');
  const cache = (value: string) =>
    ['<IfModule mod_headers.c>', `  Header set Cache-Control "${value}"`, '</IfModule>', ''].join('\n');
  return [
    { path: '.htaccess', content: root },
    { path: 'assets/.htaccess', content: cache(ASSET_CACHE) },
    { path: 'media/.htaccess', content: cache(MEDIA_CACHE) },
    ...languages.map((lang) => ({ path: `${lang}/.htaccess`, content: `ErrorDocument 404 /${lang}/404.html\n` })),
  ];
}

export interface VercelRoute {
  src?: string;
  dest?: string;
  status?: number;
  headers?: Record<string, string>;
  continue?: boolean;
  handle?: string;
}

export interface VercelConfig {
  $schema: string;
  functions: Record<string, { runtime: string; maxDuration: number; excludeFiles: string }>;
  crons: { path: string; schedule: string }[];
  routes: VercelRoute[];
}

export function vercelConfig(
  languages: Language[],
  csp = contentSecurityPolicy([]),
  redirects: FolderRedirect[] = [],
): VercelConfig {
  const langs = languages.join('|');
  return {
    $schema: 'https://openapi.vercel.sh/vercel.json',
    functions: {
      'api/erp-bridge.php': {
        runtime: VERCEL_PHP_RUNTIME,
        // Enough for one push (15 s limit) while the visitor waits; the bridge keeps its own budget lower.
        maxDuration: 30,
        // The function needs the bridge only, not the pages and media.
        excludeFiles: `{${[...languages, 'assets', 'media', 'node_modules'].join(',')}}/**`,
      },
    },
    // Retries queued leads once a day (the most a Hobby plan allows; a Pro plan can run it hourly).
    crons: [{ path: '/wp-json/livix-saas/v1/flush', schedule: '17 3 * * *' }],
    routes: [
      { src: '^/wp-json/livix-saas/v1/?(.*)$', dest: '/api/erp-bridge.php?route=$1' },
      { src: '^/erp-bridge/index\\.php$', dest: '/api/erp-bridge.php' },
      // The bridge's code, config.php, forms.json and the function source are never served as files.
      { src: '^/(erp-bridge|api)(/.*)?$', status: 404, dest: '/404.html' },
      ...redirects.map(({ from, to }) => ({
        src: `^/(${langs})/${from}(/.*)?$`,
        status: 301,
        headers: { Location: `/$1/${to}$2` },
      })),
      { src: `^/((?:${langs})(?:/[^.]*[^/.])?)$`, status: 308, headers: { Location: '/$1/' } },
      { src: '^/assets/(.*)$', headers: { 'Cache-Control': ASSET_CACHE }, continue: true },
      { src: '^/media/(.*)$', headers: { 'Cache-Control': MEDIA_CACHE }, continue: true },
      { src: '^/(.*)$', headers: securityHeaders(csp), continue: true },
      { handle: 'filesystem' },
      ...languages.map((lang) => ({ src: `^/${lang}/.*$`, status: 404, dest: `/${lang}/404.html` })),
      { src: '^/.*$', status: 404, dest: '/404.html' },
    ],
  };
}

/** csp: contentSecurityPolicy(inlineScriptHashes(pages)) for the pages being exported. */
export function hostFiles(
  host: Host,
  languages: Language[],
  csp = contentSecurityPolicy([]),
  redirects: FolderRedirect[] = [],
): HostFile[] {
  if (host === 'apache') return htaccess(languages, csp, redirects);
  return [{ path: 'vercel.json', content: `${JSON.stringify(vercelConfig(languages, csp, redirects), null, 2)}\n` }];
}
