/**
 * Applies migrations/*.sql in name order, each once, recorded in schema_migrations. Statements are separated by
 * semicolons at line ends; the files hold plain DDL only.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type mysql from 'mysql2/promise';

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
    const sql = readFileSync(join(dir, file), 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    for (const statement of sql
      .split(/;\s*(?:\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean))
      await pool.query(statement);
    await pool.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    applied.push(file);
    log(`applied ${file}`);
  }
  return applied;
}
