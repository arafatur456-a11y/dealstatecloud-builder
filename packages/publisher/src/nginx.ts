/**
 * An nginx server block that gives an Apache-style export (host "apache") the behaviour its .htaccess files give
 * it on Apache / LiteSpeed: /wp-json/livix-saas/v1/* reaches the bridge through PHP-FPM, nothing else in
 * erp-bridge/ (code, config.php, forms.json, the queue) or any hidden file is served, assets are cached for a
 * year, pages are revalidated, unknown addresses get the 404 page of their language, /en/about gains its slash.
 *
 * nginx reads no .htaccess, so this file is the only protection there: keep it with the site and regenerate it
 * with each export (the Content-Security-Policy lists the hashes of that export's inline scripts).
 */
import type { Language } from '@dsb/schema';
import { ASSET_CACHE, MEDIA_CACHE, PAGE_CACHE, SECURITY_HEADERS } from './hosts';

export interface NginxOptions {
  languages: Language[];
  /** contentSecurityPolicy(inlineScriptHashes(files)) of the export. */
  csp: string;
  /** The folder the export was uploaded to. */
  root: string;
  serverName: string;
  /** listen directive value, e.g. "80" or "443 ssl" (certificates are the server's own business). */
  listen?: string;
  /** PHP-FPM address: "unix:/run/php/php8.3-fpm.sock" or "127.0.0.1:9000". */
  phpFpm: string;
  /** Where PHP-FPM sees the root, when it runs elsewhere (another container); defaults to root. */
  phpRoot?: string;
}

export function nginxConfig(options: NginxOptions): string {
  const { languages, csp, root, serverName, phpFpm } = options;
  const phpRoot = options.phpRoot ?? root;
  // add_header in a location replaces the server's, so every location repeats the security headers.
  const security = Object.entries({ ...SECURITY_HEADERS, 'Content-Security-Policy': csp })
    .map(([name, value]) => `    add_header ${name} "${value}" always;`)
    .join('\n');
  const cache = (value: string) => `    add_header Cache-Control "${value}" always;\n${security}`;
  const pageLocation = (prefix: string, notFound: string) => `
  location ${prefix} {
    error_page 404 ${notFound};
    try_files $uri $uri/ =404;
${cache(PAGE_CACHE)}
  }`;
  return `# Written by DealState for nginx + PHP-FPM: pages, the ERP bridge and caching (the .htaccess rules of the
# export, which nginx does not read). Regenerate it with every export: the Content-Security-Policy changes.
server {
  listen ${options.listen ?? '80'};
  server_name ${serverName};
  root ${root};
  index index.html;
  charset utf-8;
  server_tokens off;
  # Redirects keep the address the visitor used (/en/about → /en/about/).
  absolute_redirect off;

  gzip on;
  gzip_vary on;
  gzip_types text/css text/javascript application/javascript application/json image/svg+xml application/xml text/plain;

  # Hidden files (.htaccess, .git, ...) are never served; .well-known stays open for SSL certificates.
  location ~ /\\.(?!well-known/) {
    return 404;
  }

  # ERP bridge: the ERP calls the WordPress plugin addresses (/wp-json/livix-saas/v1/...).
  location ~ ^/wp-json/livix-saas/v1/?(.*)$ {
    rewrite ^/wp-json/livix-saas/v1/?(.*)$ /erp-bridge/index.php?route=$1 last;
  }
  location = /erp-bridge/index.php {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME ${phpRoot}/erp-bridge/index.php;
    fastcgi_param SCRIPT_NAME /erp-bridge/index.php;
    fastcgi_pass ${phpFpm};
    # A lead is answered at once and delivered after; one delivery may take up to 15 s.
    fastcgi_read_timeout 60s;
  }
  # Only index.php may be requested; config.php, forms.json, lib/ and storage/ are never served.
  location ^~ /erp-bridge/ {
    return 404;
  }

  location ^~ /assets/ {
${cache(ASSET_CACHE)}
  }
  location ^~ /media/ {
${cache(MEDIA_CACHE)}
  }
${languages.map((lang) => pageLocation(`/${lang}/`, `/${lang}/404.html`)).join('\n')}
${pageLocation('/', '/404.html')}
}
`;
}
