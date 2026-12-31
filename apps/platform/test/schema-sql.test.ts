import { readFileSync, readdirSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import type mysql from 'mysql2/promise';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Db } from '../lib/db/index';
import { ensureSchema } from '../lib/db/ensure';
import { migrate, statements } from '../lib/db/migrate';
import { hit } from '../lib/rate-limit';

/**
 * schema.sql (for a database where migrations cannot be run, e.g. TiDB Cloud's SQL Editor) must give the same
 * tables as migrations/ applied in order; both must be safe to run again, also from several servers at once.
 * Two databases of their own: <DSB_TEST_DATABASE_URL>_schema_a and _schema_b.
 */
const base = process.env.DSB_TEST_DATABASE_URL ?? 'mysql://dsb:dsb@127.0.0.1:3306/dsb_test';
const appDir = join(import.meta.dirname, '..');
const migrationsDir = join(appDir, 'migrations');
const schemaSql = readFileSync(join(appDir, 'schema.sql'), 'utf8');
const tables = [
  'site_webhooks',
  'site_invoices',
  'site_packages',
  'site_views',
  'site_leads',
  'site_designs',
  'publish_jobs',
  'site_deploy',
  'erp_outbox',
  'site_media',
  'sites',
  'sessions',
  'rate_limits',
  'users',
  'schema_migrations',
];

async function reset(pool: mysql.Pool) {
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of tables) await pool.query(`DROP TABLE IF EXISTS ${table}`);
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
}

async function shape(pool: mysql.Pool) {
  const out: Record<string, string> = {};
  for (const table of tables.filter((t) => t !== 'schema_migrations')) {
    const [rows] = (await pool.query(`SHOW CREATE TABLE ${table}`)) as unknown as [Record<string, string>[]];
    out[table] = rows[0]!['Create Table']!.replace(/ AUTO_INCREMENT=\d+/, '');
  }
  return out;
}

const applied = async (pool: mysql.Pool) =>
  ((await pool.query('SELECT name FROM schema_migrations ORDER BY name'))[0] as { name: string }[]).map((r) => r.name);

describe('schema.sql and the migrations', () => {
  let a: { db: Db; pool: mysql.Pool };
  let b: { db: Db; pool: mysql.Pool };

  beforeAll(async () => {
    a = createDb(`${base}_schema_a`);
    b = createDb(`${base}_schema_b`);
    await reset(a.pool);
    await reset(b.pool);
  });

  afterAll(async () => {
    await a?.pool.end();
    await b?.pool.end();
  });

  it('schema.sql records every migration', () => {
    const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql'));
    for (const file of files) expect(schemaSql, `${file} is missing from schema.sql`).toContain(`('${file}')`);
  });

  it('schema.sql, run twice, gives the tables the migrations give', async () => {
    for (let i = 0; i < 2; i += 1) for (const statement of statements(schemaSql)) await a.pool.query(statement);
    // Several server instances starting on an empty database at the same time.
    await Promise.all([migrate(b.pool, migrationsDir), migrate(b.pool, migrationsDir), migrate(b.pool, migrationsDir)]);
    expect(await shape(a.pool)).toEqual(await shape(b.pool));
    expect(await applied(a.pool)).toEqual(await applied(b.pool));
    // A database made by schema.sql takes later migrations as usual: nothing is applied twice.
    expect(await migrate(a.pool, migrationsDir)).toEqual([]);
    expect(await migrate(b.pool, migrationsDir)).toEqual([]);
  });

  it('adds the columns an earlier, interrupted run left out', async () => {
    await reset(b.pool);
    for (const file of ['0001_init.sql', '0002_builder.sql'])
      for (const statement of statements(readFileSync(join(migrationsDir, file), 'utf8')))
        await b.pool.query(statement);
    await b.pool.query('ALTER TABLE sites ADD COLUMN erp_state VARCHAR(16) NULL AFTER revision');
    await b.pool.query(statements(schemaSql).find((s) => s.includes('TABLE IF NOT EXISTS schema_migrations'))!);
    await b.pool.query("INSERT INTO schema_migrations (name) VALUES ('0001_init.sql'), ('0002_builder.sql')");
    expect(await migrate(b.pool, migrationsDir)).toEqual([
      '0003_erp_sync.sql',
      '0004_publish.sql',
      '0005_template_backup.sql',
      '0006_dashboard.sql',
    ]);
    expect(await shape(b.pool)).toEqual(await shape(a.pool));
  });

  it('the rate limit counter works on it', async () => {
    const results = [];
    for (let i = 0; i < 3; i += 1) results.push(await hit(a.db, 'schema:key', 2, 60_000));
    expect(results).toEqual([true, true, false]);
  });
});

describe('migration files', () => {
  it('add one column per ALTER TABLE (TiDB refuses AFTER a column added in the same statement)', () => {
    for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')))
      for (const statement of statements(readFileSync(join(migrationsDir, file), 'utf8')))
        if (/^ALTER TABLE/i.test(statement))
          expect(statement.match(/\bADD\b/gi), `${file}: ${statement}`).toHaveLength(1);
  });

  it('never hold the server back on a database that does not answer', async () => {
    // Accepts connections and never says a word: what a firewalled or overloaded host looks like.
    const silent = createServer(() => {});
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
    const { port } = silent.address() as AddressInfo;
    try {
      const started = Date.now();
      await ensureSchema({ DATABASE_URL: `mysql://nobody@127.0.0.1:${port}/none` }, 1_000);
      expect(Date.now() - started).toBeLessThan(2_500);
    } finally {
      silent.close();
    }
  });
});
