/**
 * Brings the database up to date when a server instance starts (instrumentation.ts), so a fresh database (TiDB
 * Cloud, Hostinger MySQL) works on the first sign-up without running `npm run db:migrate` by hand.
 * Off with DSB_AUTO_MIGRATE=0. A failure is logged, never thrown: the server still starts and answers.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createDb } from './index';
import { migrate } from './migrate';

/** migrations/ next to the app: the app folder when Next runs there, apps/platform from the repository root. */
export function migrationsDir(cwd = process.cwd()): string | null {
  for (const dir of [join(cwd, 'migrations'), join(cwd, 'apps', 'platform', 'migrations')]) {
    if (existsSync(join(dir, '0001_init.sql'))) return dir;
  }
  return null;
}

export async function ensureSchema(
  env: Record<string, string | undefined> = process.env,
  limitMs = 20_000,
): Promise<void> {
  if (!env.DATABASE_URL || env.DSB_AUTO_MIGRATE === '0') return;
  const dir = migrationsDir();
  if (!dir) {
    console.error('[dsb] migrations folder not found; run npm run db:migrate -w @dsb/platform');
    return;
  }
  const { pool } = createDb(env.DATABASE_URL);
  const run = (async () => {
    try {
      const applied = await migrate(pool, dir);
      if (applied.length) console.log(`[dsb] database migrated: ${applied.join(', ')}`);
    } catch (error) {
      console.error('[dsb] database migration failed:', error);
    } finally {
      await pool.end().catch(() => {});
    }
  })();
  // The server answers no request until this returns: never wait on a slow or unreachable database for long.
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      console.error(`[dsb] database migration still running after ${limitMs} ms; the server starts meanwhile`);
      resolve();
    }, limitMs);
    timer.unref?.();
  });
  await Promise.race([run, late]);
  clearTimeout(timer);
}
