import Link from 'next/link';
import type { Product } from '../../../lib/catalog';
import type { Key, Lang } from '../../../lib/i18n';
import { Glyph } from './glyph';

interface Props {
  product: Product;
  lang: Lang;
  t: (key: Key) => string;
  headingLevel?: 'h2' | 'h3';
}

export function ProductCard({ product, lang, t, headingLevel: Heading = 'h3' }: Props) {
  const href = product.href ?? `/products/${product.slug}`;
  return (
    <article className="group relative flex flex-col rounded-2xl border border-line bg-panel/80 p-6 transition hover:border-gold/70">
      <div className="mb-5 flex items-center justify-between">
        <span className="grid size-12 place-items-center rounded-xl border border-gold/40 bg-gold/10 text-gold">
          <Glyph name={product.icon} />
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            product.status === 'live' ? 'bg-ok/15 text-ok' : 'bg-raised text-muted'
          }`}
        >
          {t(product.status === 'live' ? 'common.available' : 'common.soon')}
        </span>
      </div>
      <Heading className="text-lg font-semibold">
        <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
          {product.name[lang]}
        </Link>
      </Heading>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{product.tagline[lang]}</p>
      <span aria-hidden className="mt-5 text-sm font-medium text-gold transition group-hover:text-gold-strong">
        {t('common.learnMore')} <span className="inline-block rtl:-scale-x-100">→</span>
      </span>
    </article>
  );
}

/** The roadmap slot after the products: future products appear before it. */
export function MoreCard({ t }: { t: (key: Key) => string }) {
  return (
    <div className="col-span-full flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-line px-6 py-5 text-muted">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line">
        <Glyph name="plus" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-fg">{t('home.products.more')}</p>
        <p className="mt-1 text-sm leading-relaxed">{t('home.products.moreText')}</p>
      </div>
    </div>
  );
}
