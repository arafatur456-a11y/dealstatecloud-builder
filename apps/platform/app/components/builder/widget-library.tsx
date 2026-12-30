'use client';
/** What can be added to the page: a search, simple elements, and whole sections. Drag one, or click it. */
import { useMemo, useState } from 'react';
import type { PageKey, SectionDef, SectionInstance, TemplateManifest } from '@dsb/schema';
import { addableSections } from '../../../lib/builder-model';
import { groupWidgets, matches, resolveWidget, WIDGETS, type Widget } from '../../../lib/widget-catalog';
import type { Payload } from './canvas-overlay';
import { useBuilder } from './context';
import { Icon } from './icons';

/** One of the design's own sections, offered as it is. */
export const ownWidget = (def: SectionDef): Widget => ({
  id: `own:${def.type}`,
  group: 'layout',
  label: def.label,
  icon: 'section',
  types: [def.type],
});

const COVERED = new Set(WIDGETS.flatMap((w) => w.types ?? []));

export function WidgetLibrary({
  manifest,
  page,
  sections,
  place,
  onAdd,
  onCancelPlace,
  onDrag,
}: {
  manifest: TemplateManifest;
  page: PageKey;
  sections: SectionInstance[];
  /** Set after "add above / below": the next widget goes there. */
  place: string | null;
  onAdd: (widget: Widget) => void;
  onCancelPlace: () => void;
  onDrag: (payload: Payload | null, widget?: Widget) => void;
}) {
  const { t, lang } = useBuilder();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const found = groupWidgets(lang, query)
      .map((group) => ({
        ...group,
        items: group.items.filter((widget) => resolveWidget(widget, manifest, page, sections)),
      }))
      .filter((group) => group.items.length);
    const own = addableSections(manifest, page, sections)
      .filter((def) => !def.type.startsWith('dsb-') && !COVERED.has(def.type))
      .filter((def) => matches(query, def.label.en, def.label.ar, def.type.replace(/-/g, ' ')))
      .map(ownWidget);
    return own.length ? [...found, { id: 'design', label: t('library.design'), items: own }] : found;
  }, [lang, query, manifest, page, sections, t]);

  return (
    <div className="grid content-start gap-4" data-library>
      {place ? (
        <div className="flex items-center gap-2 rounded-lg border border-gold/60 bg-gold/10 p-2.5 text-sm">
          <span className="flex-1">{place}</span>
          <button type="button" className="text-xs text-muted hover:text-fg" onClick={onCancelPlace}>
            {t('cancel')}
          </button>
        </div>
      ) : (
        <p className="text-xs text-muted">{t('library.help')}</p>
      )}
      <label className="relative block">
        <span className="sr-only">{t('library.search')}</span>
        <Icon name="search" className="absolute top-2.5 start-3 size-4 text-muted" />
        <input
          type="search"
          data-widget-search
          value={query}
          placeholder={t('library.search')}
          className="w-full rounded-lg border border-line bg-raised py-2 ps-9 pe-3 text-sm outline-none focus:border-gold focus:ring-2 focus:ring-gold/30"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {groups.length ? null : <p className="text-sm text-muted">{t('library.nothing')}</p>}
      {groups.map((group) => (
        <section key={group.id} className="grid gap-2" aria-label={group.label}>
          <h3 className="text-xs font-semibold tracking-wide text-muted">{group.label}</h3>
          <ul className="grid grid-cols-2 gap-2">
            {group.items.map((widget) => (
              <li key={widget.id}>
                <button
                  type="button"
                  draggable
                  data-widget={widget.id}
                  className="flex h-full min-h-20 w-full cursor-grab flex-col items-center justify-center gap-2 rounded-xl border border-line bg-raised/50 px-2 py-3 text-center text-xs leading-tight transition hover:-translate-y-0.5 hover:border-gold hover:text-gold active:cursor-grabbing motion-reduce:transform-none"
                  onClick={() => onAdd(widget)}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', '');
                    e.dataTransfer.effectAllowed = 'copy';
                    onDrag({ widget: widget.id, ...(widget.element ? { element: widget.element } : {}) }, widget);
                  }}
                  onDragEnd={() => onDrag(null)}
                >
                  <Icon name={widget.icon} className="size-6" />
                  {widget.label[lang]}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
