/** Sessions in an httpOnly cookie, for server components, server actions and route handlers. */
import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createSession, deleteSession, userForToken, type User } from './auth';
import { getDb } from './db/index';

export const SESSION_COOKIE = 'dsb_session';

/**
 * The visitor's address for rate limits. X-Real-IP is set by the proxy in front (Vercel, or nginx on the VPS:
 * deploy/hostinger/nginx.conf). Without it, the last X-Forwarded-For entry is the one the nearest proxy added;
 * earlier entries come from the client and could be anything.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get('x-forwarded-for')?.split(',').at(-1);
  return (h.get('x-real-ip') ?? forwarded ?? '').trim().slice(0, 64) || 'unknown';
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
