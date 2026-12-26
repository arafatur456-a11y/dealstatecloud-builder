import type { Metadata } from 'next';
import { templateFilters } from '../../lib/catalog';
import { getT } from '../../lib/lang';
import { galleryTemplates, matchesFilter, useTemplateHref, type TemplateFilter } from '../../lib/marketing';
import { currentUser } from '../../lib/session';
import { FilterTabs } from '../components/marketing/filter-tabs';
import { TemplateCard } from '../components/marketing/template-card';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('templates.title') };
}

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { lang, t } = await getT();
  const signedIn = Boolean(await currentUser());
  const asked = (await searchParams).filter;
  const filter: TemplateFilter = templateFilters.some((f) => f.id === asked) ? (asked as TemplateFilter) : 'all';
  const templates = galleryTemplates();
  const shown = templates.filter((template) => matchesFilter(template, filter));
  return (
    <section className="py-10 md:py-14" aria-labelledby="templates-title">
      <h1 id="templates-title" className="text-4xl font-semibold md:text-5xl">
        {t('templates.title')}
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">{t('templates.text', { n: templates.length })}</p>
      <div className="mt-8 mb-8 flex flex-wrap items-center justify-between gap-4">
        <FilterTabs
          label={t('templates.filter')}
          base="/templates"
          current={filter}
          tabs={templateFilters.map((f) => ({
            id: f.id,
            label: f.label[lang],
            count: templates.filter((template) => matchesFilter(template, f.id)).length,
          }))}
        />
        <p className="text-sm text-muted" aria-live="polite">
          {t('templates.count', { n: shown.length })}
        </p>
      </div>
      {shown.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((template, index) => (
            <TemplateCard
              key={template.id}
              template={template}
              lang={lang}
              t={t}
              useHref={useTemplateHref(template.id, signedIn)}
              headingLevel="h2"
              priority={index < 3}
            />
          ))}
        </div>
      ) : (
        <p className="card text-muted">{t('templates.empty')}</p>
      )}
    </section>
  );
}
