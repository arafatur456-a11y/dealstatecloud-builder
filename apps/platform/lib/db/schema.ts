/** Drizzle view of migrations/*.sql (the SQL files are the source of truth for the tables). */
import {
  bigint,
  char,
  customType,
  datetime,
  int,
  mysqlTable,
  primaryKey,
  smallint,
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
