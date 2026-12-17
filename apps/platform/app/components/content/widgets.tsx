'use client';
/** Editors the manager needs beyond the builder's fields: keyword lists, map points, months, PDFs, item fields. */
import { useId, useState } from 'react';
import type { Problem } from '@dsb/schema';
import { getAt, problemsAt, type Path } from '../../../lib/builder-model';
import type { CT } from '../../../lib/content-i18n';
import { withValue, type ItemField } from '../../../lib/content-model';
import { useBuilder } from '../builder/context';
import { Field } from '../builder/fields';

export const inputClass =
  'w-full rounded-lg border border-line bg-raised px-3 py-2 text-sm text-fg outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/30 aria-invalid:border-danger';

export function Problems({ problems }: { problems: Problem[] }) {
  const { lang } = useBuilder();
  if (!problems.length) return null;
  return (
    <ul className="mt-1 grid gap-0.5" data-problems>
      {[...new Set(problems.map((p) => p.message[lang]))].map((message) => (
        <li key={message} className="text-xs text-danger">
          {message}
        </li>
      ))}
    </ul>
  );
}

/** Fields of an item described by ItemField, each at [key] relative to the item. */
export function ItemFields<T extends object>({
  item,
  fields,
  onChange,
}: {
  item: T;
  fields: ItemField[];
  onChange: (next: T) => void;
}) {
  return (
    <>
      {fields.map(({ key, def, optional }) => (
        <Field
          key={key}
          def={def}
          value={getAt(item, [key])}
          path={[key]}
          onChange={(value) => onChange(optional ? withValue(item, key, value) : ({ ...item, [key]: value } as T))}
        />
      ))}
    </>
  );
}

/** A labelled plain input with its problems, for values the builder's fields do not cover. */
export function PlainField({
  label,
  help,
  path,
  children,
  htmlFor,
}: {
  label: string;
  help?: string;
  path: Path;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  const { problems } = useBuilder();
  return (
    <div className="grid gap-1.5" data-field={path.join('.')}>
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {help ? <p className="-mt-1 text-xs text-muted">{help}</p> : null}
      {children}
      <Problems problems={problemsAt(problems, path)} />
    </div>
  );
}

/** Lowercase keys (amenities, features) as removable chips, with the design's own labels as suggestions. */
export function KeysEditor({
  label,
  value,
  path,
  suggestions,
  onChange,
  ct,
}: {
  label: string;
  value: string[];
  path: Path;
  suggestions: { key: string; label: string }[];
  onChange: (next: string[]) => void;
  ct: CT;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const labels = new Map(suggestions.map((s) => [s.key, s.label]));
  const add = (raw: string) => {
    const key = raw
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
      .replace(/^[^a-z]+/, '')
      .slice(0, 40);
    if (key && !value.includes(key) && value.length < 40) onChange([...value, key]);
    setText('');
  };
  return (
    <PlainField label={label} help={ct('keys.help')} path={path} htmlFor={id}>
      <ul className="flex flex-wrap gap-1.5" data-keys>
        {value.map((key) => (
          <li
            key={key}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-raised px-2.5 py-1 text-xs"
          >
            <span>{labels.get(key) ?? key}</span>
            <button
              type="button"
              aria-label={`${ct('remove')} ${key}`}
              className="text-muted hover:text-danger"
              onClick={() => onChange(value.filter((k) => k !== key))}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input
          id={id}
          dir="ltr"
          className={`${inputClass} max-w-56`}
          value={text}
          list={`${id}-list`}
          placeholder={ct('keys.placeholder')}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(text);
            }
          }}
        />
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" onClick={() => add(text)}>
          {ct('keys.add')}
        </button>
        <datalist id={`${id}-list`}>
          {suggestions
            .filter((s) => !value.includes(s.key))
            .map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
        </datalist>
      </div>
    </PlainField>
  );
}

/** Latitude and longitude; both empty removes the point. */
export function GeoEditor({
  label,
  value,
  path,
  onChange,
  ct,
}: {
  label: string;
  value: { lat: number; lng: number } | undefined;
  path: Path;
  onChange: (next: { lat: number; lng: number } | undefined) => void;
  ct: CT;
}) {
  const [draft, setDraft] = useState({ lat: value ? String(value.lat) : '', lng: value ? String(value.lng) : '' });
  const update = (next: typeof draft) => {
    setDraft(next);
    if (!next.lat.trim() && !next.lng.trim()) return onChange(undefined);
    const lat = Number(next.lat);
    const lng = Number(next.lng);
    if (next.lat.trim() && next.lng.trim() && Number.isFinite(lat) && Number.isFinite(lng)) onChange({ lat, lng });
  };
  return (
    <PlainField label={label} path={path}>
      <div className="flex flex-wrap gap-2">
        {(['lat', 'lng'] as const).map((k) => (
          <label key={k} className="grid gap-1 text-xs text-muted">
            {ct(k === 'lat' ? 'project.lat' : 'project.lng')}
            <input
              dir="ltr"
              inputMode="decimal"
              className={`${inputClass} w-36`}
              value={draft[k]}
              placeholder={k === 'lat' ? '24.7136' : '46.6753'}
              onChange={(e) => update({ ...draft, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
    </PlainField>
  );
}

/** A PDF of the media library, chosen through the library's PDF mode. */
export function PdfPicker({
  label,
  value,
  onChange,
  ct,
  path,
}: {
  label: string;
  value: string | undefined;
  onChange: (next: string | undefined) => void;
  ct: CT;
  path: Path;
}) {
  const { pickMedia } = useBuilder();
  return (
    <PlainField label={label} path={path}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="max-w-56 truncate text-sm text-muted" dir="ltr" data-pdf={value ?? ''}>
          {value ? value.split('/').pop() : ct('brochures.noFile')}
        </span>
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" onClick={() => pickMedia(onChange, 'pdf')}>
          {ct('brochures.choose')}
        </button>
        {value ? (
          <button type="button" className="text-sm text-danger hover:underline" onClick={() => onChange(undefined)}>
            {ct('remove')}
          </button>
        ) : null}
      </div>
    </PlainField>
  );
}
