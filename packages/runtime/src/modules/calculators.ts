import {
  all,
  formatCurrency,
  formatNumber,
  parseNumber,
  prefersReducedMotion,
  readJson,
  t,
  type PageContext,
} from '../core';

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

export type ValuationType = 'villa' | 'apartment' | 'duplex' | 'penthouse' | 'land';
export type ValuationFinish = 'shell' | 'standard' | 'luxury';

/** How each type compares with the district's typical price per m² (built area; plot area for land). */
export const VALUATION_TYPE: Record<ValuationType, { factor: number; typical: [number, number] }> = {
  villa: { factor: 1, typical: [250, 1200] },
  apartment: { factor: 0.92, typical: [70, 400] },
  duplex: { factor: 0.96, typical: [150, 600] },
  penthouse: { factor: 1.22, typical: [150, 800] },
  land: { factor: 0.55, typical: [300, 5000] },
};
export const VALUATION_FINISH: Record<ValuationFinish, number> = { shell: 0.8, standard: 1, luxury: 1.2 };

export interface ValuationInput {
  /** The district's typical price per m² for the purpose (SAR; per year for rent). */
  rate: number;
  type: ValuationType;
  finish: ValuationFinish;
  area: number;
  /** Half the range, in percent of the middle estimate. */
  spread: number;
  purpose: 'sale' | 'rent';
}

export interface ValuationResult {
  min: number;
  max: number;
  perM2: number;
  confident: boolean;
}

/**
 * A price range for a home: the district rate adjusted for type and finish, times the area. Sizes far from
 * what the district usually trades widen the range and lower the confidence. Rounded to 10,000 SAR (sale) or
 * 1,000 SAR (annual rent).
 */
export function valuation(input: ValuationInput): ValuationResult | null {
  const type = VALUATION_TYPE[input.type] ?? VALUATION_TYPE.villa;
  const finish = input.type === 'land' ? 1 : (VALUATION_FINISH[input.finish] ?? 1);
  if (!(input.rate > 0) || !(input.area > 0)) return null;
  const perM2 = input.rate * type.factor * finish;
  const mid = perM2 * input.area;
  const confident = input.area >= type.typical[0] && input.area <= type.typical[1];
  const spread = (Math.min(25, Math.max(2, input.spread || 8)) / 100) * (confident ? 1 : 1.6);
  const step = input.purpose === 'rent' ? 1000 : 10000;
  const round = (n: number) => Math.max(step, Math.round(n / step) * step);
  return { min: round(mid * (1 - spread)), max: round(mid * (1 + spread)), perM2: Math.round(perM2), confident };
}

/**
 * Valuation calculator: [data-valuator] with district options carrying data-city, data-sale and data-rent,
 * selects for city, type and finish, an area input and purpose radios ([data-calc="…"]), and outputs
 * [data-out="min|max|rate|confidence|label"]. The city list is built from the districts. The estimate and the
 * choices are written into the lead form's textarea, so the ERP lead carries them.
 */
export function initValuator(ctx: PageContext, root: ParentNode = document): void {
  for (const calc of all('[data-valuator]', root)) {
    if (calc.dataset.valuatorReady) continue;
    const pick = <T extends Element>(name: string) => calc.querySelector<T>(`[data-calc="${name}"]`);
    const city = pick<HTMLSelectElement>('city');
    const district = pick<HTMLSelectElement>('district');
    const type = pick<HTMLSelectElement>('type');
    const finish = pick<HTMLSelectElement>('finish');
    const area = pick<HTMLInputElement>('area');
    if (!city || !district || !type || !finish || !area) continue;
    calc.dataset.valuatorReady = '1';
    const out = (name: string) => calc.querySelector<HTMLElement>(`[data-out="${name}"]`);
    const options = Array.from(district.options).map((o) => o.cloneNode(true) as HTMLOptionElement);
    const cities = [...new Set(options.map((o) => o.dataset.city ?? ''))].filter(Boolean);
    city.replaceChildren(
      ...cities.map((name) => {
        const option = calc.ownerDocument.createElement('option');
        option.value = option.textContent = name;
        return option;
      }),
    );
    const details = calc.querySelector<HTMLTextAreaElement>('form textarea');
    const detailsField = details?.closest<HTMLElement>('.field');
    if (detailsField) detailsField.hidden = true;
    const areaLabel = calc.querySelector<HTMLElement>('[data-area-label]');

    const fillDistricts = () => {
      const keep = district.value;
      district.replaceChildren(...options.filter((o) => o.dataset.city === city.value).map((o) => o.cloneNode(true)));
      if (Array.from(district.options).some((o) => o.value === keep)) district.value = keep;
    };
    const update = () => {
      const purpose = (calc.querySelector<HTMLInputElement>('[data-calc="purpose"]:checked')?.value ?? 'sale') as
        'sale' | 'rent';
      const option = district.options[district.selectedIndex];
      const kind = type.value as ValuationType;
      finish.disabled = kind === 'land';
      if (areaLabel) areaLabel.textContent = (kind === 'land' ? areaLabel.dataset.plot : areaLabel.dataset.built) ?? '';
      const result = valuation({
        rate: parseNumber((purpose === 'rent' ? option?.dataset.rent : option?.dataset.sale) ?? '0'),
        type: kind,
        finish: finish.value as ValuationFinish,
        area: parseNumber(area.value),
        spread: parseNumber(calc.dataset.spread ?? '8'),
        purpose,
      });
      const label = out('label');
      if (label) label.textContent = (purpose === 'rent' ? label.dataset.rent : label.dataset.sale) ?? '';
      const set = (name: string, text: string) => {
        const el = out(name);
        if (el) el.textContent = text;
      };
      set('min', result ? formatCurrency(result.min, ctx) : '–');
      set('max', result ? formatCurrency(result.max, ctx) : '–');
      set('rate', result ? formatCurrency(result.perM2, ctx) : '–');
      const confidence = out('confidence');
      if (confidence) {
        confidence.textContent = result
          ? ((result.confident ? confidence.dataset.high : confidence.dataset.low) ?? '')
          : '–';
        confidence.dataset.level = result?.confident ? 'high' : 'low';
      }
      if (details) {
        const chosen = (select: HTMLSelectElement) => select.options[select.selectedIndex]?.text.trim() ?? '';
        const purposeText =
          calc.querySelector<HTMLInputElement>('[data-calc="purpose"]:checked')?.parentElement?.textContent?.trim() ??
          '';
        const facts = [
          chosen(city),
          chosen(district),
          chosen(type),
          `${formatNumber(parseNumber(area.value), ctx)} m²`,
        ];
        if (kind !== 'land') facts.push(chosen(finish));
        facts.push(purposeText);
        const range = result
          ? `${formatCurrency(result.min, ctx)} – ${formatCurrency(result.max, ctx)} (${formatCurrency(result.perM2, ctx)} / m²)`
          : '';
        details.value = [facts.join(' · '), range].filter(Boolean).join('\n');
      }
    };
    city.addEventListener('change', () => {
      fillDistricts();
      update();
    });
    calc.addEventListener('change', update);
    calc.addEventListener('input', (event) => {
      if (!(event.target as Element).closest('form')) update();
    });
    fillDistricts();
    update();
  }
}

export interface FinanceResult extends MortgageResult {
  downAmount: number;
  total: number;
  /** Share of the total repaid that is the financed amount (0–100); the rest is profit. */
  principalShare: number;
}

/** A home finance estimate: mortgage() plus the down payment in SAR, the total repaid and the principal share. */
export function finance(price: number, downPercent: number, annualRatePercent: number, years: number): FinanceResult {
  const down = Math.min(90, Math.max(0, downPercent));
  const result = mortgage(price, down, annualRatePercent, years);
  const total = result.loan + result.totalInterest;
  return {
    ...result,
    downAmount: Math.max(0, price) * (down / 100),
    total,
    principalShare: total > 0 ? (result.loan / total) * 100 : 0,
  };
}

export interface ScheduleYear {
  year: number;
  principal: number;
  profit: number;
  balance: number;
}

/** The year-by-year split of a monthly annuity: principal and profit paid in each year, and what is left owing. */
export function financeSchedule(loan: number, annualRatePercent: number, years: number): ScheduleYear[] {
  const n = Math.max(0, Math.round(years)) * 12;
  if (loan <= 0 || n === 0) return [];
  const r = annualRatePercent / 100 / 12;
  const monthly = r === 0 ? loan / n : (loan * r) / (1 - Math.pow(1 + r, -n));
  const rows: ScheduleYear[] = [];
  let balance = loan;
  for (let year = 1; year <= n / 12; year += 1) {
    let principal = 0;
    let profit = 0;
    for (let m = 0; m < 12; m += 1) {
      const interest = balance * r;
      profit += interest;
      principal += monthly - interest;
      balance -= monthly - interest;
    }
    rows.push({ year, principal, profit, balance: Math.max(0, balance) });
  }
  return rows;
}

/**
 * Home finance calculator: [data-finance] with inputs named price, down (range, %), down_amount (SAR), years
 * (range) and rate, each optionally paired with a second control (price_range, years_input, rate_range) that
 * follows it; an optional neighbourhood select [name="area"] whose options carry data-price; and preset buttons
 * [data-preset] with data-price, data-down and data-years. ?area=<slug> in the address picks the neighbourhood.
 * Outputs: [data-out="monthly|loan|interest|total|down|years|principal|profit|live|recap"], [data-share] (sets
 * --principal) and a year-by-year table body [data-schedule]. Tabs [data-tab] switch between [data-view] panels.
 * [data-finance-open] opens the <dialog data-finance-dialog> with the lead form; the figures are written into the
 * form's textarea (worded from data-down-label, data-years-unit, data-rate-label, data-per-month, data-loan-label
 * and data-total-label), so a financing enquiry carries them to the ERP. Figures ease to their new value over
 * 0.35 s, at once with reduced motion.
 */
export function initFinance(ctx: PageContext, root: ParentNode = document): void {
  for (const calc of all('[data-finance]', root)) {
    if (calc.dataset.financeReady) continue;
    const input = <T extends HTMLElement = HTMLInputElement>(name: string) => calc.querySelector<T>(`[name="${name}"]`);
    const price = input('price');
    const down = input('down');
    const years = input('years');
    const rate = input('rate');
    if (!price || !down || !years || !rate) continue;
    calc.dataset.financeReady = '1';
    const win = calc.ownerDocument.defaultView ?? window;
    const downAmount = input('down_amount');
    // Second controls for the same value: [primary, follower].
    const pairs = (
      [
        [price, input('price_range')],
        [years, input('years_input')],
        [rate, input('rate_range')],
      ] as const
    ).filter((pair): pair is readonly [HTMLInputElement, HTMLInputElement] => Boolean(pair[1]));
    const area = input<HTMLSelectElement>('area');
    const presets = all<HTMLButtonElement>('[data-preset]', calc);
    const share = calc.querySelector<HTMLElement>('[data-share]');
    const scheduleBody = calc.querySelector<HTMLElement>('[data-schedule]');
    const details = calc.querySelector<HTMLTextAreaElement>('form textarea');
    const detailsField = details?.closest<HTMLElement>('.field');
    if (detailsField) detailsField.hidden = true;
    const money = (n: number) => formatCurrency(n, ctx);
    const amountText = (n: number) => formatNumber(Math.round(n), ctx);
    const outs = (name: string) => all(`[data-out="${name}"]`, calc);
    const set = (name: string, text: string) => {
      for (const el of outs(name)) el.textContent = text;
    };
    // Money figures ease from the value they show to the new one.
    const shown = new WeakMap<Element, number>();
    const frames = new WeakMap<Element, number>();
    const tween = (name: string, value: number, format: (n: number) => string) => {
      for (const el of outs(name)) {
        const from = shown.get(el);
        shown.set(el, value);
        const pending = frames.get(el);
        if (pending) win.cancelAnimationFrame(pending);
        if (from === undefined || from === value || prefersReducedMotion(win) || !win.requestAnimationFrame) {
          el.textContent = format(value);
          continue;
        }
        const startAt = win.performance.now();
        const step = (now: number) => {
          const t = Math.min(1, (now - startAt) / 350);
          const eased = 1 - Math.pow(1 - t, 3);
          el.textContent = format(t >= 1 ? value : from + (value - from) * eased);
          if (t < 1) frames.set(el, win.requestAnimationFrame(step));
          else frames.delete(el);
        };
        frames.set(el, win.requestAnimationFrame(step));
      }
    };

    const update = (source?: Element) => {
      for (const [primary, follower] of pairs) {
        if (source === follower) primary.value = follower.value;
      }
      const priceValue = parseNumber(price.value);
      // The down payment in SAR, typed: it sets the percentage (the slider moves to the nearest whole percent).
      if (source === downAmount && downAmount && priceValue > 0) {
        down.value = String(Math.round(Math.min(90, (parseNumber(downAmount.value) / priceValue) * 100)));
      }
      const downValue = parseNumber(down.value);
      const yearsValue = Math.min(30, Math.max(5, parseNumber(years.value) || 5));
      const rateValue = parseNumber(rate.value);
      const result = finance(priceValue, downValue, rateValue, yearsValue);
      for (const [primary, follower] of pairs) {
        if (source !== follower) follower.value = primary === price ? String(priceValue) : primary.value;
      }
      if (downAmount && source !== downAmount) downAmount.value = amountText(result.downAmount);
      // The price reads with separators except while it is being typed.
      if (source !== price && priceValue > 0) price.value = amountText(priceValue);
      tween('monthly', result.monthly, money);
      tween('loan', result.loan, money);
      tween('interest', result.totalInterest, money);
      tween('total', result.total, money);
      set('down', formatNumber(downValue, ctx));
      set('years', formatNumber(yearsValue, ctx));
      const principal = Math.round(result.principalShare);
      set('principal', `${formatNumber(principal, ctx)}%`);
      set('profit', `${formatNumber(result.total > 0 ? 100 - principal : 0, ctx)}%`);
      if (share) share.style.setProperty('--principal', `${result.principalShare.toFixed(2)}%`);
      for (const button of presets) {
        const same =
          parseNumber(button.dataset.price ?? '') === priceValue &&
          parseNumber(button.dataset.down ?? '') === downValue &&
          parseNumber(button.dataset.years ?? '') === yearsValue;
        button.setAttribute('aria-pressed', String(same));
      }
      if (scheduleBody) {
        const doc = calc.ownerDocument;
        const rows = financeSchedule(result.loan, rateValue, yearsValue).map((row) => {
          const tr = doc.createElement('tr');
          const th = doc.createElement('th');
          th.scope = 'row';
          th.textContent = formatNumber(row.year, ctx);
          tr.append(th);
          for (const n of [row.principal, row.profit, row.balance]) {
            const td = doc.createElement('td');
            td.textContent = amountText(n);
            tr.append(td);
          }
          return tr;
        });
        scheduleBody.replaceChildren(...rows);
      }
      const words = calc.dataset;
      const place = area && area.value ? (area.options[area.selectedIndex]?.text.trim() ?? '') : '';
      const facts = [
        place,
        money(priceValue),
        `${words.downLabel ?? ''} ${formatNumber(downValue, ctx)}% (${money(result.downAmount)})`.trim(),
        `${formatNumber(yearsValue, ctx)} ${words.yearsUnit ?? ''}`.trim(),
        `${words.rateLabel ?? ''} ${formatNumber(rateValue, ctx, 2)}%`.trim(),
      ].filter(Boolean);
      const monthlyLine = `${money(result.monthly)} ${words.perMonth ?? ''}`.trim();
      set('live', monthlyLine);
      set('recap', `${facts.join(' · ')} → ${monthlyLine}`);
      if (details) {
        details.value = [
          facts.join(' · '),
          monthlyLine,
          `${words.loanLabel ?? ''} ${money(result.loan)} · ${words.totalLabel ?? ''} ${money(result.total)}`.trim(),
        ].join('\n');
      }
    };

    area?.addEventListener('change', () => {
      const preset = parseNumber(area.options[area.selectedIndex]?.dataset.price ?? '');
      if (preset > 0) price.value = String(preset);
      update();
    });
    for (const button of presets) {
      button.addEventListener('click', () => {
        if (button.dataset.price) price.value = button.dataset.price;
        if (button.dataset.down) down.value = button.dataset.down;
        if (button.dataset.years) years.value = button.dataset.years;
        update();
      });
    }
    calc.addEventListener('input', (event) => {
      const target = event.target as Element;
      if (target.closest('form') || target === area) return;
      update(target);
    });
    // Leaving a typed field writes it back neatly: separators, and a term or rate the sliders can hold.
    calc.addEventListener('change', (event) => {
      const target = event.target as Element;
      if (target === downAmount || target === price || pairs.some(([, follower]) => follower === target)) update();
    });

    // Summary | Year by year.
    const tabs = all<HTMLButtonElement>('[data-tab]', calc);
    const select = (tab: HTMLButtonElement) => {
      for (const other of tabs) {
        const on = other === tab;
        other.setAttribute('aria-selected', String(on));
        other.tabIndex = on ? 0 : -1;
        const view = calc.querySelector<HTMLElement>(`[data-view="${other.dataset.tab ?? ''}"]`);
        if (view) view.hidden = !on;
      }
    };
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        const forward = (event.key === 'ArrowRight') !== (ctx.dir === 'rtl');
        const next = tabs[(index + (forward ? 1 : tabs.length - 1)) % tabs.length];
        if (!next) return;
        event.preventDefault();
        select(next);
        next.focus();
      });
    });

    // The financing enquiry opens over the page instead of stretching it.
    const dialog = calc.querySelector<HTMLDialogElement>('[data-finance-dialog]');
    const opener = calc.querySelector<HTMLButtonElement>('[data-finance-open]');
    if (dialog && opener && typeof dialog.showModal === 'function') {
      calc.classList.add('has-dialog');
      opener.addEventListener('click', () => {
        dialog.showModal();
        dialog.querySelector<HTMLInputElement>('input:not([type="hidden"])')?.focus();
      });
      calc.querySelector('[data-finance-close]')?.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });
      dialog.addEventListener('close', () => opener.focus());
    }

    const wanted = new URLSearchParams(win.location.search).get('area');
    const match = wanted && area ? Array.from(area.options).find((o) => o.dataset.slug === wanted) : undefined;
    if (area && match) {
      area.value = match.value;
      area.dispatchEvent(new Event('change'));
    } else update();
  }
}
