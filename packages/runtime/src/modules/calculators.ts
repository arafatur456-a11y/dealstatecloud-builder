import { all, formatCurrency, formatNumber, parseNumber, readJson, t, type PageContext } from '../core';

/** Monthly payment of a fixed-rate loan (standard amortisation). */
export function monthlyPayment(principal: number, annualRatePercent: number, years: number): number {
  const months = Math.max(1, Math.round(years * 12));
  if (principal <= 0) return 0;
  const rate = annualRatePercent / 100 / 12;
  if (rate === 0) return principal / months;
  return (principal * rate) / (1 - Math.pow(1 + rate, -months));
}

export interface MortgageResult {
  loan: number;
  monthly: number;
  totalInterest: number;
}

export function mortgage(price: number, downPercent: number, annualRatePercent: number, years: number): MortgageResult {
  const loan = Math.max(0, price * (1 - Math.min(100, Math.max(0, downPercent)) / 100));
  const monthly = monthlyPayment(loan, annualRatePercent, years);
  return { loan, monthly, totalInterest: Math.max(0, monthly * Math.round(years * 12) - loan) };
}

export interface PlanMilestone {
  label: string;
  percent: number;
}

/** Amount due at each milestone; the last one absorbs rounding so the total equals the price. */
export function planAmounts(price: number, milestones: PlanMilestone[]): number[] {
  const amounts = milestones.map((m) => Math.round((price * m.percent) / 100));
  if (amounts.length) {
    const drift = Math.round(price) - amounts.reduce((sum, a) => sum + a, 0);
    amounts[amounts.length - 1]! += drift;
  }
  return amounts;
}

/**
 * Mortgage calculator: [data-mortgage] containing inputs named price, down, rate, years and outputs
 * [data-out="monthly|loan|interest"]. Recalculates on every input.
 */
export function initMortgage(ctx: PageContext, root: ParentNode = document): void {
  for (const calc of all('[data-mortgage]', root)) {
    const field = (name: string) => calc.querySelector<HTMLInputElement>(`[name="${name}"]`);
    const out = (name: string) => calc.querySelector<HTMLElement>(`[data-out="${name}"]`);
    const update = () => {
      const result = mortgage(
        parseNumber(field('price')?.value ?? '0'),
        parseNumber(field('down')?.value ?? '0'),
        parseNumber(field('rate')?.value ?? '0'),
        parseNumber(field('years')?.value ?? '1'),
      );
      const set = (name: string, value: number) => {
        const el = out(name);
        if (el) el.textContent = formatCurrency(value, ctx);
      };
      set('monthly', result.monthly);
      set('loan', result.loan);
      set('interest', result.totalInterest);
      for (const label of all('[data-out-for]', calc)) {
        const input = field(label.dataset.outFor ?? '');
        if (input) label.textContent = formatNumber(parseNumber(input.value), ctx, 2);
      }
    };
    calc.addEventListener('input', update);
    update();
  }
}

interface PlanConfig {
  plans: { name: string; milestones: PlanMilestone[] }[];
  /** Optional: unit types or units with prices, offered in a select. */
  prices?: { label: string; price: number }[];
  defaultPrice: number;
}

/**
 * Payment plan breakdown: [data-payment-plan] with a JSON config, a plan select [name="plan"], a price
 * select or input [name="price"] and a table body [data-out="rows"]. Rows are rebuilt on change.
 */
export function initPaymentPlans(ctx: PageContext, root: ParentNode = document): void {
  for (const widget of all('[data-payment-plan]', root)) {
    const config = readJson<PlanConfig>(widget);
    const rows = widget.querySelector<HTMLElement>('[data-out="rows"]');
    if (!config?.plans.length || !rows) continue;
    const planInput = widget.querySelector<HTMLSelectElement>('[name="plan"]');
    const priceInput = widget.querySelector<HTMLInputElement | HTMLSelectElement>('[name="price"]');
    const total = widget.querySelector<HTMLElement>('[data-out="total"]');
    const update = () => {
      const plan = config.plans[Number(planInput?.value ?? 0)] ?? config.plans[0]!;
      const price = priceInput ? parseNumber(priceInput.value) || config.defaultPrice : config.defaultPrice;
      const amounts = planAmounts(price, plan.milestones);
      const doc = widget.ownerDocument;
      rows.replaceChildren(
        ...plan.milestones.map((milestone, index) => {
          const tr = doc.createElement('tr');
          const cells = [
            milestone.label,
            `${formatNumber(milestone.percent, ctx, 2)}%`,
            formatCurrency(amounts[index] ?? 0, ctx),
          ];
          for (const text of cells) {
            const td = doc.createElement('td');
            td.textContent = text;
            tr.append(td);
          }
          tr.style.setProperty('--share', String(milestone.percent));
          return tr;
        }),
      );
      if (total) total.textContent = t(ctx, 'plan.total', { amount: formatCurrency(price, ctx) });
    };
    widget.addEventListener('change', update);
    widget.addEventListener('input', update);
    update();
  }
}
