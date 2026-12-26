import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { demoBase } from '../../../lib/demo';
import { getT } from '../../../lib/lang';
import { galleryTemplates, useTemplateHref } from '../../../lib/marketing';
import { currentUser } from '../../../lib/session';
import { TemplatePreview } from '../../components/marketing/template-preview';

type Props = { params: Promise<{ templateId: string }> };

const find = async (params: Props['params']) => {
  const { templateId } = await params;
  return galleryTemplates().find((template) => template.id === templateId);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, t } = await getT();
  const template = await find(params);
  return { title: template ? `${template.name[lang]} · ${t('templates.title')}` : undefined };
}

export default async function TemplatePage({ params }: Props) {
  const template = await find(params);
  if (!template) notFound();
  const { lang, t } = await getT();
  const signedIn = Boolean(await currentUser());
  const name = template.name[lang];
  return (
    <section className="py-8" aria-labelledby="template-title">
      <nav className="mb-5 text-sm">
        <Link href="/templates" className="text-muted hover:text-gold-strong">
          <span aria-hidden className="inline-block rtl:-scale-x-100">
            ←
          </span>{' '}
          {t('template.back')}
        </Link>
      </nav>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
        <div className="max-w-2xl">
          <div className="mb-2 flex flex-wrap gap-1.5 text-xs font-medium">
            <span className="rounded-full bg-gold/15 px-2.5 py-1 text-gold-strong">
              {t(template.category === 'developer' ? 'templates.developer' : 'templates.agent')}
            </span>
            <span className="rounded-full bg-raised px-2.5 py-1">{t('templates.bilingual')}</span>
            {template.tags.includes('luxury') ? (
              <span className="rounded-full border border-gold/40 px-2.5 py-1 text-gold">{t('templates.luxury')}</span>
            ) : null}
          </div>
          <h1 id="template-title" className="text-3xl font-semibold md:text-4xl">
            {name}
          </h1>
          <p className="mt-2 text-muted">{template.description[lang]}</p>
        </div>
        <div className="grid gap-2 text-end">
          <Link href={useTemplateHref(template.id, signedIn)} className="btn">
            {t('templates.use')}
          </Link>
          <p className="max-w-xs text-xs text-muted">{t('template.handoff')}</p>
        </div>
      </div>
      <TemplatePreview
        base={demoBase(template.id)}
        initialLang={lang}
        title={t('template.frame', { name })}
        labels={{
          lang: t('template.lang'),
          device: t('template.device'),
          desktop: t('template.desktop'),
          mobile: t('template.mobile'),
          openTab: t('template.openTab'),
        }}
      />
    </section>
  );
}
