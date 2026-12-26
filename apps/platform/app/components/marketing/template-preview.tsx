'use client';

import { useState } from 'react';
import type { Lang } from '../../../lib/i18n';

interface Props {
  base: string;
  initialLang: Lang;
  title: string;
  labels: { lang: string; device: string; desktop: string; mobile: string; openTab: string };
}

/** The design's demo in a frame, in either language, at desktop or phone width. */
export function TemplatePreview({ base, initialLang, title, labels }: Props) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const src = `${base}/${lang}/`;
  const toggle = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm transition ${active ? 'bg-gold font-semibold text-ink' : 'text-muted hover:text-gold-strong'}`;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex flex-wrap gap-3">
          <div role="group" aria-label={labels.lang} className="flex rounded-xl border border-line p-1">
            {(['en', 'ar'] as const).map((value) => (
              <button
                key={value}
                type="button"
                lang={value}
                aria-pressed={lang === value}
                className={toggle(lang === value)}
                onClick={() => setLang(value)}
              >
                {value === 'en' ? 'English' : 'العربية'}
              </button>
            ))}
          </div>
          <div role="group" aria-label={labels.device} className="flex rounded-xl border border-line p-1">
            {(['desktop', 'mobile'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={device === value}
                className={toggle(device === value)}
                onClick={() => setDevice(value)}
              >
                {labels[value]}
              </button>
            ))}
          </div>
        </div>
        <a href={src} target="_blank" rel="noopener" className="text-sm text-gold hover:text-gold-strong">
          {labels.openTab}
        </a>
      </div>
      <div className="bg-ink/60 p-0 sm:p-4">
        <iframe
          key={src}
          src={src}
          title={title}
          className={`mx-auto block h-[75vh] min-h-[32rem] w-full border-0 bg-white transition-[max-width] sm:rounded-xl ${
            device === 'mobile' ? 'max-w-[390px]' : 'max-w-full'
          }`}
        />
      </div>
    </div>
  );
}
