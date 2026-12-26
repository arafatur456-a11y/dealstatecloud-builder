'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { authenticate, registerUser, setUserLang, signUpSchema } from '../lib/auth';
import { getDb } from '../lib/db/index';
import { isLang, type Key } from '../lib/i18n';
import { currentLang, LANG_COOKIE } from '../lib/lang';
import { hit } from '../lib/rate-limit';
import { clientIp, currentUser, endSession, requireUser, startSession } from '../lib/session';
import { knownTemplate } from '../lib/marketing';
import { createSite, deleteSite, onboardingSchema } from '../lib/sites';

export interface FormState {
  error?: Key;
  fields?: Record<string, Key>;
  values?: Record<string, string>;
}

const FIELD_CODES = new Set(['name', 'email', 'password', 'required', 'tooLong', 'phone', 'color', 'tenDigits']);

/** zod issues → { field: string key }; any message that is not one of our codes reads as "required". */
const fieldErrors = (issues: { path: PropertyKey[]; message: string }[]): Record<string, Key> =>
  Object.fromEntries(
    issues.map((issue) => [
      String(issue.path[0]),
      `error.${FIELD_CODES.has(issue.message) ? issue.message : 'required'}` as Key,
    ]),
  );

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const values = { name: String(form.get('name') ?? ''), email: String(form.get('email') ?? '') };
  const parsed = signUpSchema.safeParse({ ...values, password: form.get('password'), lang: await currentLang() });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues), values };
  const db = getDb();
  if (!(await hit(db, `signup:${await clientIp()}`, 5, 3_600_000))) return { error: 'auth.error.rateLimited', values };
  const result = await registerUser(db, parsed.data);
  if (!result.ok) return { error: 'auth.error.emailTaken', values };
  await startSession(result.user.id);
  const template = knownTemplate(form.get('template'));
  redirect(template ? `/onboarding?template=${template}` : '/onboarding');
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '')
    .trim()
    .toLowerCase();
  const values = { email };
  const db = getDb();
  const ip = await clientIp();
  if (!(await hit(db, `signin:${ip}`, 30, 900_000)) || !(await hit(db, `signin:${email}`, 10, 900_000)))
    return { error: 'auth.error.rateLimited', values };
  const user = await authenticate(db, email, String(form.get('password') ?? ''));
  if (!user) return { error: 'auth.error.credentials', values };
  await startSession(user.id);
  (await cookies()).set(LANG_COOKIE, user.lang, { path: '/', maxAge: 31_536_000, sameSite: 'lax' });
  const template = knownTemplate(form.get('template'));
  redirect(template ? `/onboarding?template=${template}` : '/dashboard');
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect('/');
}

export async function switchLang(form: FormData): Promise<void> {
  const lang = form.get('lang');
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { path: '/', maxAge: 31_536_000, sameSite: 'lax' });
  const user = await currentUser();
  if (user) await setUserLang(getDb(), user.id, lang);
  revalidatePath('/', 'layout');
}

export interface OnboardingState {
  fields?: Record<string, Key>;
  error?: Key;
}

export async function createSiteAction(input: Record<string, string>): Promise<OnboardingState> {
  const user = await requireUser();
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues) };
  const db = getDb();
  if (!(await hit(db, `create-site:${user.id}`, 20, 3_600_000))) return { error: 'auth.error.rateLimited' };
  const result = await createSite(db, user.id, parsed.data);
  if (!result.ok) {
    console.error('[create-site] starter site invalid', result.problems);
    return { error: 'error.generic' };
  }
  // Started from the template gallery: straight into the builder with the new site.
  redirect(input.open === 'builder' ? `/sites/${result.id}/edit` : `/dashboard?created=${result.id}`);
}

export async function deleteSiteAction(form: FormData): Promise<void> {
  const user = await requireUser();
  await deleteSite(getDb(), String(form.get('id') ?? ''), user.id);
  revalidatePath('/dashboard');
}
