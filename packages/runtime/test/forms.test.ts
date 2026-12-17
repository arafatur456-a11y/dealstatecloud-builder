import { t } from '../src/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPayload, captureUtm } from '../src/index';
import { initForms } from '../src/modules/forms';

const ctx = {
  lang: 'ar',
  dir: 'rtl',
  digits: 'latn',
  strings: {
    'form.required': 'مطلوب',
    'form.phone': 'جوال غير صحيح',
    'form.error': 'تعذر الإرسال',
    'form.success': 'شكراً',
  },
} as const;

const formHtml = `
  <section id="register">
    <form data-dsb-form="register-interest" data-endpoint="/erp-bridge/index.php?route=lead" data-download="/media/brochure.pdf">
      <input name="name" required><span data-error-for="name"></span>
      <input name="phone" type="tel" required pattern="\\+?[0-9 ]{8,16}"><span data-error-for="phone"></span>
      <input name="consent" type="checkbox">
      <input name="website" tabindex="-1">
      <p data-form-status></p>
      <template data-form-download><a class="btn" download>Download</a></template>
      <button type="submit">Send</button>
    </form>
  </section>
  <a id="pick" href="#register" data-prefill='{"unit":"A-101"}'>Register for A-101</a>`;

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('lead forms', () => {
  it('builds the payload the bridge expects', () => {
    document.body.innerHTML = formHtml;
    const form = document.querySelector('form')!;
    form.querySelector<HTMLInputElement>('[name="name"]')!.value = '  Sara  ';
    form.querySelector<HTMLInputElement>('[name="consent"]')!.checked = true;
    const payload = buildPayload(form, ctx, 1000, 5200, { utm_source: 'ig' }, '/ar/');
    expect(payload).toEqual({
      form: 'register-interest',
      lang: 'ar',
      page: '/ar/',
      fields: { name: 'Sara', phone: '', consent: true },
      utm: { utm_source: 'ig' },
      hp: '',
      elapsed_ms: 4200,
    });
  });

  it('shows translated errors and does not send an invalid form', async () => {
    document.body.innerHTML = formHtml;
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    initForms(ctx);
    document.querySelector('form')!.requestSubmit();
    await flush();
    expect(fetch).not.toHaveBeenCalled();
    expect(document.querySelector('[data-error-for="name"]')!.textContent).toBe('مطلوب');
  });

  it('shows the field errors the bridge returns', async () => {
    document.body.innerHTML = formHtml;
    const body = JSON.stringify({ success: false, code: 'livix_invalid', errors: { phone: 'phone' } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 422 })));
    initForms(ctx);
    const form = document.querySelector('form')!;
    form.querySelector<HTMLInputElement>('[name="name"]')!.value = 'Sara';
    form.querySelector<HTMLInputElement>('[name="phone"]')!.value = '+966 1234 5678';
    form.querySelector<HTMLInputElement>('[name="consent"]')!.checked = true;
    form.requestSubmit();
    await flush();
    await flush();
    expect(form.dataset.state).toBe('error');
    expect(document.querySelector('[data-error-for="phone"]')!.textContent).toBe(t(ctx, 'form.phone'));
    expect(form.querySelector('[name="phone"]')!.getAttribute('aria-invalid')).toBe('true');
  });

  it('sends a valid form, shows success and reveals a gated download', async () => {
    document.body.innerHTML = formHtml;
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 202 }));
    vi.stubGlobal('fetch', fetch);
    initForms(ctx);
    document.getElementById('pick')!.click();
    const form = document.querySelector('form')!;
    form.querySelector<HTMLInputElement>('[name="name"]')!.value = 'Sara';
    form.querySelector<HTMLInputElement>('[name="phone"]')!.value = '+966500000000';
    form.requestSubmit();
    await flush();
    await flush();
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/erp-bridge/index.php?route=lead');
    expect(JSON.parse(init.body).fields).toMatchObject({ name: 'Sara', phone: '+966500000000', unit: 'A-101' });
    expect(form.dataset.state).toBe('success');
    const link = form.querySelector<HTMLAnchorElement>('a[data-form-download-link]')!;
    expect(link.textContent).toBe('Download');
    expect(link.getAttribute('href')).toBe('/media/brochure.pdf');
    expect(document.activeElement).toBe(link);
  });

  it('lets a link choose which file the form unlocks', () => {
    document.body.innerHTML =
      formHtml + `<a id="b" href="#register" data-prefill='{"brochure":"EN","_download":"/media/b-en.pdf"}'>B</a>`;
    initForms(ctx);
    document.getElementById('b')!.click();
    const form = document.querySelector('form')!;
    expect(form.dataset.download).toBe('/media/b-en.pdf');
    expect(form.querySelector<HTMLInputElement>('[name="brochure"]')!.value).toBe('EN');
    expect(form.querySelector('[name="_download"]')).toBeNull();
  });

  it('shows an error when the bridge refuses the lead', async () => {
    document.body.innerHTML = formHtml;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"success":false}', { status: 429 })));
    initForms(ctx);
    const form = document.querySelector('form')!;
    form.querySelector<HTMLInputElement>('[name="name"]')!.value = 'Sara';
    form.querySelector<HTMLInputElement>('[name="phone"]')!.value = '+966500000000';
    form.requestSubmit();
    await flush();
    await flush();
    expect(form.dataset.state).toBe('error');
    expect(form.querySelector('[data-form-status]')!.textContent).toBe('تعذر الإرسال');
  });

  it('keeps UTM parameters for the rest of the visit', () => {
    const win = {
      location: { search: '?utm_source=google&utm_campaign=launch&x=1' },
      sessionStorage,
    } as unknown as Window;
    expect(captureUtm(win)).toEqual({ utm_source: 'google', utm_campaign: 'launch' });
    const later = { location: { search: '' }, sessionStorage } as unknown as Window;
    expect(captureUtm(later)).toEqual({ utm_source: 'google', utm_campaign: 'launch' });
  });
});
