/** Drizzle view of migrations/*.sql (the SQL files are the source of truth for the tables). */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  customType,
  date,
  datetime,
  decimal,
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

/** For changes to a site that its pages do not show (its connection, its last publish): it stays as old as it is. */
export const SAME_AGE = { updatedAt: sql`${sites.updatedAt}` };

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

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'won' | 'lost';
export type LeadSource = 'website' | 'manual' | 'import' | 'sample';
export interface LeadDetails {
  /** What the visitor answered, with the form's labels. */
  answers?: { label: { en: string; ar: string }; value: string | boolean }[];
  /** What the form was about: project, unit, property, agent, brochure. */
  context?: Record<string, string>;
  utm?: Record<string, string>;
}

/** Enquiries: copies the published sites send (app/api/public/leads), and those the owner adds. */
export const siteLeads = mysqlTable('site_leads', {
  id: varchar('id', { length: 24 }).primaryKey(),
  siteId: varchar('site_id', { length: 24 }).notNull(),
  sourceKey: varchar('source_key', { length: 48 }).notNull(),
  source: varchar('source', { length: 12 }).$type<LeadSource>().notNull(),
  form: varchar('form', { length: 80 }).notNull(),
  purpose: varchar('purpose', { length: 32 }).notNull(),
  name: varchar('name', { length: 160 }).notNull(),
  phone: varchar('phone', { length: 32 }).notNull(),
  email: varchar('email', { length: 254 }).notNull(),
  message: text('message'),
  details: jsonText<LeadDetails>()('details').notNull(),
  propertyId: int('property_id', { unsigned: true }),
  agent: varchar('agent', { length: 80 }).notNull(),
  lang: char('lang', { length: 2 }).$type<'en' | 'ar'>().notNull(),
  page: varchar('page', { length: 400 }).notNull(),
  status: varchar('status', { length: 12 }).$type<LeadStatus>().notNull(),
  note: text('note'),
  receivedAt: datetime('received_at', { fsp: 3 }).notNull(),
  updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
});

/** Page views per page and day; nothing about the visitor. */
export const siteViews = mysqlTable(
  'site_views',
  {
    siteId: varchar('site_id', { length: 24 }).notNull(),
    day: date('day', { mode: 'string' }).notNull(),
    path: varchar('path', { length: 190 }).notNull(),
    views: int('views', { unsigned: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.day, table.path] })],
);

export type PackagePeriod = 'once' | 'monthly' | 'quarterly' | 'yearly';
export const sitePackages = mysqlTable('site_packages', {
  id: varchar('id', { length: 24 }).primaryKey(),
  siteId: varchar('site_id', { length: 24 }).notNull(),
  nameEn: varchar('name_en', { length: 120 }).notNull(),
  nameAr: varchar('name_ar', { length: 120 }).notNull(),
  aboutEn: varchar('about_en', { length: 500 }).notNull(),
  aboutAr: varchar('about_ar', { length: 500 }).notNull(),
  priceSar: decimal('price_sar', { precision: 12, scale: 2, mode: 'number' }).notNull(),
  period: varchar('period', { length: 12 }).$type<PackagePeriod>().notNull(),
  listings: int('listings', { unsigned: true }),
  featured: int('featured', { unsigned: true }),
  active: boolean('active').notNull(),
  createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
});

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled';
export const siteInvoices = mysqlTable('site_invoices', {
  id: varchar('id', { length: 24 }).primaryKey(),
  siteId: varchar('site_id', { length: 24 }).notNull(),
  number: varchar('number', { length: 32 }).notNull(),
  customer: varchar('customer', { length: 160 }).notNull(),
  email: varchar('email', { length: 254 }).notNull(),
  phone: varchar('phone', { length: 32 }).notNull(),
  packageId: varchar('package_id', { length: 24 }),
  description: varchar('description', { length: 500 }).notNull(),
  amountSar: decimal('amount_sar', { precision: 12, scale: 2, mode: 'number' }).notNull(),
  vatPercent: decimal('vat_percent', { precision: 5, scale: 2, mode: 'number' }).notNull(),
  status: varchar('status', { length: 12 }).$type<InvoiceStatus>().notNull(),
  issuedOn: date('issued_on', { mode: 'string' }).notNull(),
  dueOn: date('due_on', { mode: 'string' }),
  paidOn: date('paid_on', { mode: 'string' }),
  createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
});

export const siteWebhooks = mysqlTable('site_webhooks', {
  id: varchar('id', { length: 24 }).primaryKey(),
  siteId: varchar('site_id', { length: 24 }).notNull(),
  url: varchar('url', { length: 500 }).notNull(),
  /** Comma-separated event names (lib/dashboard/webhooks.ts). */
  events: varchar('events', { length: 255 }).notNull(),
  secretEnc: varchar('secret_enc', { length: 255 }).notNull(),
  active: boolean('active').notNull(),
  lastStatus: int('last_status'),
  lastError: varchar('last_error', { length: 255 }),
  lastAt: datetime('last_at', { fsp: 3 }),
  createdAt: datetime('created_at', { fsp: 3 }).notNull(),
});

export const rateLimits = mysqlTable('rate_limits', {
  k: varchar('k', { length: 191 }).primaryKey(),
  windowStart: datetime('window_start', { fsp: 3 }).notNull(),
  hits: int('hits', { unsigned: true }).notNull(),
});
