import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { productBySlug, products } from '../../../lib/catalog';
import { getT } from '../../../lib/lang';
import { actionHref, galleryTemplates } from '../../../lib/marketing';
import { currentUser } from '../../../lib/session';
import { Glyph } from '../../components/marketing/glyph';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await getT();
  const product = productBySlug((await params).slug);
  return { title: product?.name[lang] };
}

export default async function ProductPage({ params }: Props) {
  const product = productBySlug((await params).slug);
  if (!product) notFound();
  // A product with a page of its own elsewhere (Templates → /templates).
  if (product.href && product.href !== `/products/${product.slug}`) redirect(product.href);
  const { lang, t } = await getT();
  const signedIn = Boolean(await currentUser());
  const action = actionHref(product.action.to, signedIn);
  const others = products.filter((p) => p.slug !== product.slug);

  return (
    <>
      <nav className="pt-8 text-sm">
        <Link href="/products" className="text-muted hover:text-gold-strong">
          <span aria-hidden className="inline-block rtl:-scale-x-100">
            ←
          </span>{' '}
          {t('product.back')}
        </Link>
      </nav>
      <section className="grid gap-10 py-8 lg:grid-cols-[1.2fr_1fr]" aria-labelledby="product-title">
        <div>
          <span className="mb-5 grid size-14 place-items-center rounded-2xl border border-gold/40 bg-gold/10 text-gold">
            <Glyph name={product.icon} className="size-7" />
          </span>
          <h1 id="product-title" className="text-4xl font-semibold md:text-5xl">
            {product.name[lang]}
          </h1>
          <p className="mt-4 text-xl text-fg/90">{product.tagline[lang]}</p>
          <p className="mt-4 max-w-2xl leading-relaxed text-muted">{product.description[lang]}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {product.status === 'live' ? (
              action.external ? (
                <a href={action.href} className="btn" rel="noopener" target="_blank">
                  {product.action.label[lang]}
                </a>
              ) : (
                <Link href={action.href} className="btn">
                  {product.action.label[lang]}
                </Link>
              )
            ) : (
              <span className="btn pointer-events-none opacity-60">{t('common.soon')}</span>
            )}
            {product.category === 'web' ? (
              <Link href="/templates" className="btn-ghost">
                {t('home.browseTemplates', { n: galleryTemplates().length })}
              </Link>
            ) : null}
          </div>
        </div>
        <div className="card">
          <h2 className="mb-4 text-sm font-semibold tracking-wide text-gold uppercase">{t('product.features')}</h2>
          <ul className="grid gap-3.5">
            {product.features.map((feature) => (
              <li key={feature.en} className="flex gap-3">
                <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-gold" />
                <span>{feature[lang]}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {product.slug === 'themes' ? <ThemePacks /> : null}

      <section className="py-10" aria-labelledby="others-title">
        <h2 id="others-title" className="mb-5 text-xl font-semibold">
          {t('products.title')}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {others.map((other) => (
            <li key={other.slug}>
              <Link
                href={other.href ?? `/products/${other.slug}`}
                className="flex items-center gap-3 rounded-xl border border-line bg-panel/70 p-4 transition hover:border-gold/70"
              >
                <span className="text-gold">
                  <Glyph name={other.icon} />
                </span>
                <span className="font-medium">{other.name[lang]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** Each design's theme pack: palette and the English and Arabic type pairing, from its manifest. */
async function ThemePacks() {
  const { lang, t } = await getT();
  const templates = galleryTemplates();
  return (
    <section className="py-10" aria-labelledby="packs-title">
      <h2 id="packs-title" className="mb-6 text-2xl font-semibold">
        {t('themes.packs')}
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map((template) => (
          <li
            key={template.id}
            className="rounded-2xl border border-line bg-panel/80 p-5"
            data-theme-pack={template.id}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-lg font-semibold">{template.name[lang]}</h3>
              <Link href={`/templates/${template.id}`} className="text-sm text-gold hover:text-gold-strong">
                {t('themes.preview')}
              </Link>
            </div>
            <p className="mt-4 text-xs text-muted">{t('themes.palette')}</p>
            <ul className="mt-1.5 flex overflow-hidden rounded-lg border border-line">
              {Object.entries(template.colors).map(([name, color]) => (
                <li key={name} className="h-9 flex-1" style={{ background: color }} title={`${name} ${color}`}>
                  <span className="sr-only">
                    {name} {color}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted">{t('themes.fonts')}</p>
            <p className="mt-1 text-sm">
              {template.fonts.en.heading} / {template.fonts.en.body}
            </p>
            <p className="text-sm" lang="ar" dir="rtl">
              {template.fonts.ar.heading} / {template.fonts.ar.body}
            </p>
          </li>
        ))}
      </ul>
      <div className="card mt-6">
        <h3 className="text-lg font-semibold">{t('themes.wordpress')}</h3>
        <p className="mt-2 max-w-3xl text-muted">{t('themes.wordpressText')}</p>
      </div>
    </section>
  );
}
