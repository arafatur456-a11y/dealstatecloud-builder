import type { Metadata } from 'next';
import { plans } from '../../lib/catalog';
import { getT } from '../../lib/lang';
import { actionHref } from '../../lib/marketing';
import { currentUser } from '../../lib/session';
import { PlanCard } from '../components/marketing/plan-card';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('pricing.title') };
}

export default async function PricingPage() {
  const { lang, t } = await getT();
  const start = actionHref('start', Boolean(await currentUser())).href;
  return (
    <section className="py-10 md:py-14" aria-labelledby="pricing-title">
      <h1 id="pricing-title" className="text-4xl font-semibold md:text-5xl">
        {t('pricing.title')}
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">{t('pricing.text')}</p>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} lang={lang} t={t} ctaHref={start} headingLevel="h2" />
        ))}
      </div>
      <p className="mt-8 text-sm text-muted">{t('pricing.note')}</p>
    </section>
  );
}
