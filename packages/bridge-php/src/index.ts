/**
 * Writes the ERP bridge into a site export: the PHP files from ./php, plus two generated files:
 *   erp-bridge/config.php   site id, secret, ERP address (server-side only, never served)
 *   erp-bridge/forms.json   the site's lead forms, so the bridge validates exactly what the pages ask for
 * and the root .htaccess rule that maps the ERP's WordPress-style calls to the bridge.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LocalizedText, SiteConfig, SiteContent } from '@dsb/schema';

let rootCache: string | null = null;

/**
 * The package folder (with php/). Next.js bundles this file away from it, so the folder is also looked for
 * from the working directory up (packages/bridge-php, node_modules/@dsb/bridge); DSB_BRIDGE_DIR overrides.
 */
export function bridgeRoot(): string {
  if (rootCache) return rootCache;
  const candidates: string[] = [];
  if (process.env.DSB_BRIDGE_DIR) candidates.push(process.env.DSB_BRIDGE_DIR);
  try {
    candidates.push(join(dirname(fileURLToPath(import.meta.url)), '..'));
  } catch {
    // Bundled without a file URL.
  }
  for (let dir = process.cwd(); ; dir = dirname(dir)) {
    candidates.push(join(dir, 'packages', 'bridge-php'), join(dir, 'node_modules', '@dsb', 'bridge'));
    if (dirname(dir) === dir) break;
  }
  const found = candidates.find((dir) => existsSync(join(dir, 'php', 'index.php')));
  if (!found) throw new Error('The ERP bridge files (packages/bridge-php/php) were not found; set DSB_BRIDGE_DIR.');
  rootCache = found;
  return found;
}

const phpDir = () => join(bridgeRoot(), 'php');

function phpConstant(name: string): string {
  const source = readFileSync(join(phpDir(), 'lib', 'version.php'), 'utf8');
  const match = new RegExp(`const ${name} = '([^']+)';`).exec(source);
  if (!match) throw new Error(`${name} not found in php/lib/version.php`);
  return match[1]!;
}

/** Version of the bridge, and the livix-saas version it reports to the ERP. */
export const BRIDGE_VERSION = phpConstant('DSB_BRIDGE_VERSION');
export const PLUGIN_COMPAT_VERSION = phpConstant('DSB_BRIDGE_PLUGIN_VERSION');

/** The ERP's site id rule (lib/site-registry.ts) and minimum key length. */
export const SITE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const MIN_SECRET_LENGTH = 24;

export interface BridgeConfig {
  siteId: string;
  secret: string;
  /** Generated once per site and kept: the ERP refuses a second site with the same uid. */
  siteUid: string;
  name: string;
  /** The site's origin, e.g. https://aurum.example */
  url: string;
  /** The ERP's origin; empty keeps leads queued until it is set. */
  erpUrl: string;
  /** The platform's origin: the owner's dashboard gets a copy of each enquiry. */
  platformUrl?: string;
  storage?: 'auto' | 'sqlite' | 'json';
  storageDir?: string;
  clientIpHeader?: string;
  allowedOrigins?: string[];
  minElapsedMs?: number;
  /** 'before' delivers leads before answering, for hosts that freeze the process after the answer. */
  delivery?: 'after' | 'before';
  /** Read the secret from this environment variable instead of writing it into config.php. */
  secretEnv?: string;
}

/** Where the site is hosted: Apache/LiteSpeed (Hostinger, cPanel) or Vercel (vercel-php runtime). */
export type BridgeHost = 'apache' | 'vercel';

/** The environment variable that holds the secret on Vercel (Project → Settings → Environment Variables). */
export const VERCEL_SECRET_ENV = 'DSB_BRIDGE_SECRET';

/** Settings each host needs on top of the site's own. */
export function hostDefaults(host: BridgeHost): Partial<BridgeConfig> {
  if (host === 'apache') return {};
  return {
    delivery: 'before',
    secretEnv: VERCEL_SECRET_ENV,
    // The deployment is read-only; /tmp lasts as long as the function instance (see the README).
    storageDir: '/tmp/dsb-bridge',
    // Vercel sets this to the visitor's address; REMOTE_ADDR is the runtime's own proxy.
    clientIpHeader: 'X-Real-IP',
  };
}

/** 48 characters from [A-Za-z0-9], as livix-saas generates (wp_generate_password(48, false, false)). */
export function newSecret(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let secret = '';
  while (secret.length < 48) {
    for (const byte of randomBytes(64)) {
      // 248 = 4 × 62: rejecting higher bytes keeps every character equally likely.
      if (byte < 248 && secret.length < 48) secret += alphabet[byte % 62];
    }
  }
  return secret;
}

export function newSiteUid(): string {
  return randomUUID();
}

export class BridgeConfigError extends Error {}

function check(config: BridgeConfig): void {
  const problems: string[] = [];
  if (!SITE_ID_PATTERN.test(config.siteId)) problems.push('siteId must match ^[a-z0-9][a-z0-9-]{0,31}$');
  if (config.secret.length < MIN_SECRET_LENGTH || /\s/.test(config.secret))
    problems.push(`secret needs at least ${MIN_SECRET_LENGTH} characters and no spaces`);
  if (!/^[a-f0-9-]{8,64}$/i.test(config.siteUid))
    problems.push('siteUid must be a UUID (the ERP checks ^[a-f0-9-]{8,64}$)');
  if (!/^https?:\/\/[^\s/]+$/.test(config.url)) problems.push('url must be an origin such as https://example.com');
  if (config.secretEnv !== undefined && !/^[A-Z][A-Z0-9_]{0,63}$/.test(config.secretEnv))
    problems.push('secretEnv must be an environment variable name such as DSB_BRIDGE_SECRET');
  if (config.erpUrl && !/^https?:\/\/[^\s]+$/.test(config.erpUrl)) problems.push('erpUrl must start with https://');
  if (config.platformUrl && !/^https?:\/\/[^\s/]+\/?$/.test(config.platformUrl))
    problems.push('platformUrl must be an origin such as https://example.com');
  if (problems.length) throw new BridgeConfigError(problems.join('; '));
}

/** A PHP single-quoted string literal: only \ and ' need escaping. */
function phpString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function phpValue(value: unknown): string {
  if (typeof value === 'string') return phpString(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.trunc(value));
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return `[${value.map(phpValue).join(', ')}]`;
  if (value && typeof value === 'object' && 'env' in value) return `(string) getenv(${phpString(String(value.env))})`;
  throw new BridgeConfigError(`cannot write ${typeof value} into config.php`);
}

export function bridgeConfigPhp(config: BridgeConfig): string {
  check(config);
  const entries: [string, unknown][] = [
    ['site_id', config.siteId],
    ['secret', config.secretEnv ? { env: config.secretEnv } : config.secret],
    ['site_uid', config.siteUid],
    ['name', config.name],
    ['url', config.url],
    ['erp_url', config.erpUrl.replace(/\/+$/, '')],
  ];
  if (config.platformUrl) entries.push(['platform_url', config.platformUrl.replace(/\/+$/, '')]);
  if (config.storage) entries.push(['storage', config.storage]);
  if (config.storageDir) entries.push(['storage_dir', config.storageDir]);
  if (config.clientIpHeader) entries.push(['client_ip_header', config.clientIpHeader]);
  if (config.allowedOrigins?.length) entries.push(['allowed_origins', config.allowedOrigins]);
  if (config.minElapsedMs !== undefined) entries.push(['min_elapsed_ms', config.minElapsedMs]);
  if (config.delivery) entries.push(['delivery', config.delivery]);
  const where = config.secretEnv ? `the ${config.secretEnv} environment variable` : 'this file';
  return [
    '<?php',
    `// Written by DealState for ${config.url.replace(/[^\w.:/-]/g, '')}. The ERP key is in ${where}; keep it private.`,
    "if (!defined('DSB_BRIDGE')) {",
    '    http_response_code(404);',
    '    exit;',
    '}',
    '',
    'return [',
    ...entries.map(([key, value]) => `    '${key}' => ${phpValue(value)},`),
    '];',
    '',
  ].join('\n');
}

export interface BridgeFormField {
  name: string;
  kind: string;
  required: boolean;
  label: LocalizedText;
  /** Accepted values of a select; null accepts any short text. */
  options: string[] | null;
}

export interface BridgeFormsSpec {
  version: 1;
  /** Language of the summary the ERP shows (internal_notes): the site's default language. */
  notes_lang: 'en' | 'ar';
  forms: Record<
    string,
    {
      purpose: string;
      title: LocalizedText;
      fields: BridgeFormField[];
      consent: boolean;
      erp: { category: string; stage: string | null; tag: string | null };
    }
  >;
  catalog: {
    projects: Record<string, LocalizedText>;
    unitTypes: Record<string, LocalizedText>;
    /** Agent names, so a lead from a profile page names its agent in the ERP notes. */
    agents: Record<string, LocalizedText>;
  };
}

function optionValues(source: string | undefined, content: SiteContent): string[] | null {
  switch (source) {
    case 'projects':
      return content.projects.map((p) => p.slug);
    case 'units.types':
      return [...new Set(content.projects.flatMap((p) => p.unitTypes.map((t) => t.id)))];
    case 'properties.types':
      return [...new Set(content.properties.map((p) => p.type))];
    case 'properties.cities':
      return [...new Set(content.properties.map((p) => p.city.en))];
    default:
      return null;
  }
}

export function bridgeFormsSpec(site: SiteConfig, content: SiteContent): BridgeFormsSpec {
  const forms: BridgeFormsSpec['forms'] = {};
  for (const [key, form] of Object.entries(site.forms)) {
    forms[key] = {
      purpose: form.purpose,
      title: form.title,
      fields: form.fields.map((field) => ({
        name: field.name,
        kind: field.kind,
        required: field.required,
        label: field.label,
        options:
          field.kind === 'select'
            ? field.options?.length
              ? field.options.map((o) => o.value)
              : optionValues(field.optionsFrom, content)
            : null,
      })),
      consent: Boolean(form.consent),
      erp: { category: form.erp.category, stage: form.erp.opportunity_stage ?? null, tag: form.erp.tag ?? null },
    };
  }
  const unitTypes: Record<string, LocalizedText> = {};
  for (const type of content.projects.flatMap((p) => p.unitTypes)) unitTypes[type.id] ??= type.label;
  return {
    version: 1,
    notes_lang: site.site.languages.default,
    forms,
    catalog: {
      projects: Object.fromEntries(content.projects.map((p) => [p.slug, p.name])),
      unitTypes,
      agents: Object.fromEntries((content.agents ?? []).map((a) => [a.slug, a.name])),
    },
  };
}

/** Lines for the site's root .htaccess: the ERP calls WordPress-style addresses. */
export const HTACCESS_RULES = [
  '# ERP bridge: the ERP calls the WordPress plugin addresses (/wp-json/livix-saas/v1/...).',
  '<IfModule mod_rewrite.c>',
  '  RewriteEngine On',
  '  RewriteRule ^wp-json/livix-saas/v1/?(.*)$ erp-bridge/index.php?route=$1 [QSA,L]',
  '</IfModule>',
].join('\n');

export interface BridgeFile {
  /** Path inside the site, e.g. erp-bridge/index.php */
  path: string;
  content: string | Buffer;
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

/**
 * Every file of erp-bridge/ for one site (the sample config is left out). For Vercel, also the function
 * entry api/erp-bridge.php, and the host's settings (see hostDefaults) are applied to config.php.
 */
export function bridgeFiles(options: {
  config: BridgeConfig;
  site: SiteConfig;
  content: SiteContent;
  host?: BridgeHost;
}): BridgeFile[] {
  const host = options.host ?? 'apache';
  const config = { ...hostDefaults(host), ...options.config };
  const files: BridgeFile[] = listFiles(phpDir())
    .filter((path) => !path.endsWith('config.sample.php'))
    .map((path) => ({
      path: `erp-bridge/${relative(phpDir(), path).split('\\').join('/')}`,
      content: readFileSync(path),
    }));
  files.push(
    { path: 'erp-bridge/config.php', content: bridgeConfigPhp(config) },
    {
      path: 'erp-bridge/forms.json',
      content: JSON.stringify(bridgeFormsSpec(options.site, options.content), null, 2) + '\n',
    },
  );
  if (host === 'vercel')
    files.push({ path: 'api/erp-bridge.php', content: readFileSync(join(bridgeRoot(), 'vercel', 'erp-bridge.php')) });
  return files;
}
