import Image from 'next/image';
import Link from 'next/link';
import type { Key, Lang } from '../../../lib/i18n';
import type { GalleryTemplate } from '../../../lib/marketing';

interface Props {
  template: GalleryTemplate;
  lang: Lang;
  t: (key: Key) => string;
  useHref: string;
  headingLevel?: 'h2' | 'h3';
  /** The first cards on a page load eagerly. */
  priority?: boolean;
}

export function TemplateCard({ template, lang, t, useHref, headingLevel: Heading = 'h3', priority }: Props) {
  const name = template.name[lang];
  const palette = ['primary', 'accent', 'surface', 'text'].map((key) => template.colors[key]).filter(Boolean);
  return (
    <article
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-panel/80 transition hover:border-gold/70"
      data-template-id={template.id}
    >
      <Link
        href={`/templates/${template.id}`}
        className="relative block aspect-[16/10] overflow-hidden border-b border-line bg-raised"
        tabIndex={-1}
        aria-hidden
      >
        <Image
          src={template.thumbnail}
          alt=""
          fill
          sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
          className="object-cover object-top transition duration-500 group-hover:scale-[1.03]"
          priority={priority}
        />
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs font-medium">
          <span className="rounded-full bg-gold/15 px-2.5 py-1 text-gold-strong">
            {t(template.category === 'developer' ? 'templates.developer' : 'templates.agent')}
          </span>
          <span className="rounded-full bg-raised px-2.5 py-1 text-fg">{t('templates.bilingual')}</span>
          {template.tags.includes('luxury') ? (
            <span className="rounded-full border border-gold/40 px-2.5 py-1 text-gold">{t('templates.luxury')}</span>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-3">
          <Heading className="text-lg font-semibold">{name}</Heading>
          <span aria-hidden className="flex overflow-hidden rounded-full border border-line">
            {palette.map((color) => (
              <span key={color} className="size-3.5" style={{ background: color }} />
            ))}
          </span>
        </div>
        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{template.description[lang]}</p>
        <div className="mt-5 grid grid-cols-2 gap-2 text-sm">
          <Link
            href={`/templates/${template.id}`}
            className="btn-ghost px-3"
            aria-label={`${t('templates.preview')}: ${name}`}
          >
            {t('templates.preview')}
          </Link>
          <Link href={useHref} className="btn px-3" aria-label={`${t('templates.use')}: ${name}`}>
            {t('templates.use')}
          </Link>
        </div>
      </div>
    </article>
  );
}
