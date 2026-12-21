/**
 * Applies migrations/*.sql in name order, each once, recorded in schema_migrations. Statements are separated by
 * semicolons at line ends; the files hold plain DDL only.
 *
 * Safe to run from several server instances at once (Vercel starts many on a fresh database): a statement whose
 * table, column, index or foreign key another run has just created is skipped, TiDB's "schema changed, try again"
 * is retried, and recording is INSERT IGNORE. Works on MySQL 8, MariaDB 10.4+ (Hostinger) and TiDB.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type mysql from 'mysql2/promise';

/** "Already exists" answers: table, column, index name, foreign key name. */
const ALREADY_DONE = new Set([1050, 1060, 1061, 1826]);

/** The statements of a .sql file: comment lines dropped, split at semicolons that end a line. */
export function statements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** TiDB: "information schema is changed" while another instance runs DDL. Retrying the statement is the fix. */
const TRY_AGAIN = new Set([8028]);

async function run(pool: mysql.Pool, statement: string) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await pool.query(statement);
      return;
    } catch (error) {
      const errno = (error as { errno?: number }).errno ?? 0;
      if (ALREADY_DONE.has(errno)) return;
      if (!TRY_AGAIN.has(errno) || attempt >= 8) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
    }
  }
}

export async function migrate(pool: mysql.Pool, dir: string, log = (_: string) => {}): Promise<string[]> {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(191) NOT NULL PRIMARY KEY, applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  );
  const [rows] = await pool.query('SELECT name FROM schema_migrations');
  const done = new Set((rows as { name: string }[]).map((r) => r.name));
  const applied: string[] = [];
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    if (done.has(file)) continue;
    for (const statement of statements(readFileSync(join(dir, file), 'utf8'))) {
      await run(pool, statement);
    }
    await pool.query('INSERT IGNORE INTO schema_migrations (name) VALUES (?)', [file]);
    applied.push(file);
    log(`applied ${file}`);
  }
  return applied;
}
