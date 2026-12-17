/** Sessions in an httpOnly cookie, for server components, server actions and route handlers. */
import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createSession, deleteSession, userForToken, type User } from './auth';
import { getDb } from './db/index';

export const SESSION_COOKIE = 'dsb_session';

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0] ?? '').trim() || 'unknown';
}

/** The signed-in user, once per request. */
export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const found = await userForToken(getDb(), token);
  return found?.user ?? null;
});

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect('/sign-in');
  return user;
}

export async function startSession(userId: number): Promise<void> {
  const h = await headers();
  const { token, expiresAt } = await createSession(getDb(), userId, {
    ip: await clientIp(),
    userAgent: h.get('user-agent') ?? '',
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  await deleteSession(getDb(), store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
}
