'use client';

import { useState, useTransition } from 'react';
import type { OnboardingState } from '../actions';
import type { Dictionary, Key, Lang } from '../../lib/i18n';
import type { TemplateSummary } from '../../lib/templates';

interface Props {
  t: Dictionary;
  lang: Lang;
  email: string;
  templates: TemplateSummary[];
  action: (input: Record<string, string>) => Promise<OnboardingState>;
  /** Chosen in the template gallery: the wizard starts at the brand step and ends in the builder. */
  initialTemplate?: string | null;
}

const STEP_FIELDS: string[][] = [
  ['category'],
  ['templateId'],
  ['nameEn', 'nameAr', 'taglineEn', 'taglineAr', 'primaryColor', 'defaultLang'],
  ['phone', 'whatsapp', 'email', 'addressEn', 'addressAr', 'fal', 'cr'],
];
const REQUIRED = new Set(['category', 'templateId', 'nameEn', 'nameAr', 'phone', 'email']);
const STEP_TITLES: Key[] = ['step.category', 'step.template', 'step.brand', 'step.contact'];

export function Wizard({ t, lang, email, templates, action, initialTemplate }: Props) {
  const chosen = templates.find((template) => template.id === initialTemplate);
  const [step, setStep] = useState(chosen ? 2 : 0);
  const [values, setValues] = useState<Record<string, string>>((): Record<string, string> =>
    chosen
      ? {
          defaultLang: lang,
          email,
          category: chosen.category,
          templateId: chosen.id,
          primaryColor: chosen.colors.primary ?? '',
          open: 'builder',
        }
      : { defaultLang: lang, email },
  );
  const [errors, setErrors] = useState<Record<string, Key>>({});
  const [formError, setFormError] = useState<Key | null>(null);
  const [pending, startTransition] = useTransition();

  const set = (name: string, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      const rest = { ...current };
      delete rest[name];
      return rest;
    });
  };
  const selected = templates.find((template) => template.id === values.templateId);
  const forCategory = templates.filter((template) => template.category === values.category);

  const checkStep = (index: number) => {
    const missing = Object.fromEntries(
      STEP_FIELDS[index]!.filter((name) => REQUIRED.has(name) && !values[name]?.trim()).map((name) => [
        name,
        'error.required' as Key,
      ]),
    );
    setErrors(missing);
    return Object.keys(missing).length === 0;
  };

  const next = () => {
    if (!checkStep(step)) return;
    if (step === 0 && !forCategory.some((tpl) => tpl.id === values.templateId)) {
      const first = templates.find((tpl) => tpl.category === values.category);
      setValues((current) => ({ ...current, templateId: first?.id ?? '', primaryColor: first?.colors.primary ?? '' }));
    }
    setStep(step + 1);
  };

  const submit = () => {
    if (!checkStep(step)) return;
    setFormError(null);
    startTransition(async () => {
      const result = await action(values);
      if (result?.fields) {
        setErrors(result.fields);
        const first = STEP_FIELDS.findIndex((names) => names.some((name) => result.fields![name]));
        if (first >= 0) setStep(first);
      }
      if (result?.error) setFormError(result.error);
    });
  };

  const text = (
    name: string,
    label: Key,
    opts: { type?: string; dir?: 'ltr' | 'rtl'; autoComplete?: string; inputMode?: 'tel' | 'numeric' } = {},
  ) => (
    <div>
      <label htmlFor={name} className="label">
        {t[label]}
      </label>
      <input
        id={name}
        name={name}
        type={opts.type ?? 'text'}
        dir={opts.dir}
        autoComplete={opts.autoComplete}
        inputMode={opts.inputMode}
        value={values[name] ?? ''}
        onChange={(event) => set(name, event.target.value)}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `${name}-error` : undefined}
        className="input"
      />
      {errors[name] ? (
        <p id={`${name}-error`} className="field-error">
          {t[errors[name]!]}
        </p>
      ) : null}
    </div>
  );

  const choice = (name: string, value: string, title: string, body: string, extra?: React.ReactNode) => {
    const selected = values[name] === value;
    return (
      <label
        key={value}
        className={`card block cursor-pointer !p-5 transition hover:border-gold/70 ${selected ? 'border-gold ring-2 ring-gold/40' : ''}`}
      >
        <input
          type="radio"
          name={name}
          value={value}
          checked={selected}
          onChange={() => set(name, value)}
          className="sr-only"
        />
        {extra}
        <span className="block text-lg font-semibold">{title}</span>
        <span className="mt-1 block text-sm text-muted">{body}</span>
        {selected ? (
          <span className="mt-3 inline-block text-xs font-semibold text-gold">{t['template.selected']}</span>
        ) : null}
      </label>
    );
  };

  return (
    <div className="mx-auto max-w-3xl py-6">
      <p className="text-sm text-muted">{t['onboarding.step'].replace('{n}', String(step + 1))}</p>
      <div className="mt-2 mb-6 flex gap-1.5" aria-hidden>
        {STEP_TITLES.map((key, index) => (
          <span key={key} className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-gold' : 'bg-line'}`} />
        ))}
      </div>
      <h1 className="mb-6 text-3xl font-semibold">{t[STEP_TITLES[step]!]}</h1>
      {step >= 2 && selected ? (
        <p className="-mt-3 mb-6 flex items-center gap-2 text-sm text-muted">
          <span aria-hidden className="flex overflow-hidden rounded-full border border-line">
            {['primary', 'accent', 'surface'].map((key) => (
              <span key={key} className="size-3" style={{ background: selected.colors[key] }} />
            ))}
          </span>
          {t['onboarding.chosen'].replace('{name}', selected.name[lang])}
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="mb-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {t[formError]}
        </p>
      ) : null}

      <fieldset className="grid gap-4" disabled={pending}>
        <legend className="sr-only">{t[STEP_TITLES[step]!]}</legend>
        {step === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2" role="radiogroup">
            {choice('category', 'developer', t['category.developer'], t['category.developer.text'])}
            {choice('category', 'agent', t['category.agent'], t['category.agent.text'])}
            {errors.category ? <p className="field-error">{t[errors.category]}</p> : null}
          </div>
        ) : null}

        {step === 1 ? (
          forCategory.length ? (
            <div className="grid gap-4 sm:grid-cols-2" role="radiogroup">
              {forCategory.map((template) =>
                choice(
                  'templateId',
                  template.id,
                  template.name[lang],
                  template.description[lang],
                  <span aria-hidden className="mb-4 flex h-20 overflow-hidden rounded-xl border border-line">
                    {['surface', 'primary', 'accent', 'text'].map((key) => (
                      <span key={key} className="flex-1" style={{ background: template.colors[key] }} />
                    ))}
                  </span>,
                ),
              )}
            </div>
          ) : (
            <p className="card text-muted">{t['template.none']}</p>
          )
        ) : null}

        {step === 2 ? (
          <div className="card grid gap-5 sm:grid-cols-2">
            {text('nameEn', 'brand.nameEn', { dir: 'ltr', autoComplete: 'organization' })}
            {text('nameAr', 'brand.nameAr', { dir: 'rtl' })}
            {text('taglineEn', 'brand.taglineEn', { dir: 'ltr' })}
            {text('taglineAr', 'brand.taglineAr', { dir: 'rtl' })}
            <div>
              <label htmlFor="primaryColor" className="label">
                {t['brand.color']}
              </label>
              <input
                id="primaryColor"
                type="color"
                value={values.primaryColor || '#c8a24a'}
                onChange={(event) => set('primaryColor', event.target.value)}
                className="h-11 w-24 cursor-pointer rounded-xl border border-line bg-raised p-1"
              />
            </div>
            <div>
              <span className="label">{t['brand.defaultLang']}</span>
              <div className="flex gap-2" role="radiogroup" aria-label={t['brand.defaultLang']}>
                {(['ar', 'en'] as const).map((code) => (
                  <label
                    key={code}
                    className={`btn-ghost cursor-pointer ${values.defaultLang === code ? 'border-gold text-gold' : ''}`}
                  >
                    <input
                      type="radio"
                      name="defaultLang"
                      value={code}
                      checked={values.defaultLang === code}
                      onChange={() => set('defaultLang', code)}
                      className="sr-only"
                    />
                    {code === 'ar' ? 'العربية' : 'English'}
                  </label>
                ))}
              </div>
            </div>
            <p className="text-sm text-muted sm:col-span-2">{t['brand.logoNote']}</p>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="card grid gap-5 sm:grid-cols-2">
            {text('phone', 'contact.phone', { type: 'tel', dir: 'ltr', autoComplete: 'tel', inputMode: 'tel' })}
            {text('whatsapp', 'contact.whatsapp', { type: 'tel', dir: 'ltr', inputMode: 'tel' })}
            <div className="sm:col-span-2">
              {text('email', 'contact.email', { type: 'email', dir: 'ltr', autoComplete: 'email' })}
            </div>
            {text('addressEn', 'contact.addressEn', { dir: 'ltr' })}
            {text('addressAr', 'contact.addressAr', { dir: 'rtl' })}
            {text('fal', 'contact.fal', { dir: 'ltr', inputMode: 'numeric' })}
            {text('cr', 'contact.cr', { dir: 'ltr', inputMode: 'numeric' })}
          </div>
        ) : null}
      </fieldset>

      <div className="mt-8 flex justify-between gap-3">
        {step > 0 ? (
          <button type="button" className="btn-ghost" onClick={() => setStep(step - 1)} disabled={pending}>
            {t['onboarding.back']}
          </button>
        ) : (
          <span />
        )}
        {step < 3 ? (
          <button type="button" className="btn" onClick={next} disabled={step === 1 && forCategory.length === 0}>
            {t['onboarding.next']}
          </button>
        ) : (
          <button type="button" className="btn" onClick={submit} disabled={pending}>
            {pending ? t['onboarding.creating'] : t['onboarding.create']}
          </button>
        )}
      </div>
    </div>
  );
}
