'use client';
/** The panel for what is selected on the page: its content, its look, and further settings. */
import { useState, type ReactNode } from 'react';
import type { ElementStyle, FieldDef, SectionDef, SectionInstance } from '@dsb/schema';
import { problemsAt, type Path } from '../../../lib/builder-model';
import {
  ELEMENT_FIELDS,
  fieldValue,
  setElement,
  setField,
  setStyle,
  styleOf,
  targetOf,
  type Selection,
} from '../../../lib/editor-model';
import { COLUMNS, type ColumnWidget } from '../../../lib/widget-catalog';
import { useBuilder } from './context';
import { Field } from './fields';
import { Icon, type IconName } from './icons';
import { AlignButtons, StyleControls } from './style-controls';

type Tab = 'content' | 'style' | 'advanced';
export type ItemAction = 'up' | 'down' | 'duplicate' | 'delete';

interface Props {
  section: SectionInstance;
  sectionPath: Path;
  def: SectionDef;
  selection: Selection;
  fonts: string[];
  swatches: string[];
  /** Other ids on the page (an anchor must be the only one of its name). */
  taken: string[];
  onSelect: (selection: Selection | null) => void;
  /** Replaces the section; changes with the same key within a moment are one undo step. */
  onSection: (next: SectionInstance, key: string | null) => void;
  /** Changes a value outside the section (a form's own texts). */
  onConfig: (path: Path, value: unknown) => void;
  onAction: (action: ItemAction) => void;
  onItem: (action: ItemAction, list: string, index: number) => void;
}

function ActionButton({
  icon,
  label,
  name,
  danger,
  disabled,
  onClick,
}: {
  icon: IconName;
  label: string;
  name: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-do={name}
      disabled={disabled}
      className={`flex items-center justify-center gap-1.5 rounded-lg border border-line px-2 py-2 text-xs transition hover:border-gold disabled:opacity-40 ${danger ? 'text-danger hover:border-danger' : ''}`}
      onClick={onClick}
    >
      <Icon name={icon} className="size-4" />
      {label}
    </button>
  );
}

export function Inspector(props: Props) {
  const { section, sectionPath, def, selection, onSelect, onSection, onConfig, onAction, onItem } = props;
  const { t, lang, config, problems } = useBuilder();
  const [tab, setTab] = useState<Tab>('content');
  const key = selection.key;
  const target = key === undefined ? null : targetOf(config, sectionPath, section, def, key);
  const item = target?.item;
  const leaf = target && !(item && target.def === item.def) ? target.def : null;
  const widget =
    section.type === COLUMNS && item
      ? (((fieldValue(section, def, 'items') as Record<string, unknown>[])[item.index]?.widget as ColumnWidget) ?? null)
      : null;
  const sectionName = def.label[lang];
  const options = def.fields.items?.kind === 'list' ? def.fields.items.item.widget : undefined;
  const widgetName =
    options?.kind === 'select' ? options.options.find((o) => o.value === widget)?.label[lang] : undefined;
  const name = !target
    ? sectionName
    : (widgetName ??
      (item ? `${item.def.itemLabel?.[lang] ?? item.def.label[lang]} ${item.index + 1}` : target.def.label[lang]));

  /* ---------- content ---------- */

  const field = (fieldDef: FieldDef, fieldName: string) => (
    <Field
      key={`${section.uid}-${fieldName}`}
      def={fieldDef}
      value={fieldValue(section, def, fieldName)}
      path={[...sectionPath, 'data', fieldName]}
      onChange={(v) => onSection(setField(section, def, fieldName, v), `${section.uid}.${fieldName}`)}
    />
  );

  let content: ReactNode;
  if (!target)
    content = (
      <div className="grid gap-5" data-section-editor={section.uid}>
        {def.description ? <p className="text-xs text-muted">{def.description[lang]}</p> : null}
        {Object.entries(def.fields).map(([fieldName, fieldDef]) => field(fieldDef, fieldName))}
      </div>
    );
  else if (key!.startsWith('@forms.'))
    content = (
      <div className="grid gap-5" data-element-editor={key}>
        <p className="rounded-lg bg-raised/60 p-3 text-xs text-muted">{t('inspector.formNote')}</p>
        <Field def={target.def} path={target.path} value={target.value} onChange={(v) => onConfig(target.path, v)} />
      </div>
    );
  else if (item) {
    const row = (fieldValue(section, def, item.list) as Record<string, unknown>[])[item.index]!;
    const count = section.type === COLUMNS ? Number(String(section.data.columns ?? 'c1').slice(1)) : 1;
    const shown = Object.entries(item.def.item).filter(([leafKey]) =>
      widget ? ELEMENT_FIELDS[widget].includes(leafKey) || (leafKey === 'column' && count > 1) : true,
    );
    // The clicked field first.
    const clicked = key!.split('.')[2];
    shown.sort(([a], [b]) => Number(b === clicked) - Number(a === clicked));
    const items = (fieldValue(section, def, item.list) as unknown[]).length;
    content = (
      <div className="grid gap-5" data-element-editor={key}>
        {shown.length ? null : <p className="text-sm text-muted">{t('inspector.nothingToEdit')}</p>}
        {shown.map(([leafKey, leafDef]) => (
          <Field
            key={`${section.uid}-${item.list}-${item.index}-${leafKey}`}
            def={leafDef}
            path={[...sectionPath, 'data', item.list, item.index, leafKey]}
            value={row[leafKey]}
            onChange={(v) =>
              onSection(
                setElement(section, def, `${item.list}.${item.index}.${leafKey}`, v),
                `${section.uid}.${item.list}.${item.index}.${leafKey}`,
              )
            }
          />
        ))}
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-4">
          <ActionButton
            icon="up"
            name="item-up"
            label={t('section.up')}
            disabled={item.index === 0}
            onClick={() => onItem('up', item.list, item.index)}
          />
          <ActionButton
            icon="down"
            name="item-down"
            label={t('section.down')}
            disabled={item.index === items - 1}
            onClick={() => onItem('down', item.list, item.index)}
          />
          <ActionButton
            icon="copy"
            name="item-duplicate"
            label={t('section.duplicate')}
            disabled={items >= item.def.max}
            onClick={() => onItem('duplicate', item.list, item.index)}
          />
          <ActionButton
            icon="trash"
            name="item-delete"
            label={t('field.remove')}
            danger
            onClick={() => onItem('delete', item.list, item.index)}
          />
        </div>
      </div>
    );
  } else
    content = (
      <div className="grid gap-5" data-element-editor={key}>
        {field(target.def as FieldDef, key!.split('.')[0]!)}
      </div>
    );

  /* ---------- look ---------- */

  // An item as a whole (empty space, a line) has no look of its own: its section's is shown.
  const styled = target && leaf ? key : undefined;
  const style = styleOf(section, styled);
  const change = (patch: ElementStyle, changed: string) =>
    onSection(setStyle(section, styled, { ...style, ...patch }), `${section.uid}/${styled ?? ''}:${changed}`);

  const bad = (path: Path) => problemsAt(problems, path).length > 0;
  return (
    <div className="grid content-start gap-4" data-inspector={key ?? 'section'}>
      <div className="flex items-start gap-2">
        <button
          type="button"
          data-back
          className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-line hover:border-gold hover:text-gold"
          title={target ? sectionName : t('inspector.back')}
          aria-label={target ? sectionName : t('inspector.back')}
          onClick={() => onSelect(target ? { uid: section.uid } : null)}
        >
          <Icon name="back" className="size-4 rtl:-scale-x-100" />
        </button>
        <div className="min-w-0">
          {target ? <p className="truncate text-xs text-muted">{sectionName}</p> : null}
          <h2 className="text-base leading-snug font-semibold">{name}</h2>
        </div>
      </div>

      <div className="grid grid-cols-3 rounded-xl bg-raised/60 p-1" role="tablist" aria-label={name}>
        {(['content', 'style', 'advanced'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            data-inspector-tab={id}
            className="rounded-lg px-2 py-1.5 text-sm text-muted transition aria-selected:bg-panel aria-selected:font-semibold aria-selected:text-gold"
            onClick={() => setTab(id)}
          >
            {t(`inspector.${id}`)}
            {id === 'content' && bad(sectionPath) ? (
              <span className="ms-1 inline-block size-1.5 rounded-full bg-danger" title={t('section.problems')} />
            ) : null}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={t(`inspector.${tab}`)}>
        {tab === 'content' ? content : null}
        {tab === 'style' ? (
          <div className="grid gap-3">
            {target && !leaf ? <p className="text-xs text-muted">{t('inspector.sectionLook')}</p> : null}
            <StyleControls
              key={`${section.uid}/${styled ?? ''}`}
              style={style}
              onChange={change}
              fonts={props.fonts}
              swatches={props.swatches}
              kind={leaf?.kind ?? 'section'}
            />
            {Object.keys(style).length ? (
              <button
                type="button"
                data-clear-style
                className="justify-self-start text-sm text-muted hover:text-gold"
                onClick={() => onSection(setStyle(section, styled, {}), null)}
              >
                {t('style.clear')}
              </button>
            ) : null}
          </div>
        ) : null}
        {tab === 'advanced' ? (
          <div className="grid gap-5">
            <div className="grid gap-1.5">
              <p className="text-sm font-medium">{t('style.align')}</p>
              <AlignButtons style={style} onChange={change} />
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">{t('advanced.hideOn')}</legend>
              {(['mobile', 'tablet', 'desktop'] as const).map((size) => (
                <label key={size} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-gold"
                    data-hide={size}
                    checked={style.hide?.includes(size) ?? false}
                    onChange={(e) => {
                      const rest = (style.hide ?? []).filter((d) => d !== size);
                      change({ hide: e.target.checked ? [...rest, size] : rest }, 'hide');
                    }}
                  />
                  {t(size === 'mobile' ? 'preview.phone' : `preview.${size}`)}
                </label>
              ))}
            </fieldset>
            {styled === undefined ? (
              <CommitInput
                label={t('advanced.anchor')}
                help={t('advanced.anchorHelp')}
                name="anchor"
                value={section.uid}
                prefix="#"
                check={(text) =>
                  !/^[a-z][a-z0-9-]{0,31}$/.test(text)
                    ? t('advanced.anchorBad')
                    : props.taken.includes(text)
                      ? t('advanced.anchorTaken')
                      : null
                }
                onCommit={(uid) => {
                  onSection({ ...section, uid }, null);
                  onSelect({ uid });
                }}
              />
            ) : null}
            <CommitInput
              label={t('advanced.class')}
              help={t('advanced.classHelp')}
              name="class"
              value={style.className ?? ''}
              check={(text) =>
                !text || /^[A-Za-z][\w-]*( [A-Za-z][\w-]*)*$/.test(text) ? null : t('advanced.classBad')
              }
              onCommit={(className) => change({ className: className || undefined }, 'class')}
            />
            {target ? null : (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-gold"
                    checked={section.enabled}
                    onChange={(e) => onSection({ ...section, enabled: e.target.checked }, null)}
                  />
                  {t('section.show')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <ActionButton icon="up" name="up" label={t('section.up')} onClick={() => onAction('up')} />
                  <ActionButton icon="down" name="down" label={t('section.down')} onClick={() => onAction('down')} />
                  <ActionButton
                    icon="copy"
                    name="duplicate"
                    label={t('section.duplicate')}
                    disabled={!def.repeatable}
                    onClick={() => onAction('duplicate')}
                  />
                  <ActionButton
                    icon="trash"
                    name="delete"
                    label={t('section.delete')}
                    danger
                    onClick={() => onAction('delete')}
                  />
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** A text stored when it is finished (Enter, or leaving the box) and only when it is right. */
function CommitInput({
  label,
  help,
  name,
  value,
  prefix,
  check,
  onCommit,
}: {
  label: string;
  help: string;
  name: string;
  value: string;
  prefix?: string;
  check: (text: string) => string | null;
  onCommit: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;
  const problem = draft === null || draft === value ? null : check(draft.trim());
  const finish = () => {
    if (draft === null) return;
    const next = draft.trim();
    if (next !== value && !check(next)) onCommit(next);
    if (next === value || !check(next)) setDraft(null);
  };
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <span className="flex items-center gap-1.5" dir="ltr">
        {prefix ? <span className="text-muted">{prefix}</span> : null}
        <input
          data-advanced={name}
          className="w-full rounded-lg border border-line bg-raised px-3 py-2 text-sm font-normal outline-none focus:border-gold aria-invalid:border-danger"
          value={text}
          aria-invalid={problem !== null || undefined}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key === 'Enter') finish();
          }}
        />
      </span>
      <span className={`text-xs font-normal ${problem ? 'text-danger' : 'text-muted'}`}>{problem ?? help}</span>
    </label>
  );
}
