/**
 * Publishing (M8): where a site goes (FTP/FTPS, SFTP, Vercel or a ZIP the user uploads), the deploy job,
 * and the step that makes it "Connected": the platform calls the ERP's sites/connect itself, the ERP calls
 * the bridge back, and the bridge's health says so. Passwords, keys and tokens are stored encrypted
 * (lib/crypto.ts) and never sent back to the browser.
 *
 * A job runs in steps (build → upload → connect → verify → sync) inside one request's after(); an upload
 * that runs out of time saves what is on the server and pauses, and the next run goes on from there.
 */
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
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
  VERCEL_PROJECT_PATTERN,
  zipFiles,
  type BridgeHealth,
  type ExportFile,
  type FtpSettings,
  type Manifest,
  type SftpSettings,
  type VercelSettings,
} from '@dsb/publisher';
import { originSchema, type Problem, type SiteConfig } from '@dsb/schema';
import { siteTemplate } from './builder';
import { decryptSecret, encryptSecret, randomId } from './crypto';
import { notify } from './dashboard/webhooks';
import type { Db } from './db/index';
import {
  SAME_AGE,
  publishJobs,
  siteDeploy,
  sites,
  type ConnectionState,
  type DeployMethodName,
  type JobStatus,
  type JobStep,
  type StoredHealth,
} from './db/schema';
import { erpBaseUrl, flushOutbox, resyncAll } from './erp-sync';
import { newErpSecret, siteMediaFiles, type SiteRow } from './sites';
import { starterMediaRoot } from './templates';

/* ------------------------------------------------------------------ settings */

const text = (max: number) => z.string().trim().max(max);
const hostSchema = text(253).regex(/^[A-Za-z0-9.-]+$/, 'host');
const portSchema = z.coerce.number().int().min(1).max(65535);
/** A folder on the server: relative to the account's home, or absolute. No "..". */
const folderSchema = text(300).refine((value) => !value.split('/').includes('..'), 'folder');

export const deployInputSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.literal('ftp'),
    domain: originSchema,
    host: hostSchema.min(1),
    port: portSchema.default(21),
    user: text(120).min(1),
    /** Empty keeps the stored password. */
    password: z.string().max(300).default(''),
    secure: z.enum(['none', 'tls', 'implicit']).default('tls'),
    allowAnyCertificate: z.boolean().default(false),
    root: folderSchema.default(''),
  }),
  z.object({
    method: z.literal('sftp'),
    domain: originSchema,
    host: hostSchema.min(1),
    port: portSchema.default(22),
    user: text(120).min(1),
    auth: z.enum(['password', 'key']).default('password'),
    password: z.string().max(300).default(''),
    privateKey: z.string().max(16_000).default(''),
    passphrase: z.string().max(300).default(''),
    root: folderSchema.default(''),
    /** Forget the pinned host key (the server's key changed on purpose). */
    resetHostKey: z.boolean().default(false),
  }),
  z.object({
    method: z.literal('vercel'),
    /** Optional: a custom domain already added to the Vercel project; otherwise its *.vercel.app address. */
    domain: z.union([originSchema, z.literal('')]).default(''),
    project: text(100).regex(VERCEL_PROJECT_PATTERN, 'project'),
    teamId: text(64)
      .regex(/^[A-Za-z0-9_-]*$/, 'team')
      .default(''),
    token: z.string().trim().max(200).default(''),
  }),
  z.object({ method: z.literal('zip'), domain: originSchema }),
]);

export type DeployInput = z.input<typeof deployInputSchema>;

interface Secrets {
  password?: string;
  privateKey?: string;
  passphrase?: string;
  token?: string;
}

type Stored = typeof siteDeploy.$inferSelect;

/** What the browser sees: the settings without any secret, and which secrets are stored. */
export interface DeployView {
  method: DeployMethodName;
  settings: Record<string, unknown>;
  stored: { password: boolean; privateKey: boolean; token: boolean };
}

function viewOf(row: Stored): DeployView {
  const secrets = readSecrets(row);
  return {
    method: row.method,
    settings: row.settings,
    stored: {
      password: Boolean(secrets.password),
      privateKey: Boolean(secrets.privateKey),
      token: Boolean(secrets.token),
    },
  };
}

const readSecrets = (row: Pick<Stored, 'secretEnc'>): Secrets =>
  row.secretEnc ? (JSON.parse(decryptSecret(row.secretEnc)) as Secrets) : {};

function targetOf(method: DeployMethodName, s: Record<string, unknown>): string {
  const parts =
    method === 'vercel'
      ? [method, s.project, s.teamId]
      : method === 'zip'
        ? [method]
        : [method, String(s.host).toLowerCase(), s.port, s.user, s.root];
  return createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 32);
}

async function loadDeploy(db: Db, siteId: string): Promise<Stored | null> {
  const [row] = await db.select().from(siteDeploy).where(eq(siteDeploy.siteId, siteId));
  return row ?? null;
}

export async function getDeploy(db: Db, siteId: string): Promise<DeployView | null> {
  const row = await loadDeploy(db, siteId);
  return row ? viewOf(row) : null;
}

export type SaveDeployResult =
  | { ok: true; view: DeployView }
  | { ok: false; code: 'invalid'; fields: string[] }
  | { ok: false; code: 'secret-required'; fields: string[] };

/** Saves where the site goes. Empty secret fields keep the stored ones (the browser never has them). */
export async function saveDeploy(db: Db, siteId: string, input: unknown): Promise<SaveDeployResult> {
  const parsed = deployInputSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      code: 'invalid',
      fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? '')))],
    };
  const value = parsed.data;
  const old = await loadDeploy(db, siteId);
  const oldSecrets = old && old.method === value.method ? readSecrets(old) : {};
  let settings: Record<string, unknown>;
  let secrets: Secrets = {};
  switch (value.method) {
    case 'ftp': {
      const { password, ...rest } = value;
      settings = { ...rest, root: rest.root.replace(/\/+$/, '') };
      secrets = { password: password || oldSecrets.password };
      if (!secrets.password) return { ok: false, code: 'secret-required', fields: ['password'] };
      break;
    }
    case 'sftp': {
      const { password, privateKey, passphrase, resetHostKey, ...rest } = value;
      settings = { ...rest, root: rest.root.replace(/\/+$/, '') };
      const sameServer = old?.method === 'sftp' && old.settings.host === rest.host && old.settings.port === rest.port;
      if (sameServer && !resetHostKey && old.settings.hostKey) settings.hostKey = old.settings.hostKey;
      if (rest.auth === 'password') {
        secrets = { password: password || oldSecrets.password };
        if (!secrets.password) return { ok: false, code: 'secret-required', fields: ['password'] };
      } else {
        const key = privateKey.trim() || oldSecrets.privateKey;
        if (!key) return { ok: false, code: 'secret-required', fields: ['privateKey'] };
        if (!/^-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(key))
          return { ok: false, code: 'invalid', fields: ['privateKey'] };
        secrets = { privateKey: key, passphrase: privateKey.trim() ? passphrase : passphrase || oldSecrets.passphrase };
      }
      break;
    }
    case 'vercel': {
      const { token, ...rest } = value;
      settings = rest;
      secrets = { token: token || oldSecrets.token };
      if (!secrets.token) return { ok: false, code: 'secret-required', fields: ['token'] };
      break;
    }
    case 'zip':
      settings = { domain: value.domain };
      break;
  }
  const target = targetOf(value.method, settings);
  const row = {
    siteId,
    method: value.method,
    settings,
    secretEnc: Object.values(secrets).some(Boolean) ? encryptSecret(JSON.stringify(secrets)) : null,
    target,
    // Another server or folder: the next deploy uploads every file.
    manifest: old && old.target === target ? old.manifest : null,
    updatedAt: new Date(),
  };
  await db
    .insert(siteDeploy)
    .values(row)
    .onDuplicateKeyUpdate({
      set: {
        method: row.method,
        settings: row.settings,
        secretEnc: row.secretEnc,
        target: row.target,
        manifest: row.manifest,
        updatedAt: row.updatedAt,
      },
    });
  return { ok: true, view: viewOf({ ...row }) };
}

type Parsed = z.output<typeof deployInputSchema>;
type Of<M extends DeployMethodName> = Extract<Parsed, { method: M }>;

function ftpSettings(row: Stored, secrets: Secrets): FtpSettings {
  const s = row.settings as unknown as Of<'ftp'>;
  return {
    host: s.host,
    port: s.port,
    user: s.user,
    password: secrets.password ?? '',
    secure: s.secure,
    allowAnyCertificate: s.allowAnyCertificate,
    root: s.root,
  };
}

function sftpSettings(row: Stored, secrets: Secrets): SftpSettings {
  const s = row.settings as unknown as Of<'sftp'> & { hostKey?: string };
  return {
    host: s.host,
    port: s.port,
    user: s.user,
    password: s.auth === 'password' ? secrets.password : undefined,
    privateKey: s.auth === 'key' ? secrets.privateKey : undefined,
    passphrase: s.auth === 'key' ? secrets.passphrase : undefined,
    root: s.root,
    hostKey: s.hostKey || undefined,
  };
}

function vercelSettings(row: Stored, secrets: Secrets, apiUrl?: string): VercelSettings {
  const s = row.settings as unknown as Of<'vercel'>;
  return {
    token: secrets.token ?? '',
    project: s.project,
    teamId: s.teamId || undefined,
    apiUrl: apiUrl ?? (process.env.DSB_VERCEL_API_URL || undefined),
  };
}

/** Addresses the platform never connects to for a user: its own host and networks, and special ranges. */
const BLOCKED_V4 = new BlockList();
const BLOCKED_V6 = new BlockList();
{
  for (const [net, prefix] of [
    ['0.0.0.0', 8], // "this network"
    ['10.0.0.0', 8],
    ['100.64.0.0', 10], // carrier-grade NAT
    ['127.0.0.0', 8],
    ['169.254.0.0', 16], // link-local, cloud metadata
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 3], // multicast, reserved, broadcast
  ] as const)
    BLOCKED_V4.addSubnet(net, prefix, 'ipv4');
  for (const [net, prefix] of [
    ['::', 128],
    ['::1', 128],
    ['64:ff9b::', 96], // NAT64
    ['2001:db8::', 32],
    ['fc00::', 7], // unique local
    ['fe80::', 10], // link-local
    ['ff00::', 8], // multicast
  ] as const)
    BLOCKED_V6.addSubnet(net, prefix, 'ipv6');
}
// IPv4-mapped IPv6 (::ffff:a.b.c.d) is unpacked and checked as IPv4. The lists stay apart: BlockList matches
// IPv4 addresses against IPv6 rules through their mapped form.

/** The IPv4 address inside an IPv4-mapped IPv6 address (::ffff:7f00:1 or ::ffff:127.0.0.1), else null. */
function mappedIpv4(address: string): string | null {
  const m = /^(?:0{0,4}:){0,5}:?ffff:(.+)$/i.exec(address);
  if (!m) return null;
  const rest = m[1]!;
  if (isIP(rest) === 4) return rest;
  const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(rest);
  if (!hex) return null;
  const high = parseInt(hex[1]!, 16);
  const low = parseInt(hex[2]!, 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

/** Loopback, private, link-local, carrier-grade NAT, documentation, multicast, unique-local and unspecified. */
export function isPrivateAddress(address: string): boolean {
  const bare = address.replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const v4 = isIP(bare) === 6 ? mappedIpv4(bare) : bare;
  if (v4 && isIP(v4) === 4) return BLOCKED_V4.check(v4, 'ipv4');
  if (isIP(bare) === 6) return BLOCKED_V6.check(bare, 'ipv6');
  return true; // not an address at all
}

/**
 * The platform connects to the server the user names; it must not be pointed at the platform's own network
 * (its database, internal services). Resolves the name once and returns the address to connect to, so a
 * second lookup cannot answer differently (DNS rebinding). Tests and local runs allow private addresses
 * with DSB_ALLOW_PRIVATE_HOSTS=1.
 */
export async function checkHost(host: string): Promise<string> {
  let addresses: { address: string }[];
  try {
    addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  } catch (error) {
    throw new DeployError('unreachable', error instanceof Error ? error.message : String(error));
  }
  if (!addresses.length) throw new DeployError('unreachable', `${host} has no address`);
  if (process.env.DSB_ALLOW_PRIVATE_HOSTS !== '1' && addresses.some((a) => isPrivateAddress(a.address)))
    throw new DeployError('private-host', `${host} is a private address`);
  return addresses[0]!.address;
}

async function pinHostKey(db: Db, row: Stored, hostKey: string) {
  if (row.method !== 'sftp' || row.settings.hostKey || !hostKey) return;
  await db
    .update(siteDeploy)
    .set({ settings: { ...row.settings, hostKey } })
    .where(eq(siteDeploy.siteId, row.siteId));
}

export type TestResult =
  | { ok: true; root?: string; entries?: string[]; hostKey?: string; project?: { exists: boolean; user: string } }
  | { ok: false; code: string; detail: string };

const failure = (error: unknown): { ok: false; code: string; detail: string } => ({
  ok: false,
  code: error instanceof DeployError ? error.code : 'failed',
  detail: (error instanceof Error ? error.message : String(error)).slice(0, 300),
});

/** Signs in with the stored settings and checks the folder can be written (nothing is changed). */
export async function testDeploy(db: Db, siteId: string): Promise<TestResult> {
  const row = await loadDeploy(db, siteId);
  if (!row || row.method === 'zip') return { ok: false, code: 'no-settings', detail: '' };
  const secrets = readSecrets(row);
  try {
    const address = row.method !== 'vercel' ? await checkHost(String(row.settings.host)) : undefined;
    if (row.method === 'ftp') return await testFtp({ ...ftpSettings(row, secrets), address });
    if (row.method === 'sftp') {
      const report = await testSftp({ ...sftpSettings(row, secrets), address });
      await pinHostKey(db, row, report.hostKey);
      return report;
    }
    const report = await testVercel(vercelSettings(row, secrets));
    return { ok: true, project: { exists: report.exists, user: report.user } };
  } catch (error) {
    return failure(error);
  }
}

/* ------------------------------------------------------------------ export */

/**
 * Only for tests and local runs, never in production: the address a published site answers at when it is
 * not its domain (a local server at http://127.0.0.1:<port>). The ERP connects to this address instead.
 */
const localSiteUrl = () => process.env.DSB_TEST_SITE_URL?.trim() || undefined;

/**
 * Where published sites reach this platform: DSB_PUBLIC_URL, else the project's production address on Vercel.
 * Without it they send no copy of enquiries and no view counts, and the dashboard says so.
 */
export function platformUrl(): string | null {
  const own = process.env.DSB_PUBLIC_URL?.trim();
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const url = own || (vercel ? `https://${vercel}` : '');
  return /^https?:\/\/[^\s/]+\/?$/.test(url) ? url.replace(/\/$/, '') : null;
}

const withDomain = (config: unknown, domain: string) => {
  const copy = structuredClone(config) as SiteConfig;
  copy.site.domain = domain;
  return copy;
};

export type ExportBuild =
  | {
      ok: true;
      files: ExportFile[];
      connect: { id: string; name: string; url: string; secret: string };
      env: Record<string, string>;
    }
  | { ok: false; problems: Problem[] };

export async function exportSite(
  db: Db,
  site: SiteRow,
  options: { domain: string; host: 'apache' | 'vercel'; secret?: string; erpUrl?: string | null },
): Promise<ExportBuild> {
  const media = await siteMediaFiles(db, site.id);
  const result = await buildExport({
    bundle: { config: withDomain(site.config, options.domain), content: site.content },
    template: siteTemplate(site.templateId),
    mediaRoot: starterMediaRoot(site.templateId),
    readMedia: (ref) => media.get(ref),
    host: options.host,
    identity: {
      siteId: site.erpSiteId,
      secret: options.secret ?? decryptSecret(site.secretEnc),
      siteUid: site.siteUid,
    },
    erpUrl: (options.erpUrl === undefined ? erpBaseUrl() : options.erpUrl) ?? '',
    siteUrl: localSiteUrl(),
    ...(platformUrl() ? { platform: { url: platformUrl()!, siteId: site.id } } : {}),
  });
  return result.ok ? { ok: true, files: result.files, connect: result.connect, env: result.env } : result;
}

/** The ZIP for Apache/LiteSpeed hosting (Hostinger, cPanel): upload it into the site's folder and unpack. */
export async function exportZip(
  db: Db,
  site: SiteRow,
  domain: string,
): Promise<{ ok: true; zip: Uint8Array } | { ok: false; problems: Problem[] }> {
  const built = await exportSite(db, site, { domain, host: 'apache' });
  if (!built.ok) return built;
  await setDomain(db, site.id, domain);
  return { ok: true, zip: zipFiles(built.files) };
}

/** Keeps the site's address in its config (the builder keeps it, see builder-model.ts) and on the row. */
async function setDomain(db: Db, siteId: string, domain: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ config: sites.config }).from(sites).where(eq(sites.id, siteId)).for('update');
    if (!row) return false;
    const config = row.config as SiteConfig;
    if (config.site.domain === domain) return false;
    await tx
      .update(sites)
      .set({ ...SAME_AGE, config: withDomain(config, domain), domain })
      .where(eq(sites.id, siteId));
    return true;
  });
}

/* ------------------------------------------------------------------ health and connection */

function connectionOf(health: BridgeHealth, erpUrl: string | null): ConnectionState {
  if (health.exposed) return 'exposed';
  if (health.problem === 'unreachable') return 'unreachable';
  if (health.problem === 'missing' || health.problem === 'redirect' || health.problem === 'unconfigured')
    return 'no-bridge';
  if (!erpUrl) return 'no-erp';
  return health.connectedAt ? 'connected' : 'not-connected';
}

const stored = (h: BridgeHealth): StoredHealth => ({
  status: h.status,
  problem: h.problem,
  pluginVersion: h.pluginVersion,
  erp: h.erp,
  connectedAt: h.connectedAt,
  queue: h.queue ? { pending: Number(h.queue.pending ?? 0), failed: Number(h.queue.failed ?? 0) } : undefined,
  lastPush: h.lastPush,
});

/** The address the platform reaches the site at. */
const reachUrl = (domain: string) => localSiteUrl() ?? domain;

/** Asks the site's bridge how it is and records it. */
export async function checkSiteHealth(
  db: Db,
  siteId: string,
  options: { erpUrl?: string | null; fetch?: typeof fetch } = {},
): Promise<{ connection: ConnectionState; health: StoredHealth } | null> {
  const [site] = await db.select({ domain: sites.domain }).from(sites).where(eq(sites.id, siteId));
  if (!site?.domain) return null;
  const erpUrl = options.erpUrl === undefined ? erpBaseUrl() : options.erpUrl;
  const url = reachUrl(site.domain);
  // The site's address is the user's to choose: never read from the platform's own network. (A fetch passed
  // in by tests answers itself, so it needs no lookup.)
  const allowed = options.fetch
    ? true
    : await checkHost(new URL(url).hostname).then(
        () => true,
        () => false,
      );
  const health: BridgeHealth = allowed
    ? await checkHealth(url, { fetch: options.fetch })
    : { ok: false, status: 0, problem: 'unreachable' };
  const connection = connectionOf(health, erpUrl);
  await db
    .update(sites)
    .set({
      ...SAME_AGE,
      connection,
      health: stored(health),
      healthCheckedAt: new Date(),
      ...(connection === 'connected' && health.connectedAt ? { connectedAt: new Date(health.connectedAt) } : {}),
    })
    .where(eq(sites.id, siteId));
  return { connection, health: stored(health) };
}

export type ConnectResult =
  { ok: true; connection: ConnectionState } | { ok: false; code: string; detail: string; connection?: ConnectionState };

/**
 * Connects the published site to the ERP the way the ERP's own connect page does (POST /api/sites/connect;
 * the ERP then calls the bridge's handshake with the key), then checks the bridge and sends waiting listings.
 */
export async function connectSite(
  db: Db,
  siteId: string,
  options: { erpUrl?: string | null; secretEnc?: string | null; settleMs?: number } = {},
): Promise<ConnectResult> {
  const erpUrl = options.erpUrl === undefined ? erpBaseUrl() : options.erpUrl;
  const [site] = await db.select().from(sites).where(eq(sites.id, siteId));
  if (!site?.domain) return { ok: false, code: 'no-domain', detail: '' };
  const before = await checkSiteHealth(db, siteId, { erpUrl });
  if (!before || before.connection === 'unreachable' || before.connection === 'no-bridge')
    return {
      ok: false,
      code: before?.connection ?? 'unreachable',
      detail: before?.health.problem ?? '',
      connection: before?.connection,
    };
  if (!erpUrl) return { ok: true, connection: 'no-erp' };
  const secret = decryptSecret(options.secretEnc ?? site.secretEnc);
  const config = site.config as SiteConfig;
  const details = {
    id: site.erpSiteId,
    name: config.brand.name[config.site.languages.default].slice(0, 60),
    url: reachUrl(site.domain),
    secret,
  };
  let answer: Awaited<ReturnType<typeof connectToErp>>;
  // Just after an upload PHP may still run the old config.php from its opcode cache (opcache checks files
  // every revalidate_freq seconds, 2 by default and more on some hosts): a refused key is tried again.
  const until = Date.now() + (options.settleMs ?? 0);
  for (;;) {
    try {
      answer = await connectToErp(erpUrl, details);
    } catch (error) {
      return { ok: false, code: 'erp-unreachable', detail: error instanceof Error ? error.message : String(error) };
    }
    if (answer.ok || answer.status !== 422 || Date.now() > until) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  if (!answer.ok) {
    const message = typeof answer.body.message === 'string' ? answer.body.message : `HTTP ${answer.status}`;
    const code = typeof answer.body.code === 'string' ? answer.body.code : 'refused';
    return { ok: false, code: `erp-${code}`.slice(0, 32), detail: message.slice(0, 300) };
  }
  // The ERP has this key now: a rotated key becomes the site's key.
  if (options.secretEnc && options.secretEnc !== site.secretEnc)
    await db
      .update(sites)
      .set({ ...SAME_AGE, secretEnc: options.secretEnc })
      .where(eq(sites.id, siteId));
  const after = await checkSiteHealth(db, siteId, { erpUrl });
  const connection = after?.connection ?? 'unreachable';
  if (connection === 'connected') await flushOutbox(db, siteId, { erpUrl, force: true });
  return connection === 'connected'
    ? { ok: true, connection }
    : { ok: false, code: connection, detail: '', connection };
}

/* ------------------------------------------------------------------ jobs */

export type Job = typeof publishJobs.$inferSelect;

/** A running job that has not written for this long was cut off (the function instance ended). */
const STALE_MS = 90_000;
const PROGRESS_EVERY_MS = 700;

export interface JobView {
  id: string;
  method: DeployMethodName;
  status: JobStatus;
  step: JobStep;
  done: number;
  total: number;
  uploaded: number;
  removed: number;
  errorCode: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export function jobView(job: Job): JobView {
  const stale = job.status === 'running' && (!job.heartbeatAt || Date.now() - job.heartbeatAt.getTime() > STALE_MS);
  return {
    id: job.id,
    method: job.method,
    status: stale ? 'paused' : job.status,
    step: job.step,
    done: job.done,
    total: job.total,
    uploaded: job.uploaded,
    removed: job.removed,
    errorCode: job.errorCode,
    error: job.error,
    createdAt: job.createdAt.toISOString(),
    finishedAt: job.finishedAt?.toISOString() ?? null,
  };
}

export async function latestJob(db: Db, siteId: string): Promise<Job | null> {
  const [job] = await db
    .select()
    .from(publishJobs)
    .where(eq(publishJobs.siteId, siteId))
    .orderBy(desc(publishJobs.createdAt))
    .limit(1);
  return job ?? null;
}

export type StartResult = { ok: true; job: Job } | { ok: false; code: 'no-settings' | 'zip' | 'busy' };

/** Queues a publish; at most one job per site runs at a time. */
export async function startPublish(
  db: Db,
  site: SiteRow,
  options: { full?: boolean; rotateKey?: boolean } = {},
): Promise<StartResult> {
  const deploy = await loadDeploy(db, site.id);
  if (!deploy) return { ok: false, code: 'no-settings' };
  if (deploy.method === 'zip') return { ok: false, code: 'zip' };
  const last = await latestJob(db, site.id);
  if (last && (last.status === 'queued' || last.status === 'running') && jobView(last).status !== 'paused')
    return { ok: false, code: 'busy' };
  // An unfinished job is closed; the new one goes on from what is already on the server.
  if (last && (last.status === 'paused' || last.status === 'running'))
    await db
      .update(publishJobs)
      .set({ status: 'failed', errorCode: 'replaced', finishedAt: new Date() })
      .where(eq(publishJobs.id, last.id));
  const job: Job = {
    id: randomId(),
    siteId: site.id,
    method: deploy.method,
    status: 'queued',
    step: 'build',
    fullUpload: Boolean(options.full),
    newSecretEnc: options.rotateKey ? encryptSecret(newErpSecret()) : null,
    done: 0,
    total: 0,
    uploaded: 0,
    removed: 0,
    errorCode: null,
    error: null,
    revision: site.revision,
    createdAt: new Date(),
    heartbeatAt: null,
    finishedAt: null,
  };
  await db.insert(publishJobs).values(job);
  return { ok: true, job };
}

export interface RunOptions {
  /** When the upload must stop (ms since epoch); the job pauses and the next run goes on. */
  deadline?: number;
  erpUrl?: string | null;
  vercelApiUrl?: string;
}

/** Runs (or resumes) a job. Only one run holds a job at a time. */
export async function runPublish(db: Db, jobId: string, options: RunOptions = {}): Promise<Job | null> {
  const now = new Date();
  const [claimed] = (await db
    .update(publishJobs)
    .set({ status: 'running', heartbeatAt: now })
    .where(
      and(
        eq(publishJobs.id, jobId),
        sql`(${publishJobs.status} IN ('queued', 'paused') OR (${publishJobs.status} = 'running' AND (${publishJobs.heartbeatAt} IS NULL OR ${publishJobs.heartbeatAt} < ${new Date(now.getTime() - STALE_MS)})))`,
      ),
    )) as unknown as [{ affectedRows: number }];
  const [job] = await db.select().from(publishJobs).where(eq(publishJobs.id, jobId));
  if (!job || claimed.affectedRows === 0) return job ?? null;

  const erpUrl = options.erpUrl === undefined ? erpBaseUrl() : options.erpUrl;
  let lastWrite = 0;
  const update = async (values: Partial<Job>, force = true) => {
    if (!force && Date.now() - lastWrite < PROGRESS_EVERY_MS) return;
    lastWrite = Date.now();
    Object.assign(job, values);
    await db
      .update(publishJobs)
      .set({ ...values, heartbeatAt: new Date() })
      .where(eq(publishJobs.id, jobId));
  };
  const fail = async (code: string, detail: string) => {
    await update({
      status: 'failed',
      errorCode: code.slice(0, 32),
      error: detail.slice(0, 500),
      finishedAt: new Date(),
    });
    return job;
  };

  try {
    const [site] = await db.select().from(sites).where(eq(sites.id, job.siteId));
    const deploy = await loadDeploy(db, job.siteId);
    if (!site || !deploy) return await fail('no-settings', '');
    if (deploy.method !== job.method) return await fail('settings-changed', '');
    const secrets = readSecrets(deploy);
    const secret = job.newSecretEnc ? decryptSecret(job.newSecretEnc) : decryptSecret(site.secretEnc);

    // build
    await update({ step: 'build' });
    let domain = String(deploy.settings.domain ?? '');
    let project: Awaited<ReturnType<typeof vercelProject>> | null = null;
    const vercel = deploy.method === 'vercel' ? vercelSettings(deploy, secrets, options.vercelApiUrl) : null;
    if (vercel) {
      project = await vercelProject(vercel);
      domain ||= project.domain;
    }
    const built = await exportSite(db, site, {
      domain,
      host: deploy.method === 'vercel' ? 'vercel' : 'apache',
      secret,
      erpUrl,
    });
    if (!built.ok) {
      const first = built.problems.slice(0, 3).map((p) => `${p.path}: ${p.message.en}`);
      return await fail('invalid', first.join('; '));
    }

    // upload
    await update({ step: 'upload' });
    if (vercel && project) {
      await vercelDeploy(vercel, project, built.files, built.env, {
        onProgress: (p) => update({ done: p.done, total: p.total, uploaded: p.done }, false),
      });
    } else {
      if (job.fullUpload && job.uploaded === 0 && job.done === 0) {
        await db.update(siteDeploy).set({ manifest: null }).where(eq(siteDeploy.siteId, deploy.siteId));
        deploy.manifest = null;
      }
      const address = await checkHost(String(deploy.settings.host));
      const previous: Manifest | null = deploy.manifest;
      const plan = planDeploy(built.files, previous);
      await update({ total: job.uploaded + plan.upload.length + plan.remove.length, done: job.uploaded });
      const remote =
        deploy.method === 'ftp'
          ? await openFtp({ ...ftpSettings(deploy, secrets), address })
          : await openSftp({ ...sftpSettings(deploy, secrets), address });
      if ('hostKey' in remote) await pinHostKey(db, deploy, remote.hostKey as string);
      const base = { uploaded: job.uploaded, removed: job.removed };
      try {
        const result = await syncFiles(remote, plan, {
          previous,
          deadline: options.deadline,
          onProgress: (p) =>
            update(
              p.phase === 'upload'
                ? { uploaded: base.uploaded + p.done, done: base.uploaded + p.done }
                : { removed: base.removed + p.done, done: base.uploaded + plan.upload.length + p.done },
              false,
            ),
          onCheckpoint: async (manifest) => {
            await db.update(siteDeploy).set({ manifest }).where(eq(siteDeploy.siteId, deploy.siteId));
          },
        });
        await update({ uploaded: base.uploaded + result.uploaded, removed: base.removed + result.removed });
        if (!result.complete) {
          await update({ status: 'paused', done: job.uploaded });
          return job;
        }
      } finally {
        await remote.close();
      }
    }

    // The files are live: record the address and the published version.
    const domainChanged = await setDomain(db, site.id, domain);
    await db
      .update(sites)
      .set({ ...SAME_AGE, status: 'published', publishedAt: new Date(), publishedRevision: job.revision })
      .where(eq(sites.id, site.id));
    // Listings carry their page address; send them again with the new one.
    if (domainChanged) await resyncAll(db, site.id);

    // connect + verify + sync
    await update({ step: 'connect' });
    const connected = await connectSite(db, site.id, { erpUrl, secretEnc: job.newSecretEnc, settleMs: 12_000 });
    if (!connected.ok) return await fail(connected.code, connected.detail);
    await update({ step: 'done', status: 'done', finishedAt: new Date(), done: job.total });
    await notify(db, site.id, 'site.published', { url: domain });
    return job;
  } catch (error) {
    const f = failure(error);
    return await fail(f.code, f.detail);
  }
}

/* ------------------------------------------------------------------ status */

export interface PublishStatus {
  erpConfigured: boolean;
  deploy: DeployView | null;
  job: JobView | null;
  site: {
    status: 'draft' | 'published';
    domain: string | null;
    publishedAt: string | null;
    /** The builder or the manager has saved since the last publish. */
    changed: boolean;
    connection: ConnectionState | null;
    connectedAt: string | null;
    healthCheckedAt: string | null;
    health: StoredHealth | null;
  };
}

export async function publishStatus(db: Db, siteId: string): Promise<PublishStatus | null> {
  const [site] = await db.select().from(sites).where(eq(sites.id, siteId));
  if (!site) return null;
  const job = await latestJob(db, siteId);
  return {
    erpConfigured: Boolean(erpBaseUrl()),
    deploy: await getDeploy(db, siteId),
    job: job ? jobView(job) : null,
    site: {
      status: site.status,
      domain: site.domain,
      publishedAt: site.publishedAt?.toISOString() ?? null,
      changed: site.publishedRevision !== null && site.revision !== site.publishedRevision,
      connection: site.connection,
      connectedAt: site.connectedAt?.toISOString() ?? null,
      healthCheckedAt: site.healthCheckedAt?.toISOString() ?? null,
      health: site.health,
    },
  };
}

/** Published sites whose health is oldest, for the scheduled check. */
export async function sitesToCheck(db: Db, limit = 50): Promise<string[]> {
  const rows = await db
    .select({ id: sites.id })
    .from(sites)
    .where(sql`${sites.domain} IS NOT NULL AND ${sites.publishedAt} IS NOT NULL`)
    .orderBy(sql`${sites.healthCheckedAt} IS NOT NULL`, sites.healthCheckedAt)
    .limit(limit);
  return rows.map((r) => r.id);
}

/** Jobs that paused (time ran out) or were cut off, for the scheduled run to finish. */
export async function unfinishedJobs(db: Db, limit = 5): Promise<string[]> {
  const rows = await db
    .select({ id: publishJobs.id })
    .from(publishJobs)
    .where(
      sql`${publishJobs.status} = 'paused' OR (${publishJobs.status} IN ('running', 'queued') AND (${publishJobs.heartbeatAt} IS NULL OR ${publishJobs.heartbeatAt} < ${new Date(Date.now() - STALE_MS)}))`,
    )
    .orderBy(publishJobs.createdAt)
    .limit(limit);
  return rows.map((r) => r.id);
}
