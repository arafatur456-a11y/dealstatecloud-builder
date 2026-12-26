import Link from 'next/link';
import { navLinks } from '../../../lib/catalog';
import type { Key, Lang } from '../../../lib/i18n';
import { signOut, switchLang } from '../../actions';

interface Props {
  lang: Lang;
  t: (key: Key) => string;
  signedIn: boolean;
}

/** The platform's header: brand, product links, account actions and the language switch. */
export function SiteHeader({ lang, t, signedIn }: Props) {
  const links = navLinks.filter((link) => link.enabled);
  const linkList = (className: string) =>
    links.map((link) => (
      <li key={link.href}>
        <Link href={link.href} className={className}>
          {link.label[lang]}
        </Link>
      </li>
    ));
  return (
    <header className="relative z-30 border-b border-line/60">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-3.5">
        <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight whitespace-nowrap">
          <span
            aria-hidden
            className="grid size-8 place-items-center rounded-lg border-2 border-gold text-sm font-bold text-gold"
          >
            D
          </span>
          {t('app.name')}
        </Link>
        <nav aria-label={t('nav.main')} className="ms-4 hidden lg:block">
          <ul className="flex items-center gap-1 text-sm">
            {linkList('rounded-lg px-3 py-2 text-muted transition hover:text-gold-strong')}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-2 text-sm">
          {signedIn ? (
            <>
              <Link href="/dashboard" className="btn-ghost hidden sm:inline-flex">
                {t('nav.dashboard')}
              </Link>
              <form action={signOut} className="hidden sm:block">
                <button className="btn-ghost">{t('nav.signOut')}</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/sign-in" className="btn-ghost hidden sm:inline-flex">
                {t('nav.signIn')}
              </Link>
              <Link href="/sign-up" className="btn hidden px-4 sm:inline-flex">
                {t('nav.getStarted')}
              </Link>
            </>
          )}
          <form action={switchLang}>
            <input type="hidden" name="lang" value={lang === 'ar' ? 'en' : 'ar'} />
            <button className="btn-ghost" lang={lang === 'ar' ? 'en' : 'ar'}>
              {t('lang.switch')}
            </button>
          </form>
          <details className="group relative lg:hidden">
            <summary className="btn-ghost cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              </svg>
              <span className="sr-only">{t('nav.menu')}</span>
            </summary>
            <nav
              aria-label={t('nav.main')}
              className="absolute end-0 top-full mt-2 w-60 rounded-2xl border border-line bg-panel p-2 shadow-[0_24px_60px_rgb(0_0_0/0.45)]"
            >
              <ul className="grid">
                {linkList('block rounded-lg px-3 py-2.5 hover:bg-raised hover:text-gold-strong')}
                <li className="my-1 border-t border-line" aria-hidden />
                {signedIn ? (
                  <>
                    <li>
                      <Link href="/dashboard" className="block rounded-lg px-3 py-2.5 hover:bg-raised">
                        {t('nav.dashboard')}
                      </Link>
                    </li>
                    <li className="sm:hidden">
                      <form action={signOut}>
                        <button className="block w-full rounded-lg px-3 py-2.5 text-start hover:bg-raised">
                          {t('nav.signOut')}
                        </button>
                      </form>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <Link href="/sign-in" className="block rounded-lg px-3 py-2.5 hover:bg-raised">
                        {t('nav.signIn')}
                      </Link>
                    </li>
                    <li>
                      <Link href="/sign-up" className="btn mt-1 w-full">
                        {t('nav.getStarted')}
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
