import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema';

export type Db = MySql2Database<typeof schema>;
export { schema };

export function createDb(url: string): { db: Db; pool: mysql.Pool } {
  const pool = mysql.createPool({
    uri: url,
    connectionLimit: 5,
    charset: 'utf8mb4_unicode_ci',
    timezone: 'Z',
    // Serverless functions come and go; do not hold idle connections for long.
    idleTimeout: 30_000,
    enableKeepAlive: true,
  });
  return { db: drizzle(pool, { schema, mode: 'default' }), pool };
}

const holder = globalThis as unknown as { __dsbDb?: { db: Db; pool: mysql.Pool } };

/** The process-wide connection pool (kept across hot reloads in development). */
export function getDb(): Db {
  if (!holder.__dsbDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set (see apps/platform/.env.example)');
    holder.__dsbDb = createDb(url);
  }
  return holder.__dsbDb.db;
}
