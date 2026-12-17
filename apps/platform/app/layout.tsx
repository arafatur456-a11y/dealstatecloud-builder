import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import './globals.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { dirOf } from '../lib/i18n';
import { getT } from '../lib/lang';
import { currentUser } from '../lib/session';
import { signOut, switchLang } from './actions';

export const metadata: Metadata = {
  title: { default: 'DealState Cloud', template: '%s · DealState Cloud' },
  description: 'Real estate websites in English and Arabic, connected to your ERP.',
  robots: { index: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { lang, t } = await getT();
  const user = await currentUser();
  return (
    <html lang={lang} dir={dirOf(lang)}>
      <body className="antialiased">
        <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-5">
          <Link
            href={user ? '/dashboard' : '/'}
            className="flex items-center gap-2.5 text-lg font-semibold tracking-tight whitespace-nowrap"
          >
            <span
              aria-hidden
              className="grid size-8 place-items-center rounded-lg border-2 border-gold text-sm font-bold text-gold"
            >
              D
            </span>
            {t('app.name')}
          </Link>
          <nav className="flex items-center gap-2 text-sm">
            {user ? (
              <>
                <Link href="/dashboard" className="btn-ghost hidden sm:inline-flex">
                  {t('nav.dashboard')}
                </Link>
                <form action={signOut}>
                  <button className="btn-ghost">{t('nav.signOut')}</button>
                </form>
              </>
            ) : (
              <Link href="/sign-in" className="btn-ghost">
                {t('nav.signIn')}
              </Link>
            )}
            <form action={switchLang}>
              <input type="hidden" name="lang" value={lang === 'ar' ? 'en' : 'ar'} />
              <button className="btn-ghost" lang={lang === 'ar' ? 'en' : 'ar'}>
                {t('lang.switch')}
              </button>
            </form>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-5 pb-20">{children}</main>
      </body>
    </html>
  );
}
