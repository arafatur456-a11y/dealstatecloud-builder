/** npm run db:migrate -w @dsb/platform  (reads DATABASE_URL, or apps/platform/.env.local) */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb } from '../lib/db/index';
import { migrate } from '../lib/db/migrate';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(appDir, '.env.local');
if (!process.env.DATABASE_URL && existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const match = /^\s*DATABASE_URL\s*=\s*(.+?)\s*$/.exec(line);
    if (match) process.env.DATABASE_URL = match[1];
  }
}
if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL (see apps/platform/.env.example)');
  process.exit(1);
}
const { pool } = createDb(process.env.DATABASE_URL);
const applied = await migrate(pool, join(appDir, 'migrations'), console.log);
console.log(applied.length ? `✓ ${applied.length} migration(s) applied` : '✓ database is up to date');
await pool.end();
