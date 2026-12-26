'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import type { FormState } from '../actions';
import type { Dictionary, Key } from '../../lib/i18n';

interface Props {
  mode: 'sign-up' | 'sign-in';
  action: (state: FormState, form: FormData) => Promise<FormState>;
  t: Dictionary;
  /** A design chosen in the gallery: kept through sign-up or sign-in, then opened in the wizard. */
  template?: string | null;
}

export function AuthForm({ mode, action, t, template }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const error = (name: string) => state.fields?.[name];
  const field = (name: string, label: Key, type: string, autoComplete: string, hint?: Key) => (
    <div>
      <label htmlFor={name} className="label">
        {t[label]}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required
        defaultValue={type === 'password' ? undefined : state.values?.[name]}
        aria-invalid={error(name) ? true : undefined}
        aria-describedby={error(name) ? `${name}-error` : hint ? `${name}-hint` : undefined}
        className="input"
        dir={type === 'email' || type === 'password' ? 'ltr' : undefined}
      />
      {error(name) ? (
        <p id={`${name}-error`} className="field-error">
          {t[error(name)!]}
        </p>
      ) : hint ? (
        <p id={`${name}-hint`} className="mt-1.5 text-sm text-muted">
          {t[hint]}
        </p>
      ) : null}
    </div>
  );
  return (
    <form action={submit} className="grid gap-5" noValidate>
      {state.error ? (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {t[state.error]}
        </p>
      ) : null}
      {template ? <input type="hidden" name="template" value={template} /> : null}
      {mode === 'sign-up' ? field('name', 'auth.name', 'text', 'name') : null}
      {field('email', 'auth.email', 'email', 'email')}
      {mode === 'sign-up'
        ? field('password', 'auth.password', 'password', 'new-password', 'auth.passwordHint')
        : field('password', 'auth.password', 'password', 'current-password')}
      <button className="btn mt-1" disabled={pending}>
        {t[mode === 'sign-up' ? 'auth.submitSignUp' : 'auth.submitSignIn']}
      </button>
      <Link
        href={`${mode === 'sign-up' ? '/sign-in' : '/sign-up'}${template ? `?template=${template}` : ''}`}
        className="text-center text-sm text-muted hover:text-gold"
      >
        {t[mode === 'sign-up' ? 'auth.toSignIn' : 'auth.toSignUp']}
      </Link>
    </form>
  );
}
