import { describe, expect, it } from 'vitest';
import { monthlyPayment, mortgage, planAmounts } from '../src/index';
import { initMortgage, initPaymentPlans } from '../src/modules/calculators';

const ctx = { lang: 'en', dir: 'ltr', digits: 'latn', strings: { 'plan.total': 'Total: {amount}' } } as const;

describe('mortgage maths', () => {
  it('matches the standard amortisation formula', () => {
    // 1,000,000 over 25 years at 5% → 5,845.90 a month
    expect(monthlyPayment(1_000_000, 5, 25)).toBeCloseTo(5845.9, 1);
  });

  it('handles a zero rate and an empty loan', () => {
    expect(monthlyPayment(120_000, 0, 10)).toBe(1000);
    expect(monthlyPayment(0, 5, 25)).toBe(0);
  });

  it('applies the down payment and reports the interest', () => {
    const result = mortgage(1_250_000, 20, 5, 25);
    expect(result.loan).toBe(1_000_000);
    expect(result.totalInterest).toBeCloseTo(5845.9 * 300 - 1_000_000, -2);
    expect(mortgage(500_000, 150, 5, 25).loan).toBe(0);
  });
});

describe('payment plan maths', () => {
  it('splits the price by milestone and keeps the total exact', () => {
    const amounts = planAmounts(1_000_001, [
      { label: 'a', percent: 33.33 },
      { label: 'b', percent: 33.33 },
      { label: 'c', percent: 33.34 },
    ]);
    expect(amounts.reduce((s, a) => s + a, 0)).toBe(1_000_001);
  });
});

describe('calculator widgets', () => {
  it('updates the mortgage outputs as the visitor types', () => {
    document.body.innerHTML = `
      <div data-mortgage>
        <input name="price" value="1,250,000"><input name="down" value="20">
        <input name="rate" value="5"><input name="years" value="25">
        <output data-out="monthly"></output><output data-out="loan"></output>
      </div>`;
    initMortgage(ctx);
    expect(document.querySelector('[data-out="loan"]')!.textContent).toMatch(/1,000,000/);
    expect(document.querySelector('[data-out="monthly"]')!.textContent).toMatch(/5,846/);
    const price = document.querySelector<HTMLInputElement>('[name="price"]')!;
    price.value = '625000';
    price.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.querySelector('[data-out="loan"]')!.textContent).toMatch(/500,000/);
  });

  it('builds the payment plan table for the chosen plan and price', () => {
    document.body.innerHTML = `
      <div data-payment-plan>
        <script type="application/json">{"defaultPrice":1000000,"plans":[
          {"name":"A","milestones":[{"label":"Booking","percent":10},{"label":"Handover","percent":90}]},
          {"name":"B","milestones":[{"label":"Booking","percent":50},{"label":"Handover","percent":50}]}]}</script>
        <select name="plan"><option value="0">A</option><option value="1">B</option></select>
        <select name="price"><option value="1000000">1M</option><option value="2000000">2M</option></select>
        <table><tbody data-out="rows"></tbody></table><p data-out="total"></p>
      </div>`;
    initPaymentPlans(ctx);
    const rows = () => Array.from(document.querySelectorAll('tbody tr')).map((tr) => tr.textContent);
    expect(rows()).toEqual([
      expect.stringMatching(/Booking10%.*100,000/),
      expect.stringMatching(/Handover90%.*900,000/),
    ]);
    const plan = document.querySelector<HTMLSelectElement>('[name="plan"]')!;
    plan.value = '1';
    document.querySelector<HTMLSelectElement>('[name="price"]')!.value = '2000000';
    plan.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rows()).toEqual([expect.stringMatching(/1,000,000/), expect.stringMatching(/1,000,000/)]);
    expect(document.querySelector('[data-out="total"]')!.textContent).toMatch(/Total: SAR\s?2,000,000/);
  });
});
