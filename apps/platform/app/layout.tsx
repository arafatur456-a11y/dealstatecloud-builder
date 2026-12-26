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
import { navLinks } from '../lib/catalog';
import { SiteHeader } from './components/marketing/site-header';

export const metadata: Metadata = {
  title: { default: 'DealState Cloud', template: '%s · DealState Cloud' },
  description: 'The real estate tech platform: bilingual websites, ERP, templates and themes in one cloud.',
  robots: { index: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { lang, t } = await getT();
  const user = await currentUser();
  return (
    <html lang={lang} dir={dirOf(lang)}>
      <body className="antialiased">
        <SiteHeader lang={lang} t={t} signedIn={Boolean(user)} />
        <main className="mx-auto max-w-6xl px-5 pb-20">{children}</main>
        <footer className="border-t border-line/60">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted">
            <p>
              <span className="font-semibold text-fg">{t('app.name')}</span> · {t('footer.text')}
            </p>
            <nav aria-label={t('app.name')}>
              <ul className="flex flex-wrap gap-x-5 gap-y-2">
                {navLinks
                  .filter((link) => link.enabled)
                  .map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="hover:text-gold-strong">
                        {link.label[lang]}
                      </Link>
                    </li>
                  ))}
              </ul>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
