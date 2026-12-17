import { sql } from 'drizzle-orm';
import type { Db } from './db/index';

/**
 * Fixed-window counter kept in the database, so every server instance (Vercel functions) shares it.
 * Returns false once `limit` hits are used within `windowMs`.
 */
export async function hit(db: Db, key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  const k = key.slice(0, 191);
  // MySQL evaluates the assignments in order: hits is computed from the old window_start.
  await db.execute(sql`
    INSERT INTO rate_limits (k, window_start, hits) VALUES (${k}, ${now}, 1)
    ON DUPLICATE KEY UPDATE
      hits = IF(window_start < ${cutoff}, 1, hits + 1),
      window_start = IF(window_start < ${cutoff}, ${now}, window_start)`);
  const [rows] = (await db.execute(sql`SELECT hits FROM rate_limits WHERE k = ${k}`)) as unknown as [
    { hits: number }[],
  ];
  return (rows[0]?.hits ?? 0) <= limit;
}
