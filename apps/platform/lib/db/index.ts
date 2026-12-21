import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema';

export type Db = MySql2Database<typeof schema>;
export { schema };

/**
 * TLS from the connection address. mysql2 reads `?ssl={"rejectUnauthorized":true}` (JSON) by itself; the short forms
 * hosted MySQL services hand out (`ssl=true`, `sslaccept=strict`, `sslmode=REQUIRED`, `tls=true`) become verified
 * TLS 1.2+ here instead of an error or a plain connection. Returns the address without those keys and the options.
 */
export function connectionOptions(url: string): { uri: string; ssl?: mysql.SslOptions } {
  const parsed = new URL(url);
  const take = (key: string) => {
    const value = parsed.searchParams.get(key);
    parsed.searchParams.delete(key);
    return value === null ? null : value.trim();
  };
  const ssl = take('ssl');
  const tls = take('tls');
  const sslaccept = take('sslaccept')?.toLowerCase() ?? null;
  const sslmode = take('sslmode')?.toLowerCase() ?? null;
  const verified: mysql.SslOptions = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
  let options: mysql.SslOptions | undefined;
  if (ssl !== null && ssl.startsWith('{')) {
    options = { minVersion: 'TLSv1.2', ...(JSON.parse(ssl) as mysql.SslOptions) };
  } else if ([ssl, tls].some((v) => v !== null && /^(true|1|required?)$/i.test(v))) {
    options = verified;
  } else if (
    sslaccept === 'strict' ||
    (sslmode !== null && /^(required|verify_ca|verify_identity|verify-ca|verify-full|require)$/.test(sslmode))
  ) {
    options = verified;
  } else if (sslaccept === 'accept_invalid_certs' || sslmode === 'preferred') {
    options = { minVersion: 'TLSv1.2', rejectUnauthorized: false };
  }
  return { uri: parsed.toString(), ...(options ? { ssl: options } : {}) };
}

export function createDb(url: string): { db: Db; pool: mysql.Pool } {
  const pool = mysql.createPool({
    ...connectionOptions(url),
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
