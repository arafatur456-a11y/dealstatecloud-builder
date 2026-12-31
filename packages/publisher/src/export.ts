/**
 * One site → every file to upload: the rendered pages in all languages, the ERP bridge, and the host's
 * server settings. The same files go into the ZIP download and, later, the FTP/SFTP/Vercel deploys.
 */
import { createHmac } from 'node:crypto';
import { bridgeFiles, VERCEL_SECRET_ENV, type BridgeConfig } from '@dsb/bridge';
import { permalinkRedirects, renderSite, type LoadedTemplate } from '@dsb/renderer';
import { checkPublishReadiness, validateSite, type Problem, type SiteConfig, type SiteContent } from '@dsb/schema';
import { contentSecurityPolicy, hostFiles, inlineScriptHashes, type Host } from './hosts';

export interface SiteIdentity {
  /** The site's id in the ERP (defaults to config.site.id). */
  siteId?: string;
  /** Shared secret, 48 characters (newSecret()); kept by the platform, never in the pages. */
  secret: string;
  /** Generated once per site and kept across exports (newSiteUid()). */
  siteUid: string;
}

export interface ExportOptions {
  bundle: { config: unknown; content?: unknown };
  template: LoadedTemplate;
  mediaRoot?: string;
  /** Media kept elsewhere (the platform's database), asked before mediaRoot. */
  readMedia?: (ref: string) => Buffer | undefined;
  host: Host;
  identity: SiteIdentity;
  /** The ERP's origin. Empty keeps leads queued in the bridge until it is set. */
  erpUrl: string;
  /**
   * Where the site answers when that is not its public address: tests and local runs serve it at
   * http://127.0.0.1:<port>. The ERP connects to (and the bridge reports) this address; the pages keep the domain.
   */
  siteUrl?: string;
  /** The platform that made the site: gets a copy of each enquiry and counts page views, for the owner's dashboard. */
  platform?: { url: string; siteId: string };
  year?: number;
}

export interface ConnectDetails {
  /** What the ERP's "connect a website" form and POST /api/sites/connect take. */
  id: string;
  name: string;
  url: string;
  secret: string;
}

export interface ExportFile {
  path: string;
  content: string | Buffer;
}

export type ExportResult =
  | { ok: false; problems: Problem[] }
  | {
      ok: true;
      files: ExportFile[];
      missingMedia: string[];
      connect: ConnectDetails;
      /** Environment variables the host must have (Vercel: the secret). */
      env: Record<string, string>;
    };

export class ExportError extends Error {}

export async function buildExport(options: ExportOptions): Promise<ExportResult> {
  const { template, host, identity } = options;
  const problems = checkPublishReadiness(options.bundle, template.manifest);
  if (problems.length) return { ok: false, problems };
  const checked = validateSite(options.bundle, template.manifest, 'publish');
  if (!checked.ok) return { ok: false, problems: checked.problems };
  const config: SiteConfig = checked.value.config;
  const content: SiteContent = checked.value.content;
  const url = (options.siteUrl || config.site.domain!).replace(/\/+$/, '');

  const rendered = await renderSite({
    config,
    content,
    template,
    mediaRoot: options.mediaRoot,
    readMedia: options.readMedia,
    year: options.year,
  });
  const pages = options.platform
    ? countViews(rendered.files, { ...options.platform, secret: identity.secret })
    : rendered.files;
  const imageOrigins = options.platform?.url.startsWith('http:') ? [new URL(options.platform.url).origin] : [];
  const defaultLang = config.site.languages.default;
  const bridge: BridgeConfig = {
    siteId: identity.siteId ?? config.site.id,
    secret: identity.secret,
    siteUid: identity.siteUid,
    // The ERP keeps at most 60 characters.
    name: config.brand.name[defaultLang].slice(0, 60),
    url,
    erpUrl: options.erpUrl,
    ...(options.platform ? { platformUrl: options.platform.url } : {}),
  };
  const files: ExportFile[] = [
    ...pages,
    ...bridgeFiles({ config: bridge, site: config, content, host }),
    ...hostFiles(
      host,
      config.site.languages.enabled,
      contentSecurityPolicy(inlineScriptHashes(rendered.files), imageOrigins),
      permalinkRedirects(config),
    ),
  ];
  assertSecretContained(files, bridge.secret);
  const seen = new Set<string>();
  for (const file of files) {
    if (seen.has(file.path)) throw new ExportError(`two files at ${file.path}`);
    seen.add(file.path);
  }
  return {
    ok: true,
    files,
    missingMedia: rendered.missingMedia,
    connect: { id: bridge.siteId, name: bridge.name, url, secret: bridge.secret },
    env: host === 'vercel' ? { [VERCEL_SECRET_ENV]: bridge.secret } : {},
  };
}

/** Proof that a view address was made for this site by the platform; only pages that exist can be counted. */
export const viewSignature = (secret: string, path: string) =>
  createHmac('sha256', secret).update(`view\n${path}`).digest('hex').slice(0, 24);

/** An invisible picture on each page, from the platform: a count per page and day, no cookie, nothing about who. */
function countViews<T extends { path: string; content: string | Buffer }>(
  files: T[],
  platform: { url: string; siteId: string; secret: string },
): T[] {
  return files.map((file) => {
    const page = /^((?:en|ar)\/(?:.*\/)?)index\.html$/.exec(file.path)?.[1];
    if (!page) return file;
    const path = `/${page}`;
    const query = `p=${encodeURIComponent(path)}&amp;s=${viewSignature(platform.secret, path)}`;
    const image = `<img src="${platform.url.replace(/\/+$/, '')}/api/public/views/${platform.siteId}?${query}" alt="" width="1" height="1" hidden referrerpolicy="no-referrer">`;
    return { ...file, content: String(file.content).replace('</body>', `${image}</body>`) };
  });
}

/** The only file that may hold the site's secret: the bridge's config, which is never served. */
export const SECRET_FILES = new Set(['erp-bridge/config.php']);

/** Fails the export if the secret would reach any other file (a page, an asset, forms.json, vercel.json). */
export function assertSecretContained(files: ExportFile[], secret: string): void {
  const needle = Buffer.from(secret, 'utf8');
  for (const file of files) {
    if (SECRET_FILES.has(file.path)) continue;
    const content = typeof file.content === 'string' ? Buffer.from(file.content, 'utf8') : file.content;
    if (content.includes(needle)) throw new ExportError(`the site secret would be published in ${file.path}`);
  }
}

/** The ERP's own connect page, filled in except for the key (app/connect/page.tsx reads site, name, url). */
export function erpConnectLink(erpUrl: string, connect: ConnectDetails): string {
  const params = new URLSearchParams({ site: connect.id, name: connect.name, url: connect.url });
  return `${erpUrl.replace(/\/+$/, '')}/connect?${params}`;
}

/** Connects the site the way the ERP's connect page does: POST /api/sites/connect (public; the key is the proof). */
export async function connectToErp(
  erpUrl: string,
  connect: ConnectDetails,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${erpUrl.replace(/\/+$/, '')}/api/sites/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(connect),
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: response.ok && body.success !== false, status: response.status, body };
}
