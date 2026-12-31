import type { Lang } from '../i18n';

const locale = (lang: Lang) => (lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB');
export const number = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
export const day = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }).format(new Date(iso));
export const moment = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' }).format(
    new Date(iso),
  );
export const shortDay = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso));
