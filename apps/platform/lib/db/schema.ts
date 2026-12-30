/** Drizzle view of migrations/*.sql (the SQL files are the source of truth for the tables). */
import {
  bigint,
  boolean,
  char,
  customType,
  datetime,
  int,
  mysqlTable,
  primaryKey,
  smallint,
  text,
  varchar,
} from 'drizzle-orm/mysql-core';

/** JSON kept as LONGTEXT: MariaDB's JSON is LONGTEXT anyway, and drivers differ in parsing it. */
const jsonText = <T>() =>
  customType<{ data: T; driverData: string }>({
    dataType: () => 'longtext',
    toDriver: (value) => JSON.stringify(value),
    fromDriver: (value) => JSON.parse(typeof value === 'string' ? value : String(value)) as T,
  });

const blob = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'mediumblob' });

export const users = mysqlTable('users', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  email: varchar('email', { length: 254 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  lang: char('lang', { length: 2 }).notNull(),
  createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
});

export const sessions = mysqlTable('sessions', {
  id: char('id', { length: 64 }).primaryKey(),
  userId: bigint('user_id', { mode: 'number', unsigned: true }).notNull(),
  expiresAt: datetime('expires_at', { fsp: 3 }).notNull(),
  createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  ip: varchar('ip', { length: 64 }).notNull(),
  userAgent: varchar('user_agent', { length: 255 }).notNull(),
});

export const sites = mysqlTable('sites', {
  id: varchar('id', { length: 24 }).primaryKey(),
  ownerId: bigint('owner_id', { mode: 'number', unsigned: true }).notNull(),
  erpSiteId: varchar('erp_site_id', { length: 32 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  category: varchar('category', { length: 16 }).$type<'developer' | 'agent'>().notNull(),
  templateId: varchar('template_id', { length: 64 }).notNull(),
  config: jsonText<unknown>()('config').notNull(),
  content: jsonText<unknown>()('content').notNull(),
  siteUid: char('site_uid', { length: 36 }).notNull(),
  secretEnc: varchar('secret_enc', { length: 255 }).notNull(),
  domain: varchar('domain', { length: 200 }),
  status: varchar('status', { length: 16 }).$type<'draft' | 'published'>().notNull(),
  revision: int('revision', { unsigned: true }).notNull().default(0),
  /** Last outcome of sending listings to the ERP (see lib/erp-sync.ts). */
  erpState: varchar('erp_state', { length: 16 }).$type<ErpState>(),
  erpSyncedAt: datetime('erp_synced_at', { fsp: 3 }),
  erpError: varchar('erp_error', { length: 255 }),
  /** Publishing (lib/publish.ts): the last finished deploy, and the site's connection as its bridge reports it. */
  publishedAt: datetime('published_at', { fsp: 3 }),
  publishedRevision: int('published_revision', { unsigned: true }),
  connection: varchar('connection', { length: 16 }).$type<ConnectionState>(),
  connectedAt: datetime('connected_at', { fsp: 3 }),
  healthCheckedAt: datetime('health_checked_at', { fsp: 3 }),
  health: jsonText<StoredHealth | null>()('health'),
  createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
});

export const siteMedia = mysqlTable(
  'site_media',
  {
    siteId: varchar('site_id', { length: 24 }).notNull(),
    path: varchar('path', { length: 255 }).notNull(),
    mime: varchar('mime', { length: 100 }).notNull(),
    bytes: blob('bytes').notNull(),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.path] })],
);

/** A site's config as it was in another design, so that switching designs can be undone (lib/template-switch.ts). */
export const siteDesigns = mysqlTable(
  'site_designs',
  {
    siteId: varchar('site_id', { length: 24 }).notNull(),
    templateId: varchar('template_id', { length: 64 }).notNull(),
    config: jsonText<unknown>()('config').notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.templateId] })],
);

/** connected: the bridge answers and the ERP has connected it; the others say what is wrong. */
export type ConnectionState = 'connected' | 'not-connected' | 'unreachable' | 'no-bridge' | 'no-erp' | 'exposed';

export interface StoredHealth {
  status: number;
  problem?: string;
  pluginVersion?: string;
  erp?: boolean;
  connectedAt?: string | null;
  queue?: { pending: number; failed?: number };
  lastPush?: { at: string; ok: boolean; code: string } | null;
}

export type DeployMethodName = 'zip' | 'ftp' | 'sftp' | 'vercel';
export type JobStatus = 'queued' | 'running' | 'paused' | 'done' | 'failed';
export type JobStep = 'build' | 'upload' | 'connect' | 'verify' | 'sync' | 'done';

export const siteDeploy = mysqlTable('site_deploy', {
  siteId: varchar('site_id', { length: 24 }).primaryKey(),
  method: varchar('method', { length: 8 }).$type<DeployMethodName>().notNull(),
  settings: jsonText<Record<string, unknown>>()('settings').notNull(),
  secretEnc: text('secret_enc'),
  target: varchar('target', { length: 64 }).notNull(),
  manifest: jsonText<Record<string, string> | null>()('manifest'),
  updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
});

export const publishJobs = mysqlTable('publish_jobs', {
  id: varchar('id', { length: 24 }).primaryKey(),
  siteId: varchar('site_id', { length: 24 }).notNull(),
  method: varchar('method', { length: 8 }).$type<DeployMethodName>().notNull(),
  status: varchar('status', { length: 12 }).$type<JobStatus>().notNull(),
  step: varchar('step', { length: 12 }).$type<JobStep>().notNull(),
  fullUpload: boolean('full_upload').notNull(),
  newSecretEnc: varchar('new_secret_enc', { length: 255 }),
  done: int('done', { unsigned: true }).notNull(),
  total: int('total', { unsigned: true }).notNull(),
  uploaded: int('uploaded', { unsigned: true }).notNull(),
  removed: int('removed', { unsigned: true }).notNull(),
  errorCode: varchar('error_code', { length: 32 }),
  error: varchar('error', { length: 500 }),
  revision: int('revision', { unsigned: true }).notNull(),
  createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  heartbeatAt: datetime('heartbeat_at', { fsp: 3 }),
  finishedAt: datetime('finished_at', { fsp: 3 }),
});

export type ErpState = 'synced' | 'waiting' | 'retrying' | 'failed' | 'no-erp';

export const erpOutbox = mysqlTable(
  'erp_outbox',
  {
    siteId: varchar('site_id', { length: 24 }).notNull(),
    kind: varchar('kind', { length: 16 }).$type<'property'>().notNull(),
    erpId: int('erp_id', { unsigned: true }).notNull(),
    action: varchar('action', { length: 8 }).$type<'upsert' | 'delete'>().notNull(),
    record: jsonText<Record<string, unknown> | null>()('record'),
    seq: int('seq', { unsigned: true }).notNull(),
    attempts: int('attempts', { unsigned: true }).notNull(),
    nextAt: datetime('next_at', { fsp: 3 }).notNull(),
    lastStatus: smallint('last_status'),
    lastError: varchar('last_error', { length: 255 }),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.kind, table.erpId] })],
);

export const rateLimits = mysqlTable('rate_limits', {
  k: varchar('k', { length: 191 }).primaryKey(),
  windowStart: datetime('window_start', { fsp: 3 }).notNull(),
  hits: int('hits', { unsigned: true }).notNull(),
});
