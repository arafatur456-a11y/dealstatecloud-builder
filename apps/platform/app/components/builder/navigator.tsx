'use client';
/** The sections drawer: every section of the page in order, to find, reorder, hide, copy or delete. */
import { useState } from 'react';
import type { SectionDef, SectionInstance } from '@dsb/schema';
import { problemsAt, type Path } from '../../../lib/builder-model';
import type { Lang } from '../../../lib/i18n';
import type { SectionAction } from './canvas-overlay';
import { useBuilder } from './context';
import { Icon } from './icons';

/** A section's own words, to tell two of a kind apart. */
export function summary(section: SectionInstance, lang: Lang): string {
  for (const key of ['title', 'headline', 'name', 'eyebrow']) {
    const value = section.data[key] as Record<string, string> | undefined;
    if (value && typeof value === 'object' && (value[lang] || value.en)) return value[lang] || value.en || '';
  }
  return '';
}

export function Navigator({
  sections,
  defs,
  sectionsPath,
  selected,
  note,
  onSelect,
  onAction,
  onToggle,
  onDrop,
  onAdd,
  onClose,
}: {
  sections: SectionInstance[];
  defs: Map<string, SectionDef>;
  sectionsPath: Path;
  selected: string | null;
  note: string | null;
  onSelect: (uid: string) => void;
  onAction: (action: SectionAction, uid: string) => void;
  onToggle: (uid: string, enabled: boolean) => void;
  /** Puts a section before the one at this index. */
  onDrop: (uid: string, index: number) => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  const { t, lang, problems } = useBuilder();
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const tool =
    'grid size-7 place-items-center rounded-md text-muted hover:bg-raised hover:text-fg disabled:pointer-events-none disabled:opacity-30';
  return (
    <aside
      aria-label={t('navigator.title')}
      data-navigator
      className="absolute inset-y-0 end-0 z-20 flex w-72 max-w-full flex-col border-s border-line bg-panel shadow-2xl lg:static lg:shadow-none"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h2 className="text-sm font-semibold">{t('navigator.title')}</h2>
        <button type="button" className={tool} title={t('close')} aria-label={t('close')} onClick={onClose}>
          <Icon name="close" className="size-4" />
        </button>
      </div>
      <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3">
        {note ? <p className="text-xs text-muted">{note}</p> : null}
        {sections.length ? null : <p className="text-sm text-muted">{t('sections.empty')}</p>}
        <ol className="grid gap-1.5" data-section-list>
          {sections.map((section, index) => {
            const def = defs.get(section.type);
            const bad = problemsAt(problems, [...sectionsPath, index]).length > 0;
            return (
              <li
                key={section.uid}
                data-section={section.uid}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', '');
                  setDragged(section.uid);
                }}
                onDragOver={(e) => {
                  if (!dragged) return;
                  e.preventDefault();
                  const box = e.currentTarget.getBoundingClientRect();
                  setOver(e.clientY < box.top + box.height / 2 ? index : index + 1);
                }}
                onDragEnd={() => {
                  setDragged(null);
                  setOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged && over !== null) onDrop(dragged, over);
                  setDragged(null);
                  setOver(null);
                }}
                className={`rounded-lg border bg-raised/40 transition ${selected === section.uid ? 'border-gold' : bad ? 'border-danger/60' : 'border-line'} ${section.enabled ? '' : 'opacity-60'} ${over === index && dragged ? 'shadow-[0_-3px_0_#3f8cff]' : ''} ${over === index + 1 && dragged && index === sections.length - 1 ? 'shadow-[0_3px_0_#3f8cff]' : ''}`}
              >
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 pt-2 text-start"
                  data-edit-section={section.uid}
                  aria-current={selected === section.uid || undefined}
                  onClick={() => onSelect(section.uid)}
                >
                  <span className="cursor-grab text-muted select-none" title={t('section.drag')} aria-hidden>
                    ⋮⋮
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {def?.label[lang] ?? section.type}
                      {bad ? (
                        <span
                          className="ms-1.5 inline-block size-2 rounded-full bg-danger"
                          title={t('section.problems')}
                        />
                      ) : null}
                      {section.enabled ? null : (
                        <span className="ms-1.5 text-xs text-muted">({t('section.hidden')})</span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted">{summary(section, lang)}</span>
                  </span>
                </button>
                <div className="flex justify-end gap-0.5 px-1.5 pb-1">
                  <button
                    type="button"
                    className={tool}
                    title={section.enabled ? t('section.hide') : t('section.show')}
                    aria-label={section.enabled ? t('section.hide') : t('section.show')}
                    aria-pressed={!section.enabled}
                    data-toggle-section={section.uid}
                    onClick={() => onToggle(section.uid, !section.enabled)}
                  >
                    <Icon name={section.enabled ? 'eye' : 'eyeOff'} className="size-4" />
                  </button>
                  <button
                    type="button"
                    className={tool}
                    title={t('section.up')}
                    aria-label={t('section.up')}
                    data-move-up={section.uid}
                    disabled={index === 0}
                    onClick={() => onAction('up', section.uid)}
                  >
                    <Icon name="up" className="size-4" />
                  </button>
                  <button
                    type="button"
                    className={tool}
                    title={t('section.down')}
                    aria-label={t('section.down')}
                    data-move-down={section.uid}
                    disabled={index === sections.length - 1}
                    onClick={() => onAction('down', section.uid)}
                  >
                    <Icon name="down" className="size-4" />
                  </button>
                  <button
                    type="button"
                    className={tool}
                    title={t('section.duplicate')}
                    aria-label={t('section.duplicate')}
                    data-duplicate-section={section.uid}
                    disabled={!def?.repeatable}
                    onClick={() => onAction('duplicate', section.uid)}
                  >
                    <Icon name="copy" className="size-4" />
                  </button>
                  <button
                    type="button"
                    className={`${tool} hover:!text-danger`}
                    title={t('section.delete')}
                    aria-label={t('section.delete')}
                    data-delete-section={section.uid}
                    onClick={() => onAction('delete', section.uid)}
                  >
                    <Icon name="trash" className="size-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" className="btn-ghost w-full !py-2 text-sm" data-add-section onClick={onAdd}>
          <Icon name="plus" className="size-4" />
          {t('sections.add')}
        </button>
      </div>
    </aside>
  );
}
