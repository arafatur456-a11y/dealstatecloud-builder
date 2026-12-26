import type { Metadata } from 'next';
import { productCategories, products } from '../../lib/catalog';
import { getT } from '../../lib/lang';
import { FilterTabs } from '../components/marketing/filter-tabs';
import { MoreCard, ProductCard } from '../components/marketing/product-card';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('products.title') };
}

type Filter = (typeof productCategories)[number]['id'];

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { lang, t } = await getT();
  const asked = (await searchParams).filter;
  const filter: Filter = productCategories.some((c) => c.id === asked) ? (asked as Filter) : 'all';
  const matches = (id: Filter) =>
    products.filter((product) =>
      id === 'all'
        ? true
        : id === 'soon'
          ? product.status === 'soon'
          : product.category === id && product.status === 'live',
    );
  const shown = matches(filter);
  return (
    <section className="py-10 md:py-14" aria-labelledby="products-title">
      <h1 id="products-title" className="text-4xl font-semibold md:text-5xl">
        {t('products.title')}
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">{t('products.text')}</p>
      <div className="mt-8 mb-8">
        <FilterTabs
          label={t('products.filter')}
          base="/products"
          current={filter}
          tabs={productCategories.map((c) => ({ id: c.id, label: c.label[lang], count: matches(c.id).length }))}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((product) => (
          <ProductCard key={product.slug} product={product} lang={lang} t={t} headingLevel="h2" />
        ))}
        {filter === 'all' || filter === 'soon' ? <MoreCard t={t} /> : null}
      </div>
    </section>
  );
}
