import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getT } from '../lib/lang';
import { currentUser } from '../lib/session';

export default async function Home() {
  if (await currentUser()) redirect('/dashboard');
  const { t } = await getT();
  return (
    <section className="grid items-center gap-10 py-10 md:grid-cols-[1.1fr_1fr] md:py-20">
      <div>
        <p className="mb-4 text-sm font-semibold tracking-wide text-gold">{t('app.tagline')}</p>
        <h1 className="text-4xl leading-tight font-semibold text-balance md:text-5xl">{t('home.title')}</h1>
        <p className="mt-5 max-w-xl text-lg text-muted">{t('home.text')}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/sign-up" className="btn">
            {t('home.cta')}
          </Link>
          <Link href="/sign-in" className="btn-ghost">
            {t('home.haveAccount')}
          </Link>
        </div>
      </div>
      <ul className="card grid gap-4">
        {(['home.point1', 'home.point2', 'home.point3'] as const).map((key) => (
          <li key={key} className="flex gap-3">
            <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-gold" />
            <span>{t(key)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
