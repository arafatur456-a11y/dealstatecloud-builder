import 'server-only';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { isLang, translate, type Key, type Lang } from './i18n';

export const LANG_COOKIE = 'dsb_lang';

/** Chosen language (cookie), else the browser's preference, else Arabic. */
export const currentLang = cache(async (): Promise<Lang> => {
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(chosen)) return chosen;
  const accept = (await headers()).get('accept-language') ?? '';
  return /^\s*en\b/i.test(accept) ? 'en' : 'ar';
});

export async function getT(): Promise<{ lang: Lang; t: (key: Key, vars?: Record<string, string | number>) => string }> {
  const lang = await currentLang();
  return { lang, t: (key, vars) => translate(lang, key, vars) };
}
