import { afterEach, describe, expect, it } from 'vitest';
import { finance, initFinance } from '../src/modules/calculators';

const en = { lang: 'en', dir: 'ltr', digits: 'latn', strings: {} } as const;
const ar = { lang: 'ar', dir: 'rtl', digits: 'latn', strings: {} } as const;
const flat = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ');

describe('home finance maths', () => {
  it('gives the instalment, loan, profit, total and principal share', () => {
    // 2.4 M, 20% down, 5.5%, 25 years → 1.92 M financed, 11,790.48 a month
    const r = finance(2_400_000, 20, 5.5, 25);
    expect(r.downAmount).toBe(480_000);
    expect(r.loan).toBe(1_920_000);
    expect(r.monthly).toBeCloseTo(11_790.48, 1);
    expect(r.total).toBeCloseTo(r.monthly * 300, 4);
    expect(r.totalInterest).toBeCloseTo(r.total - r.loan, 4);
    expect(r.principalShare).toBeCloseTo((1_920_000 / r.total) * 100, 6);
  });

  it('caps the down payment at 90% and handles nothing to finance', () => {
    expect(finance(1_000_000, 120, 5, 20).loan).toBeCloseTo(100_000, 6);
    expect(finance(0, 20, 5, 20)).toMatchObject({ monthly: 0, total: 0, principalShare: 0 });
  });
});

describe('home finance calculator', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
  });

  const mount = () => {
    document.body.innerHTML = `
      <div data-finance data-down-label="Down" data-years-unit="years" data-rate-label="Rate" data-per-month="/ month"
        data-loan-label="Financed" data-total-label="Total">
        <button type="button" data-preset data-price="900000" data-down="30" data-years="15">Flat</button>
        <select name="area"><option value="">Any</option>
          <option value="Hittin" data-slug="hittin" data-price="3600000">Hittin</option>
          <option value="Al Malqa" data-slug="malqa" data-price="3200000">Al Malqa</option></select>
        <input name="price" value="2400000">
        <input name="down" type="range" min="0" max="90" value="20"><input name="down_amount">
        <input name="years" type="range" min="5" max="30" value="25"><input name="rate" value="5.5">
        <output data-out="down"></output><output data-out="years"></output>
        <bdi data-out="monthly"></bdi><bdi data-out="loan"></bdi><bdi data-out="interest"></bdi><bdi data-out="total"></bdi>
        <bdi data-out="principal"></bdi><bdi data-out="profit"></bdi><div data-share></div>
        <form><div class="field"><textarea name="details"></textarea></div></form>
      </div>`;
    const $ = <T extends Element = HTMLInputElement>(s: string) => document.querySelector<T>(s)!;
    return $;
  };

  it('shows the figures in SAR, keeps the down payment in % and SAR in step, and fills the lead', () => {
    const $ = mount();
    initFinance(en);
    expect(flat($('[data-out="monthly"]').textContent)).toBe('SAR 11,790');
    expect(flat($('[data-out="loan"]').textContent)).toBe('SAR 1,920,000');
    expect($('[name="down_amount"]').value).toBe('480,000');
    expect($('[data-out="principal"]').textContent).toBe('54%');
    expect($('[data-out="profit"]').textContent).toBe('46%');
    expect($<HTMLElement>('[data-share]').style.getPropertyValue('--principal')).toMatch(/^54\.\d\d%$/);
    expect($<HTMLElement>('.field').hidden).toBe(true);

    // Typing 720,000 SAR down moves the slider to 30%.
    const amount = $('[name="down_amount"]');
    amount.value = '720000';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('[name="down"]').value).toBe('30');
    expect(flat($('[data-out="loan"]').textContent)).toBe('SAR 1,680,000');

    // A neighbourhood sets its typical price; a preset sets price, down payment and term and shows as pressed.
    const area = $<HTMLSelectElement>('[name="area"]');
    area.value = 'Hittin';
    area.dispatchEvent(new Event('change'));
    expect($('[name="price"]').value).toBe('3600000');
    $<HTMLButtonElement>('[data-preset]').click();
    expect([$('[name="price"]').value, $('[name="down"]').value, $('[name="years"]').value]).toEqual([
      '900000',
      '30',
      '15',
    ]);
    expect($('[data-preset]').getAttribute('aria-pressed')).toBe('true');
    expect($<HTMLTextAreaElement>('textarea').value.replace(/[^\S\n]/g, ' ')).toMatch(
      /^Hittin · SAR 900,000 · Down 30% \(SAR 270,000\) · 15 years · Rate 5\.5%\nSAR 5,148 \/ month\nFinanced SAR 630,000 · Total SAR 926,/,
    );
  });

  it('opens on the neighbourhood named in ?area= and formats in Arabic', () => {
    history.replaceState(null, '', '/ar/neighbourhoods/?area=malqa');
    const $ = mount();
    initFinance(ar);
    expect($<HTMLSelectElement>('[name="area"]').value).toBe('Al Malqa');
    expect($('[name="price"]').value).toBe('3200000');
    expect($('[data-out="monthly"]').textContent).toMatch(/ر\.س/);
  });
});
