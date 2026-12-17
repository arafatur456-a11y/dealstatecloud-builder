import { all } from '../core';

/**
 * Interactive masterplan: [data-masterplan] with an inline SVG whose unit shapes carry
 * data-unit, data-status and data-label (already formatted by the renderer in the page language).
 * - Hover or focus a unit: the panel [data-mp-panel] shows its label.
 * - Click / Enter on an available unit: the "register interest" link in the panel gets the unit.
 * - Legend buttons [data-mp-filter="available|reserved|sold|all"] dim the other units.
 * Units are focusable (tabindex=0, role=button) so the plan works from the keyboard.
 */
export function initMasterplans(root: ParentNode = document): void {
  for (const plan of all('[data-masterplan]', root)) {
    const units = all<SVGElement>('[data-unit]', plan);
    const panel = plan.querySelector<HTMLElement>('[data-mp-panel]');
    const label = panel?.querySelector<HTMLElement>('[data-mp-label]');
    const action = panel?.querySelector<HTMLAnchorElement>('[data-mp-action]');

    const select = (unit: SVGElement, pin: boolean) => {
      if (!panel || !label) return;
      label.textContent = unit.dataset.label ?? unit.dataset.unit ?? '';
      panel.dataset.status = unit.dataset.status ?? '';
      if (action) {
        const available = unit.dataset.status === 'available';
        action.hidden = !available;
        action.dataset.prefill = JSON.stringify({ unit: unit.dataset.unit });
      }
      if (pin) {
        units.forEach((u) => u.classList.toggle('is-selected', u === unit));
      }
    };

    for (const unit of units) {
      unit.setAttribute('tabindex', '0');
      unit.setAttribute('role', 'button');
      if (unit.dataset.label) unit.setAttribute('aria-label', unit.dataset.label);
      unit.addEventListener('pointerenter', () => select(unit, false));
      unit.addEventListener('focus', () => select(unit, false));
      unit.addEventListener('click', () => select(unit, true));
      unit.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select(unit, true);
        }
      });
    }

    for (const button of all<HTMLButtonElement>('[data-mp-filter]', plan)) {
      button.addEventListener('click', () => {
        const status = button.dataset.mpFilter;
        all<HTMLButtonElement>('[data-mp-filter]', plan).forEach((b) =>
          b.setAttribute('aria-pressed', String(b === button)),
        );
        units.forEach((unit) => unit.classList.toggle('is-dimmed', status !== 'all' && unit.dataset.status !== status));
      });
    }
  }
}
