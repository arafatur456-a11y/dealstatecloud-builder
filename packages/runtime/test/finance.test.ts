import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { finance, financeSchedule, initFinance } from '../src/modules/calculators';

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

  it('splits each year into principal and profit and ends at nothing owed', () => {
    const rows = financeSchedule(1_920_000, 5.5, 25);
    const { monthly } = finance(2_400_000, 20, 5.5, 25);
    expect(rows).toHaveLength(25);
    expect(rows[0]!.principal + rows[0]!.profit).toBeCloseTo(monthly * 12, 4);
    expect(rows[0]!.profit).toBeGreaterThan(rows[24]!.profit);
    expect(rows.reduce((sum, row) => sum + row.principal, 0)).toBeCloseTo(1_920_000, 2);
    expect(rows[24]!.balance).toBeCloseTo(0, 2);
    expect(financeSchedule(0, 5, 20)).toEqual([]);
  });

  it('caps the down payment at 90% and handles nothing to finance', () => {
    expect(finance(1_000_000, 120, 5, 20).loan).toBeCloseTo(100_000, 6);
    expect(finance(0, 20, 5, 20)).toMatchObject({ monthly: 0, total: 0, principalShare: 0 });
  });
});

describe('home finance calculator', () => {
  // Figures ease to new values; with reduced motion they are written at once, which the checks below read.
  beforeEach(() => document.documentElement.classList.add('motion-reduced'));
  afterEach(() => {
    document.documentElement.classList.remove('motion-reduced');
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
        <input name="price" value="2400000"><input name="price_range" type="range" min="300000" max="15000000" step="50000">
        <input name="down" type="range" min="0" max="90" value="20"><input name="down_amount">
        <input name="years" type="range" min="5" max="30" value="25"><input name="years_input" type="number">
        <input name="rate" value="5.5"><input name="rate_range" type="range" min="2" max="10" step="0.05">
        <button type="button" data-tab="summary" aria-selected="true">Summary</button>
        <button type="button" data-tab="schedule" aria-selected="false">Year by year</button>
        <div data-view="summary"></div><div data-view="schedule" hidden><table><tbody data-schedule></tbody></table></div>
        <button type="button" data-finance-open>Talk</button>
        <output data-out="down"></output><output data-out="years"></output>
        <bdi data-out="monthly"></bdi><bdi data-out="loan"></bdi><bdi data-out="interest"></bdi><bdi data-out="total"></bdi>
        <bdi data-out="principal"></bdi><bdi data-out="profit"></bdi><div data-share></div>
        <dialog data-finance-dialog><button type="button" data-finance-close>x</button><p data-out="recap"></p>
        <form><input name="name"><div class="field"><textarea name="details"></textarea></div></form></dialog>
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
    expect(document.querySelectorAll('[data-schedule] tr')).toHaveLength(25);

    // Typing 720,000 SAR down moves the slider to 30%.
    const amount = $('[name="down_amount"]');
    amount.value = '720000';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('[name="down"]').value).toBe('30');
    expect(flat($('[data-out="loan"]').textContent)).toBe('SAR 1,680,000');

    // The second controls follow and lead: the rate slider, the term field.
    expect([$('[name="price_range"]').value, $('[name="years_input"]').value, $('[name="rate_range"]').value]).toEqual([
      '2400000',
      '25',
      '5.5',
    ]);
    const term = $('[name="years_input"]');
    term.value = '20';
    term.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('[name="years"]').value).toBe('20');
    expect(document.querySelectorAll('[data-schedule] tr')).toHaveLength(20);
    const rateSlider = $('[name="rate_range"]');
    rateSlider.value = '4.5';
    rateSlider.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('[name="rate"]').value).toBe('4.5');
    // 1.68 M at 4.5% over 20 years
    expect(flat($('[data-out="monthly"]').textContent)).toBe('SAR 10,629');
    term.value = '25';
    term.dispatchEvent(new Event('input', { bubbles: true }));
    rateSlider.value = '5.5';
    rateSlider.dispatchEvent(new Event('input', { bubbles: true }));

    // Tabs switch the view; the adviser button opens the dialog with the recap.
    $<HTMLButtonElement>('[data-tab="schedule"]').click();
    expect($<HTMLElement>('[data-view="schedule"]').hidden).toBe(false);
    expect($<HTMLElement>('[data-view="summary"]').hidden).toBe(true);
    expect($('[data-tab="schedule"]').getAttribute('aria-selected')).toBe('true');
    $<HTMLButtonElement>('[data-finance-open]').click();
    expect($<HTMLDialogElement>('dialog').open).toBe(true);
    expect(flat($('[data-out="recap"]').textContent)).toMatch(/SAR 2,400,000 .* → SAR [\d,]+ \/ month$/);
    $<HTMLButtonElement>('[data-finance-close]').click();
    expect($<HTMLDialogElement>('dialog').open).toBe(false);

    // A neighbourhood sets its typical price; a preset sets price, down payment and term and shows as pressed.
    const area = $<HTMLSelectElement>('[name="area"]');
    area.value = 'Hittin';
    area.dispatchEvent(new Event('change'));
    expect($('[name="price"]').value).toBe('3,600,000');
    $<HTMLButtonElement>('[data-preset]').click();
    expect([$('[name="price"]').value, $('[name="down"]').value, $('[name="years"]').value]).toEqual([
      '900,000',
      '30',
      '15',
    ]);
    expect($('[data-preset]').getAttribute('aria-pressed')).toBe('true');
    expect($<HTMLTextAreaElement>('textarea').value.replace(/[^\S\n]/g, ' ')).toMatch(
      /^Hittin · SAR 900,000 · Down 30% \(SAR 270,000\) · 15 years · Rate 5\.5%\nSAR 5,148 \/ month\nFinanced SAR 630,000 · Total SAR 926,/,
    );
  });

  it('eases figures to their new value when motion is allowed', async () => {
    document.documentElement.classList.remove('motion-reduced');
    const $ = mount();
    initFinance(en);
    const preset = $<HTMLButtonElement>('[data-preset]');
    preset.click();
    const midway = flat($('[data-out="loan"]').textContent);
    expect(midway).toBe('SAR 1,920,000'); // the old value until the next frame
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(flat($('[data-out="loan"]').textContent)).toBe('SAR 630,000');
  });

  it('opens on the neighbourhood named in ?area= and formats in Arabic', () => {
    history.replaceState(null, '', '/ar/neighbourhoods/?area=malqa');
    const $ = mount();
    initFinance(ar);
    expect($<HTMLSelectElement>('[name="area"]').value).toBe('Al Malqa');
    expect($('[name="price"]').value).toBe('3,200,000');
    expect($('[data-out="monthly"]').textContent).toMatch(/ر\.س/);
  });
});
