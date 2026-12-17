/** Shared checks of the builder's JSON endpoints. */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from './db/index';
import { hit } from './rate-limit';
import { currentUser } from './session';
import { siteForOwner, type SiteRow } from './sites';

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

/**
 * Changes must come from the platform's own pages: the session cookie is SameSite=Lax already, and the
 * Origin header (sent by browsers with every POST, PUT and DELETE) is checked too.
 */
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

type Owned = { site: SiteRow; userId: number; error?: undefined } | { error: NextResponse };

/** The signed-in owner's site, or the response to send instead. */
export async function ownedSite(
  request: NextRequest,
  siteId: string,
  opts: { write?: boolean; limit?: { name: string; max: number; windowMs: number } } = {},
): Promise<Owned> {
  if (opts.write && !sameOrigin(request)) return { error: json({ error: 'origin' }, 403) };
  const user = await currentUser();
  if (!user) return { error: json({ error: 'sign-in' }, 401) };
  const site = await siteForOwner(getDb(), siteId, user.id);
  if (!site) return { error: json({ error: 'not-found' }, 404) };
  if (opts.limit) {
    const ok = await hit(getDb(), `${opts.limit.name}:${user.id}`, opts.limit.max, opts.limit.windowMs);
    if (!ok) return { error: json({ error: 'rate-limited' }, 429) };
  }
  return { site, userId: user.id };
}

/** The JSON body of a request, or the response to send instead. */
export async function readJson(
  request: NextRequest,
  maxBytes: number,
): Promise<{ body: Record<string, unknown>; error?: undefined } | { error: NextResponse }> {
  const text = await request.text();
  if (text.length > maxBytes) return { error: json({ error: 'too-large' }, 413) };
  try {
    const body = JSON.parse(text) as unknown;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: json({ error: 'bad-json' }, 400) };
    return { body: body as Record<string, unknown> };
  } catch {
    return { error: json({ error: 'bad-json' }, 400) };
  }
}
