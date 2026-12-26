import Link from 'next/link';
import type { Plan } from '../../../lib/catalog';
import type { Key, Lang } from '../../../lib/i18n';

interface Props {
  plan: Plan;
  lang: Lang;
  t: (key: Key) => string;
  ctaHref: string;
  headingLevel?: 'h2' | 'h3';
}

/** One plan. A price appears as soon as priceMonthly is set in lib/catalog.ts. */
export function PlanCard({ plan, lang, t, ctaHref, headingLevel: Heading = 'h3' }: Props) {
  const price =
    plan.priceMonthly === null
      ? null
      : new Intl.NumberFormat(lang === 'ar' ? 'ar-SA' : 'en-US').format(plan.priceMonthly);
  return (
    <article
      className={`relative flex flex-col rounded-2xl border p-6 ${
        plan.highlighted ? 'border-gold bg-panel shadow-[0_0_0_1px_var(--color-gold)]' : 'border-line bg-panel/80'
      }`}
      data-plan-id={plan.id}
    >
      {plan.highlighted ? (
        <span className="absolute -top-3 start-6 rounded-full bg-gold px-3 py-1 text-xs font-semibold text-ink">
          {t('pricing.popular')}
        </span>
      ) : null}
      <Heading className="text-lg font-semibold">{plan.name[lang]}</Heading>
      <p className="mt-1.5 text-sm text-muted">{plan.summary[lang]}</p>
      <p className="mt-5 text-2xl font-semibold">
        {price === null ? (
          <span className="text-lg text-gold">{t('pricing.soon')}</span>
        ) : (
          <>
            {price} <span className="text-sm font-normal text-muted">{t('pricing.perMonth')}</span>
          </>
        )}
      </p>
      <ul className="mt-5 grid flex-1 content-start gap-2.5 text-sm">
        {plan.features.map((feature) => (
          <li key={feature.en} className="flex gap-2.5">
            <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-gold" />
            {feature[lang]}
          </li>
        ))}
      </ul>
      <Link href={ctaHref} className={`mt-6 ${plan.highlighted ? 'btn' : 'btn-ghost'}`}>
        {t('pricing.cta')}
      </Link>
    </article>
  );
}
