'use client';
/** The form of an enquiry, a package or an invoice, from a list of its fields. */
import { useState } from 'react';
import { errorText, useDash } from './context';
import { control, danger, Labelled, SaveBar, useSaveKey } from './ui';

export interface RecordField {
  key: string;
  label: string;
  kind?: 'text' | 'email' | 'tel' | 'number' | 'date' | 'textarea' | 'select' | 'check';
  options?: { value: string; label: string }[];
  help?: string;
  wide?: boolean;
  dir?: 'ltr' | 'rtl';
}
export type Values = Record<string, string | number | boolean | null>;

export function RecordForm({
  kind,
  id,
  initial,
  fields,
  onDone,
  onDelete,
}: {
  kind: 'leads' | 'packages' | 'invoices';
  id: string | null;
  initial: Values;
  fields: RecordField[];
  onDone: () => void;
  onDelete?: () => void;
}) {
  const { d, send, toast } = useDash();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const dirty = id === null || JSON.stringify(values) !== JSON.stringify(initial);
  const set = (key: string, value: string | boolean) => {
    setValues({ ...values, [key]: value });
    setErrors(({ [key]: _gone, ...rest }) => rest);
  };
  const save = async () => {
    if (saving || !dirty) return;
    setSaving(true);
    const reply = await send(`dashboard/records/${kind}${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', values);
    setSaving(false);
    if (reply.ok) {
      toast(d('saved'));
      onDone();
    } else if (reply.status === 422) {
      setErrors(reply.body.errors ?? {});
      toast(d('error.invalid'), 'bad');
    }
  };
  useSaveKey(() => void save());
  return (
    <form
      data-record-form={kind}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const value = values[field.key];
          const error = errorText(d, errors[field.key]);
          if (field.kind === 'check')
            return (
              <label key={field.key} className="flex items-center gap-2 self-end py-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-gold"
                  checked={Boolean(value)}
                  onChange={(e) => set(field.key, e.target.checked)}
                />
                {field.label}
              </label>
            );
          return (
            <Labelled
              key={field.key}
              label={field.label}
              help={field.help}
              error={error}
              className={field.wide ? 'sm:col-span-2' : ''}
            >
              {(inputId) =>
                field.kind === 'select' ? (
                  <select
                    id={inputId}
                    name={field.key}
                    className={control}
                    value={String(value ?? '')}
                    onChange={(e) => set(field.key, e.target.value)}
                  >
                    {field.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : field.kind === 'textarea' ? (
                  <textarea
                    id={inputId}
                    name={field.key}
                    rows={4}
                    dir={field.dir ?? 'auto'}
                    className={`${control} h-auto py-2`}
                    value={String(value ?? '')}
                    onChange={(e) => set(field.key, e.target.value)}
                  />
                ) : (
                  <input
                    id={inputId}
                    name={field.key}
                    type={field.kind ?? 'text'}
                    step={field.kind === 'number' ? 'any' : undefined}
                    dir={field.dir ?? (field.kind && field.kind !== 'text' ? 'ltr' : 'auto')}
                    className={`${control} ${field.kind && field.kind !== 'text' ? 'rtl:text-end' : ''}`}
                    value={String(value ?? '')}
                    aria-invalid={error ? true : undefined}
                    onChange={(e) => set(field.key, e.target.value)}
                  />
                )
              }
            </Labelled>
          );
        })}
      </div>
      <SaveBar dirty={dirty} saving={saving} onSave={() => void save()}>
        {onDelete ? (
          <button type="button" className={`${danger} ms-auto`} onClick={onDelete}>
            {d('delete')}
          </button>
        ) : null}
      </SaveBar>
    </form>
  );
}
