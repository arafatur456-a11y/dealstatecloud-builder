'use client';
/** One editor per field kind of the template manifest (and the site settings described the same way). */
import { useId, type ReactNode } from 'react';
import type { FieldDef, LeafFieldDef, LocalizedText, Problem } from '@dsb/schema';
import { newListItem, pathKey, problemsAt, type Path } from '../../../lib/builder-model';
import { mediaUrl, useBuilder } from './context';

type Change = (value: unknown) => void;

export interface FieldProps {
  def: FieldDef | LeafFieldDef;
  value: unknown;
  path: Path;
  onChange: Change;
  /** Colour settings: the design's own colour, used while no override is set. */
  tokenDefault?: string;
  /** Inside a list item: smaller headings. */
  nested?: boolean;
}

const LANGS = ['en', 'ar'] as const;

function Messages({ problems }: { problems: Problem[] }) {
  const { lang } = useBuilder();
  if (!problems.length) return null;
  return (
    <ul className="mt-1.5 grid gap-0.5" data-problems>
      {[...new Set(problems.map((p) => p.message[lang]))].map((message) => (
        <li key={message} className="text-xs text-danger">
          {message}
        </li>
      ))}
    </ul>
  );
}

function FieldShell({
  def,
  path,
  children,
  htmlFor,
  nested,
  own,
}: {
  def: FieldDef | LeafFieldDef;
  path: Path;
  children: ReactNode;
  htmlFor?: string;
  nested?: boolean;
  /** Problems shown by the editor itself (per language) are left out here. */
  own?: (p: Problem) => boolean;
}) {
  const { lang, problems } = useBuilder();
  const mine = problemsAt(problems, path).filter((p) => !own || !own(p));
  const Label = htmlFor ? 'label' : 'p';
  return (
    <div className="grid gap-1.5" data-field={pathKey(path)} data-kind={def.kind}>
      <Label
        id={nameId(path)}
        htmlFor={htmlFor}
        className={nested ? 'text-xs font-medium text-muted' : 'text-sm font-medium'}
      >
        {def.label[lang]}
        {def.required ? <span className="text-gold"> *</span> : null}
      </Label>
      {def.help ? <p className="-mt-1 text-xs text-muted">{def.help[lang]}</p> : null}
      {children}
      <Messages problems={mine} />
    </div>
  );
}

export const inputClass =
  'w-full rounded-lg border border-line bg-raised px-3 py-2 text-sm text-fg outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/30 aria-invalid:border-danger';

/** The id of a field's name, for inputs that are labelled by it plus their language. */
const nameId = (path: Path) => `name-${pathKey(path).replace(/[^\w-]/g, '_')}`;

function LocalizedInputs({
  value,
  path,
  max,
  multiline,
  rows,
  onChange,
  idBase,
  labelledBy,
}: {
  /** Ids of what names the field; each box adds its language ("Title English", "Title Arabic"). */
  labelledBy: string;
  value: LocalizedText;
  path: Path;
  max: number;
  multiline?: boolean;
  rows?: number;
  onChange: (value: LocalizedText) => void;
  idBase: string;
}) {
  const { t, problems, lang, narrow } = useBuilder();
  // The interface language's box comes first (in Arabic that is the right-hand side); in the narrow panel, the
  // language of the page being edited.
  const order = (narrow ?? lang) === 'ar' ? [...LANGS].reverse() : LANGS;
  return (
    <div className={`grid gap-2 ${narrow ? '' : 'sm:grid-cols-2'}`}>
      {order.map((l) => {
        const text = value[l] ?? '';
        const other = value[l === 'en' ? 'ar' : 'en'] ?? '';
        const own = problemsAt(problems, [...path, l]);
        const missing = !text.trim() && other.trim() !== '';
        const Tag = multiline ? 'textarea' : 'input';
        return (
          <div key={l} className="grid gap-1">
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
              <span id={`${idBase}-lang-${l}`} className="font-semibold tracking-wide uppercase">
                {l === 'en' ? t('english') : t('arabic')}
              </span>
              {missing ? (
                <span className="text-gold" data-missing={l}>
                  {t('field.missingTranslation')}
                </span>
              ) : text.length > max * 0.8 ? (
                <span>{t('field.chars', { n: text.length, max })}</span>
              ) : null}
            </div>
            <Tag
              id={l === 'en' ? idBase : `${idBase}-ar`}
              aria-labelledby={`${labelledBy} ${idBase}-lang-${l}`}
              data-lang={l}
              lang={l}
              dir={l === 'ar' ? 'rtl' : 'ltr'}
              className={`${inputClass} ${multiline ? 'min-h-20 resize-y leading-relaxed' : ''}`}
              rows={multiline ? (rows ?? 3) : undefined}
              maxLength={max}
              value={text}
              aria-invalid={own.length > 0 || undefined}
              onChange={(e) => onChange({ ...value, [l]: e.target.value })}
            />
            <Messages problems={own} />
          </div>
        );
      })}
    </div>
  );
}

const asText = (value: unknown): LocalizedText =>
  value && typeof value === 'object'
    ? { en: (value as LocalizedText).en ?? '', ar: (value as LocalizedText).ar ?? '' }
    : { en: '', ar: '' };

function ImageEditor({
  value,
  onChange,
  optional,
}: {
  value: string | undefined;
  onChange: Change;
  optional: boolean;
}) {
  const { siteId, t, pickMedia } = useBuilder();
  return (
    <div className="flex items-center gap-3">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-ink">
        {value ? (
          // library thumbnails come from an API route
          <img src={mediaUrl(siteId, value)} alt="" className="size-full object-cover" />
        ) : (
          <span className="px-1 text-center text-[11px] text-muted">{t('field.noImage')}</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" onClick={() => pickMedia(onChange)}>
          {value ? t('field.change') : t('field.choose')}
        </button>
        {value && optional ? (
          <button type="button" className="text-sm text-danger hover:underline" onClick={() => onChange(undefined)}>
            {t('field.remove')}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function ImagesEditor({ value, onChange, max }: { value: string[]; onChange: Change; max: number }) {
  const { siteId, t, pickMedia } = useBuilder();
  const move = (from: number, to: number) => {
    const next = [...value];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };
  return (
    <div className="grid gap-2">
      <ul className="grid grid-cols-3 gap-2">
        {value.map((ref, index) => (
          <li key={`${ref}-${index}`} className="group relative overflow-hidden rounded-lg border border-line bg-ink">
            {/* library thumbnails come from an API route */}
            <img src={mediaUrl(siteId, ref)} alt="" className="aspect-[4/3] w-full object-cover" />
            <div className="flex justify-between gap-1 bg-ink/90 p-1 text-xs">
              <button
                type="button"
                aria-label={t('field.moveEarlier')}
                title={t('field.moveEarlier')}
                disabled={index === 0}
                className="rounded px-1.5 hover:bg-raised disabled:opacity-30"
                onClick={() => move(index, index - 1)}
              >
                <span className="inline-block rtl:rotate-180">‹</span>
              </button>
              <button
                type="button"
                className="rounded px-1.5 text-danger hover:bg-raised"
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                {t('field.remove')}
              </button>
              <button
                type="button"
                aria-label={t('field.moveLater')}
                title={t('field.moveLater')}
                disabled={index === value.length - 1}
                className="rounded px-1.5 hover:bg-raised disabled:opacity-30"
                onClick={() => move(index, index + 1)}
              >
                <span className="inline-block rtl:rotate-180">›</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {value.length < max ? (
        <button
          type="button"
          className="btn-ghost justify-self-start !px-3 !py-1.5 text-sm"
          onClick={() => pickMedia((path) => onChange([...value, path]))}
        >
          + {t('field.addImage')}
        </button>
      ) : null}
    </div>
  );
}

function RefEditor({
  def,
  value,
  onChange,
}: {
  def: Extract<FieldDef, { kind: 'ref' }>;
  value: unknown;
  onChange: Change;
}) {
  const { t, lang, content, narrow } = useBuilder();
  const ref = (value ?? {}) as {
    ids?: (string | number)[];
    filter?: Record<string, string>;
    sort?: string;
    limit?: number;
  };
  const items =
    def.collection === 'projects'
      ? content.projects.map((p) => ({ id: p.slug as string | number, name: p.name[lang], status: p.status }))
      : content.properties.map((p) => ({
          id: p.property_id as string | number,
          name: p.title[lang],
          status: p.status,
        }));
  const ids = ref.ids ?? [];
  const statuses = [...new Set(items.map((i) => i.status))];
  const set = (patch: Partial<typeof ref>) => {
    const next = { ...ref, ...patch };
    for (const key of Object.keys(next) as (keyof typeof next)[])
      if (next[key] === undefined || (Array.isArray(next[key]) && !(next[key] as unknown[]).length)) delete next[key];
    onChange(next);
  };
  if (!items.length) return <p className="text-sm text-muted">{t('ref.empty')}</p>;
  return (
    <div className="grid gap-3 rounded-lg border border-line p-3">
      <p className="text-xs text-muted">{t('ref.pick')}</p>
      <ul className="grid gap-1.5">
        {items.map((item) => (
          <li key={String(item.id)}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-gold"
                checked={ids.includes(item.id)}
                onChange={(e) =>
                  set({
                    ids: e.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id),
                  })
                }
              />
              {item.name}
            </label>
          </li>
        ))}
      </ul>
      <div className={`grid gap-2 ${narrow ? '' : 'sm:grid-cols-3'}`}>
        {!ids.length && statuses.length > 1 ? (
          <label className="grid gap-1 text-xs text-muted">
            {t('ref.status')}
            <select
              className={inputClass}
              value={ref.filter?.status ?? ''}
              onChange={(e) => set({ filter: e.target.value ? { status: e.target.value } : undefined })}
            >
              <option value="">{t('ref.all')}</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {def.collection === 'properties' ? (
          <label className="grid gap-1 text-xs text-muted">
            {t('ref.sort')}
            <select
              className={inputClass}
              value={ref.sort ?? ''}
              onChange={(e) => set({ sort: e.target.value || undefined })}
            >
              <option value="">{t('ref.default')}</option>
              {(['featured', 'newest', 'price_asc', 'price_desc'] as const).map((s) => (
                <option key={s} value={s}>
                  {t(`ref.sort.${s}`)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="grid gap-1 text-xs text-muted">
          {t('ref.limit')}
          <input
            type="number"
            min={1}
            max={def.maxItems}
            className={inputClass}
            value={ref.limit ?? ''}
            placeholder={String(def.maxItems)}
            onChange={(e) => {
              const n = Number(e.target.value);
              set({ limit: e.target.value && n >= 1 ? Math.min(Math.round(n), def.maxItems) : undefined });
            }}
          />
        </label>
      </div>
    </div>
  );
}

function ListEditor({
  def,
  value,
  path,
  onChange,
}: {
  def: Extract<FieldDef, { kind: 'list' }>;
  value: Record<string, unknown>[];
  path: Path;
  onChange: Change;
}) {
  const { t, lang, config, problems } = useBuilder();
  const update = (index: number, key: string, v: unknown) =>
    onChange(
      value.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item };
        if (v === undefined) delete next[key];
        else next[key] = v;
        return next;
      }),
    );
  const move = (from: number, to: number) => {
    const next = [...value];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };
  return (
    <div className="grid gap-2">
      <ol className="grid gap-2">
        {value.map((item, index) => {
          const itemPath = [...path, index];
          const bad = problemsAt(problems, itemPath).length > 0;
          return (
            <li
              key={index}
              className={`rounded-lg border ${bad ? 'border-danger/60' : 'border-line'} bg-ink/40`}
              data-item={index}
            >
              <div className="flex items-center gap-1 border-b border-line px-3 py-1.5 text-xs">
                <span className="me-auto font-semibold text-muted">
                  {def.itemLabel ? `${def.itemLabel[lang]} ${index + 1}` : t('field.item', { n: index + 1 })}
                </span>
                <button
                  type="button"
                  title={t('section.up')}
                  aria-label={t('section.up')}
                  disabled={index === 0}
                  className="rounded px-1.5 py-0.5 hover:bg-raised disabled:opacity-30"
                  onClick={() => move(index, index - 1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  title={t('section.down')}
                  aria-label={t('section.down')}
                  disabled={index === value.length - 1}
                  className="rounded px-1.5 py-0.5 hover:bg-raised disabled:opacity-30"
                  onClick={() => move(index, index + 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="rounded px-1.5 py-0.5 text-danger hover:bg-raised"
                  onClick={() => onChange(value.filter((_, i) => i !== index))}
                >
                  {t('field.remove')}
                </button>
              </div>
              <div className="grid gap-3 p-3">
                {Object.entries(def.item).map(([key, leaf]) => (
                  <Field
                    key={key}
                    def={leaf}
                    value={item[key]}
                    path={[...itemPath, key]}
                    nested
                    onChange={(v) => update(index, key, v)}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      {value.length < def.max ? (
        <button
          type="button"
          className="btn-ghost justify-self-start !px-3 !py-1.5 text-sm"
          data-add-item
          onClick={() => onChange([...value, newListItem(def, value, config)])}
        >
          + {t('field.addItem')}
        </button>
      ) : null}
    </div>
  );
}

export function Field({ def, value, path, onChange, tokenDefault, nested }: FieldProps) {
  const id = useId();
  const { t, lang, config, anchors } = useBuilder();
  const localizedOwn = (p: Problem) => /\.(en|ar)$/.test(p.path);

  switch (def.kind) {
    case 'text':
    case 'richtext': {
      const multiline = def.kind === 'richtext' || def.multiline;
      if (def.localized)
        return (
          <FieldShell def={def} path={path} htmlFor={id} nested={nested} own={localizedOwn}>
            <LocalizedInputs
              idBase={id}
              labelledBy={nameId(path)}
              value={asText(value)}
              path={path}
              max={def.max}
              multiline={multiline}
              rows={def.kind === 'richtext' ? 6 : 3}
              onChange={onChange}
            />
            {def.kind === 'richtext' ? <p className="text-xs text-muted">{t('field.paragraphs')}</p> : null}
          </FieldShell>
        );
      const Tag = multiline ? 'textarea' : 'input';
      return (
        <FieldShell def={def} path={path} htmlFor={id} nested={nested}>
          <Tag
            id={id}
            dir="auto"
            className={inputClass}
            maxLength={def.max}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value)}
          />
        </FieldShell>
      );
    }
    case 'image':
      return (
        <FieldShell def={def} path={path} nested={nested}>
          <ImageEditor value={value as string | undefined} onChange={onChange} optional={!def.required} />
        </FieldShell>
      );
    case 'images':
      return (
        <FieldShell def={def} path={path} nested={nested}>
          <ImagesEditor value={(value as string[] | undefined) ?? []} onChange={onChange} max={def.max} />
        </FieldShell>
      );
    case 'link': {
      const link = (value ?? { label: def.localized ? { en: '', ar: '' } : '', href: '' }) as {
        label: LocalizedText | string;
        href: string;
      };
      const listId = `${id}-targets`;
      return (
        <FieldShell def={def} path={path} nested={nested} own={(p) => p.path.startsWith(`${pathKey(path)}.label.`)}>
          <div className="grid gap-2 rounded-lg border border-line p-3">
            <p id={`${id}-linktext`} className="text-xs text-muted">
              {t('field.linkText')}
            </p>
            {def.localized ? (
              <LocalizedInputs
                idBase={`${id}-label`}
                labelledBy={`${nameId(path)} ${id}-linktext`}
                value={asText(link.label)}
                path={[...path, 'label']}
                max={60}
                onChange={(label) => onChange({ ...link, label })}
              />
            ) : (
              <input
                aria-labelledby={`${nameId(path)} ${id}-linktext`}
                className={inputClass}
                dir="auto"
                maxLength={60}
                value={typeof link.label === 'string' ? link.label : ''}
                onChange={(e) => onChange({ ...link, label: e.target.value })}
              />
            )}
            <label className="grid gap-1 text-xs text-muted" htmlFor={`${id}-href`}>
              {t('field.linkHref')}
              <input
                id={`${id}-href`}
                dir="ltr"
                className={inputClass}
                list={listId}
                maxLength={500}
                value={link.href}
                placeholder="/contact/"
                onChange={(e) => onChange({ ...link, href: e.target.value.trim() })}
              />
            </label>
            <datalist id={listId}>
              {[
                ...anchors.map((a) => `#${a}`),
                '/',
                '/projects/',
                '/about/',
                '/contact/',
                `tel:${config.brand.contact.phone}`,
                `mailto:${config.brand.contact.email}`,
              ].map((target) => (
                <option key={target} value={target} />
              ))}
            </datalist>
            <p className="text-[11px] text-muted">{t('field.linkHelp')}</p>
          </div>
        </FieldShell>
      );
    }
    case 'number':
      return (
        <FieldShell def={def} path={path} htmlFor={id} nested={nested}>
          <div className="flex items-center gap-2">
            <input
              id={id}
              type="number"
              dir="ltr"
              className={`${inputClass} max-w-40`}
              min={def.min}
              max={def.max}
              step={def.step ?? 'any'}
              value={typeof value === 'number' ? value : ''}
              onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
            />
            {def.unit ? <span className="text-sm text-muted">{def.unit[lang]}</span> : null}
          </div>
        </FieldShell>
      );
    case 'select':
      return (
        <FieldShell def={def} path={path} htmlFor={id} nested={nested}>
          <select id={id} className={inputClass} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
            {def.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label[lang]}
              </option>
            ))}
          </select>
        </FieldShell>
      );
    case 'toggle':
      return (
        <FieldShell def={def} path={path} nested={nested}>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              role="switch"
              aria-label={def.label[lang]}
              className="peer sr-only"
              checked={value === true}
              onChange={(e) => onChange(e.target.checked)}
            />
            <span className="relative h-6 w-11 rounded-full bg-line transition peer-checked:bg-gold peer-focus-visible:ring-2 peer-focus-visible:ring-gold/50 after:absolute after:top-0.5 after:size-5 after:rounded-full after:bg-fg after:transition-all after:start-0.5 peer-checked:after:start-[1.375rem]" />
            <span aria-hidden className="text-muted">
              {t(value === true ? 'field.on' : 'field.off')}
            </span>
          </label>
        </FieldShell>
      );
    case 'color': {
      const current = typeof value === 'string' ? value : (tokenDefault ?? '#000000');
      return (
        <FieldShell def={def} path={path} htmlFor={id} nested={nested}>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id={id}
              type="color"
              className="h-9 w-12 cursor-pointer rounded border border-line bg-raised"
              value={current}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
            />
            <input
              dir="ltr"
              className={`${inputClass} max-w-28 font-mono`}
              value={typeof value === 'string' ? value : ''}
              placeholder={tokenDefault}
              maxLength={7}
              onChange={(e) => onChange(e.target.value || undefined)}
            />
            {tokenDefault !== undefined ? (
              typeof value === 'string' ? (
                <button
                  type="button"
                  className="text-xs text-muted hover:text-gold"
                  onClick={() => onChange(undefined)}
                >
                  {t('field.useDesignColor')}
                </button>
              ) : (
                <span className="text-xs text-muted">{t('field.designColor')}</span>
              )
            ) : null}
          </div>
        </FieldShell>
      );
    }
    case 'ref':
      return (
        <FieldShell def={def} path={path} nested={nested}>
          <RefEditor def={def} value={value} onChange={onChange} />
        </FieldShell>
      );
    case 'form':
      return (
        <FieldShell def={def} path={path} htmlFor={id} nested={nested}>
          <select id={id} className={inputClass} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
            {Object.entries(config.forms).map(([key, form]) => (
              <option key={key} value={key}>
                {form.title[lang]}
              </option>
            ))}
          </select>
        </FieldShell>
      );
    case 'list':
      return (
        <FieldShell def={def} path={path} nested={nested} own={(p) => p.path !== pathKey(path)}>
          <ListEditor
            def={def}
            value={(value as Record<string, unknown>[] | undefined) ?? []}
            path={path}
            onChange={onChange}
          />
        </FieldShell>
      );
  }
}
