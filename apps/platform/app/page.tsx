import Link from 'next/link';
import { plans, products } from '../lib/catalog';
import { getT } from '../lib/lang';
import { actionHref, galleryTemplates, useTemplateHref } from '../lib/marketing';
import { currentUser } from '../lib/session';
import { Glyph } from './components/marketing/glyph';
import { PlanCard } from './components/marketing/plan-card';
import { MoreCard, ProductCard } from './components/marketing/product-card';
import { SectionHeading } from './components/marketing/section-heading';
import { TemplateCard } from './components/marketing/template-card';

export default async function Home() {
  const signedIn = Boolean(await currentUser());
  const { lang, t } = await getT();
  const templates = galleryTemplates();
  const n = templates.length;
  const featured = templates.filter((template) => template.featured).slice(0, 6);
  const start = actionHref('start', signedIn).href;
  const product = (slug: string) => products.find((p) => p.slug === slug)!;

  const ecosystem = [
    { icon: 'erp' as const, label: product('erp').name[lang], href: '/products/erp' },
    { icon: 'builder' as const, label: product('website-builder').name[lang], href: '/products/website-builder' },
    { icon: 'templates' as const, label: t('home.eco.templates', { n }), href: '/templates' },
    { icon: 'themes' as const, label: product('themes').name[lang], href: '/products/themes' },
  ];

  return (
    <>
      <section
        className="grid items-center gap-12 py-12 md:py-20 lg:grid-cols-[1.05fr_1fr]"
        aria-labelledby="hero-title"
      >
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-sm font-medium text-gold-strong">
            <span aria-hidden className="size-1.5 rounded-full bg-gold" />
            {t('home.eyebrow')}
          </p>
          <h1 id="hero-title" className="text-4xl leading-[1.1] font-semibold text-balance md:text-6xl">
            {t('home.title')}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">{t('home.text')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/products" className="btn">
              {t('home.exploreProducts')}
            </Link>
            <Link href="/templates" className="btn-ghost">
              {t('home.browseTemplates', { n })}
            </Link>
          </div>
          {signedIn ? (
            <Link
              href="/dashboard"
              className="mt-5 inline-block text-sm text-muted underline-offset-4 hover:text-gold-strong hover:underline"
            >
              {t('nav.dashboard')}
            </Link>
          ) : (
            <Link
              href="/sign-in"
              className="mt-5 inline-block text-sm text-muted underline-offset-4 hover:text-gold-strong hover:underline"
            >
              {t('home.haveAccount')}
            </Link>
          )}
        </div>

        <div className="card relative overflow-hidden" aria-labelledby="eco-title">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -end-24 size-64 rounded-full bg-gold/15 blur-3xl"
          />
          <h2 id="eco-title" className="text-sm font-semibold tracking-wide text-gold uppercase">
            {t('home.eco.title')}
          </h2>
          <ul className="mt-5 grid grid-cols-2 gap-3">
            {ecosystem.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex h-full flex-col gap-3 rounded-xl border border-line bg-raised/70 p-4 transition hover:border-gold/70"
                >
                  <span className="text-gold">
                    <Glyph name={item.icon} />
                  </span>
                  <span className="text-sm font-medium">{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-gold text-ink">
              <Glyph name="leads" className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">{t('home.eco.leads')}</p>
              <p className="text-sm text-muted">{t('home.eco.leadsText')}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12" aria-labelledby="products-title">
        <SectionHeading id="products-title" title={t('home.products.title')} text={t('home.products.text')} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((item) => (
            <ProductCard key={item.slug} product={item} lang={lang} t={t} />
          ))}
          <MoreCard t={t} />
        </div>
      </section>

      <section className="py-12" aria-labelledby="how-title">
        <SectionHeading id="how-title" title={t('home.how.title')} />
        <ol className="grid gap-4 md:grid-cols-3">
          {([1, 2, 3] as const).map((step) => (
            <li key={step} className="relative rounded-2xl border border-line bg-panel/60 p-6">
              <span className="mb-4 grid size-10 place-items-center rounded-full border border-gold text-sm font-semibold text-gold">
                {step}
              </span>
              <h3 className="font-semibold">{t(`home.how.${step}`)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t(`home.how.${step}text`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="py-12" aria-labelledby="templates-title">
        <SectionHeading
          id="templates-title"
          title={t('home.templates.title')}
          text={t('home.templates.text')}
          action={
            <Link href="/templates" className="btn-ghost">
              {t('home.templates.viewAll', { n })}
            </Link>
          }
        />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((template) => (
            <TemplateCard
              key={template.id}
              template={template}
              lang={lang}
              t={t}
              useHref={useTemplateHref(template.id, signedIn)}
            />
          ))}
        </div>
      </section>

      <section className="py-12" aria-labelledby="plans-title">
        <SectionHeading
          id="plans-title"
          title={t('home.plans.title')}
          text={t('home.plans.text')}
          action={
            <Link href="/pricing" className="btn-ghost">
              {t('home.plans.compare')}
            </Link>
          }
        />
        <div className="grid gap-5 md:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} lang={lang} t={t} ctaHref={start} />
          ))}
        </div>
      </section>
    </>
  );
}
