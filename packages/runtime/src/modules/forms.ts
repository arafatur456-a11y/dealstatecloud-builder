import { all, t, type PageContext } from '../core';

/**
 * Lead forms: <form data-dsb-form="register-interest" data-endpoint="/erp-bridge/index.php?route=lead">.
 * The bridge (M3) stores the lead and forwards it, signed, to the ERP; the browser never talks to the
 * ERP and never sees the site's secret.
 *
 * Spam protection here is only the cheap part: a hidden honeypot field (name="website") and the time
 * since the form was shown. The bridge enforces both, plus rate limits.
 */

export const DEFAULT_ENDPOINT = '/erp-bridge/index.php?route=lead';
const UTM_KEY = 'dsb:utm';
const UTM_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

export interface LeadPayload {
  form: string;
  lang: string;
  page: string;
  fields: Record<string, string | boolean>;
  utm: Record<string, string>;
  hp: string;
  elapsed_ms: number;
}

/** Remembers UTM parameters of the landing page for the rest of the visit. */
export function captureUtm(win: Window = window): Record<string, string> {
  const params = new URLSearchParams(win.location.search);
  const found = Object.fromEntries(
    UTM_FIELDS.filter((k) => params.get(k)).map((k) => [k, params.get(k)!.slice(0, 100)]),
  );
  try {
    if (Object.keys(found).length) win.sessionStorage.setItem(UTM_KEY, JSON.stringify(found));
    return JSON.parse(win.sessionStorage.getItem(UTM_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return found;
  }
}

export function buildPayload(
  form: HTMLFormElement,
  ctx: PageContext,
  startedAt: number,
  now: number,
  utm: Record<string, string>,
  page: string,
): LeadPayload {
  const fields: Record<string, string | boolean> = {};
  for (const element of Array.from(form.elements)) {
    const input = element as HTMLInputElement;
    if (!input.name || input.name === 'website' || input.disabled || input.type === 'submit') continue;
    fields[input.name] = input.type === 'checkbox' ? input.checked : input.value.trim();
  }
  const honeypot = form.querySelector<HTMLInputElement>('[name="website"]');
  return {
    form: form.dataset.dsbForm ?? '',
    lang: ctx.lang,
    page,
    fields,
    utm,
    hp: honeypot?.value ?? '',
    elapsed_ms: Math.max(0, Math.round(now - startedAt)),
  };
}

function setStatus(form: HTMLFormElement, state: 'sending' | 'error' | 'success' | '', message = '') {
  form.dataset.state = state;
  const status = form.querySelector<HTMLElement>('[data-form-status]');
  if (status) status.textContent = message;
}

function validationMessage(ctx: PageContext, input: HTMLInputElement): string {
  const v = input.validity;
  if (v.valueMissing) return t(ctx, input.type === 'checkbox' ? 'form.consent' : 'form.required');
  if (input.type === 'email' && (v.typeMismatch || v.patternMismatch)) return t(ctx, 'form.email');
  if (input.type === 'tel' && v.patternMismatch) return t(ctx, 'form.phone');
  return t(ctx, 'form.invalid');
}

/** Shows our own translated messages instead of the browser's (which follow the browser language, not the page). */
function validate(form: HTMLFormElement, ctx: PageContext): boolean {
  let first: HTMLInputElement | null = null;
  for (const input of all<HTMLInputElement>('input, select, textarea', form)) {
    if (!input.name || input.name === 'website') continue;
    const error = form.querySelector<HTMLElement>(`[data-error-for="${input.name}"]`);
    input.setCustomValidity('');
    const ok = input.checkValidity();
    input.toggleAttribute('aria-invalid', !ok);
    if (error) error.textContent = ok ? '' : validationMessage(ctx, input);
    if (!ok) first ??= input;
  }
  first?.focus();
  return first === null;
}

const SERVER_ERRORS: Record<string, string> = {
  required: 'form.required',
  consent: 'form.consent',
  phone: 'form.phone',
  email: 'form.email',
  invalid: 'form.invalid',
};

/**
 * The bridge's field errors (422 {errors: {field: code}}) shown like the browser-side ones. Returns false
 * when none of the fields is on the form, so the generic error message is shown instead.
 */
export function showServerErrors(form: HTMLFormElement, ctx: PageContext, errors: Record<string, string>): boolean {
  let first: HTMLElement | null = null;
  for (const [name, code] of Object.entries(errors)) {
    const input = form.querySelector<HTMLInputElement>(`[name="${CSS.escape(name)}"]`);
    if (!input) continue;
    input.setAttribute('aria-invalid', 'true');
    const error = form.querySelector<HTMLElement>(`[data-error-for="${CSS.escape(name)}"]`);
    if (error) error.textContent = t(ctx, SERVER_ERRORS[code] ?? 'form.invalid');
    first ??= input;
  }
  first?.focus();
  return first !== null;
}

export function initForms(ctx: PageContext, win: Window = window): void {
  const doc = win.document;
  const forms = all<HTMLFormElement>('form[data-dsb-form]', doc);
  const utm = captureUtm(win);
  const shownAt = win.performance.now();

  for (const form of forms) {
    form.noValidate = true;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.dataset.state === 'sending' || !validate(form, ctx)) return;
      setStatus(form, 'sending', t(ctx, 'form.sending'));
      const submit = form.querySelector<HTMLButtonElement>('[type="submit"]');
      if (submit) submit.disabled = true;
      const payload = buildPayload(form, ctx, shownAt, win.performance.now(), utm, win.location.pathname);
      try {
        const response = await win.fetch(form.dataset.endpoint || DEFAULT_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'same-origin',
        });
        const body = (await response.json().catch(() => null)) as {
          success?: boolean;
          errors?: Record<string, string>;
        } | null;
        if (response.status === 422 && body?.errors && showServerErrors(form, ctx, body.errors)) {
          setStatus(form, 'error', '');
          return;
        }
        if (!response.ok || body?.success === false) throw new Error(String(response.status));
        setStatus(form, 'success', form.dataset.success ?? t(ctx, 'form.success'));
        form.reset();
        const download = form.dataset.download;
        if (download) {
          // The link waits in a <template> so crawlers and keyboard users never meet a link without a target.
          const template = form.querySelector<HTMLTemplateElement>('template[data-form-download]');
          let link = form.querySelector<HTMLAnchorElement>('a[data-form-download-link]');
          if (!link && template) {
            link = template.content.querySelector('a')?.cloneNode(true) as HTMLAnchorElement | null;
            if (link) {
              link.dataset.formDownloadLink = '';
              template.after(link);
            }
          }
          if (link) {
            link.href = download;
            link.focus();
          }
        }
        form.dispatchEvent(new CustomEvent('dsb:lead', { bubbles: true, detail: { form: payload.form } }));
      } catch {
        setStatus(form, 'error', t(ctx, 'form.error'));
      } finally {
        if (submit) submit.disabled = false;
      }
    });
  }

  // Links that open a form with values filled in, e.g. "Register interest" for a masterplan unit:
  // <a href="#register" data-prefill='{"unit":"A-101"}'>. Unknown fields are added as hidden inputs;
  // the special key "_download" sets the file revealed after submitting (gated brochures).
  doc.addEventListener('click', (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-prefill][href^="#"]');
    if (!link) return;
    const target = doc.getElementById(link.hash.slice(1));
    const form = target?.matches('form')
      ? (target as HTMLFormElement)
      : target?.querySelector<HTMLFormElement>('form[data-dsb-form]');
    if (!form) return;
    let values: Record<string, string> = {};
    try {
      values = JSON.parse(link.dataset.prefill ?? '{}') as Record<string, string>;
    } catch {
      return;
    }
    for (const [name, value] of Object.entries(values)) {
      // "_download": the file a gated brochure form reveals after a successful submit.
      if (name === '_download') {
        form.dataset.download = String(value);
        continue;
      }
      let field = form.querySelector<HTMLInputElement>(`[name="${CSS.escape(name)}"]`);
      if (!field) {
        field = doc.createElement('input');
        field.type = 'hidden';
        field.name = name;
        form.prepend(field);
      }
      field.value = String(value);
    }
  });
}
