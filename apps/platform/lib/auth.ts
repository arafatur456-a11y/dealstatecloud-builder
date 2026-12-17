/** Accounts and sessions, independent of Next.js (lib/session.ts connects them to cookies). */
import { and, eq, gt, lt } from 'drizzle-orm';
import { z } from 'zod';
import { hashPassword, newToken, tokenId, verifyPassword } from './crypto';
import type { Db } from './db/index';
import { sessions, users } from './db/schema';

export const SESSION_DAYS = 30;
const DAY = 86_400_000;

export const signUpSchema = z.object({
  name: z.string('name').trim().min(2, 'name').max(120, 'name'),
  email: z.string('email').trim().toLowerCase().max(254, 'email').pipe(z.email('email')),
  password: z.string('password').min(10, 'password').max(200, 'password'),
  lang: z.enum(['en', 'ar']).default('ar'),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export interface User {
  id: number;
  email: string;
  name: string;
  lang: 'en' | 'ar';
}

const toUser = (row: typeof users.$inferSelect): User => ({
  id: row.id,
  email: row.email,
  name: row.name,
  lang: row.lang === 'en' ? 'en' : 'ar',
});

export async function registerUser(
  db: Db,
  input: SignUpInput,
): Promise<{ ok: true; user: User } | { ok: false; error: 'email_taken' }> {
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing.length) return { ok: false, error: 'email_taken' };
  const passwordHash = await hashPassword(input.password);
  try {
    const now = new Date();
    const [result] = await db
      .insert(users)
      .values({ email: input.email, name: input.name, passwordHash, lang: input.lang, createdAt: now, updatedAt: now })
      .$returningId();
    return { ok: true, user: { id: result!.id, email: input.email, name: input.name, lang: input.lang } };
  } catch (error) {
    // Two sign-ups with the same address at once: the unique key decides.
    if ((error as { code?: string }).code === 'ER_DUP_ENTRY' || String((error as Error).message).includes('Duplicate'))
      return { ok: false, error: 'email_taken' };
    throw error;
  }
}

// Checked when the address is unknown, so a wrong address takes as long as a wrong password.
const DUMMY_HASH = hashPassword('not-a-real-password-for-timing');

export async function authenticate(db: Db, email: string, password: string): Promise<User | null> {
  const [row] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).limit(1);
  if (!row) {
    await verifyPassword(password, await DUMMY_HASH);
    return null;
  }
  return (await verifyPassword(password, row.passwordHash)) ? toUser(row) : null;
}

export async function createSession(
  db: Db,
  userId: number,
  meta: { ip?: string; userAgent?: string } = {},
): Promise<{ token: string; expiresAt: Date }> {
  const { token, id } = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db.insert(sessions).values({
    id,
    userId,
    expiresAt,
    createdAt: new Date(),
    ip: (meta.ip ?? '').slice(0, 64),
    userAgent: (meta.userAgent ?? '').slice(0, 255),
  });
  return { token, expiresAt };
}

/** The signed-in user for a cookie token; renews sessions in their second half so active people stay in. */
export async function userForToken(db: Db, token: string | undefined): Promise<{ user: User; expiresAt: Date } | null> {
  if (!token || token.length > 100) return null;
  const id = tokenId(token);
  const [row] = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!row) return null;
  let expiresAt = row.expiresAt;
  if (expiresAt.getTime() - Date.now() < (SESSION_DAYS / 2) * DAY) {
    expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
    await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
  }
  return { user: toUser(row.user), expiresAt };
}

export async function deleteSession(db: Db, token: string | undefined): Promise<void> {
  if (token) await db.delete(sessions).where(eq(sessions.id, tokenId(token)));
}

export async function deleteExpiredSessions(db: Db): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}

export async function setUserLang(db: Db, userId: number, lang: 'en' | 'ar'): Promise<void> {
  await db.update(users).set({ lang }).where(eq(users.id, userId));
}
