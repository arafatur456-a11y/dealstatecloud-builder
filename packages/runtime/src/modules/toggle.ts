import { all } from '../core';

/**
 * Two-way views, such as advertised vs off-market: <div data-toggle-group data-active="a"> with buttons
 * <button data-toggle="a" aria-pressed="true">. Choosing (click, or hover with a mouse) sets data-active on
 * the group, and the stylesheet shows the matching side. Panels [data-toggle-panel="a"] in the group are shown
 * only for their key; with no data-active the first button's key is chosen. data-toggle-group="tabs" changes on
 * click only (no hover).
 *
 * Map routes: <svg data-routes viewBox="0 0 360 140"> inside an element holding pins [data-pin-x][data-pin-y]
 * (percent of the map) gets one curved path from the first pin to each other pin.
 */
export function initToggles(root: ParentNode = document): void {
  for (const group of all('[data-toggle-group]', root)) {
    if (group.dataset.toggleReady) continue;
    group.dataset.toggleReady = '1';
    const buttons = all<HTMLButtonElement>('[data-toggle]', group);
    const panels = all('[data-toggle-panel]', group);
    const choose = (key: string) => {
      group.dataset.active = key;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.toggle === key));
      for (const panel of panels) panel.hidden = panel.dataset.togglePanel !== key;
    };
    choose(group.dataset.active || buttons[0]?.dataset.toggle || '');
    for (const button of buttons) {
      button.addEventListener('click', () => choose(button.dataset.toggle ?? ''));
      // Tabs (data-toggle-group="tabs") change on click only.
      button.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse' && group.dataset.toggleGroup !== 'tabs') choose(button.dataset.toggle ?? '');
      });
    }
  }
}

export function routePath(from: { x: number; y: number }, to: { x: number; y: number }, w = 360, h = 140): string {
  const [x1, y1, x2, y2] = [(from.x / 100) * w, (from.y / 100) * h, (to.x / 100) * w, (to.y / 100) * h];
  const lift = Math.min(40, Math.hypot(x2 - x1, y2 - y1) * 0.3);
  const r = (n: number) => Math.round(n * 10) / 10;
  return `M${r(x1)} ${r(y1)} Q${r((x1 + x2) / 2)} ${r(Math.min(y1, y2) - lift)} ${r(x2)} ${r(y2)}`;
}

export function initRoutes(root: ParentNode = document): void {
  for (const svg of all<SVGSVGElement>('svg[data-routes]', root)) {
    if (svg.dataset.routesReady) continue;
    svg.dataset.routesReady = '1';
    const box = svg.parentElement;
    if (!box) continue;
    const pins = all('[data-pin-x]', box).map((pin) => ({
      x: Number(pin.dataset.pinX),
      y: Number(pin.dataset.pinY),
    }));
    const [home, ...rest] = pins;
    if (!home) continue;
    for (const pin of rest) {
      const path = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', routePath(home, pin));
      svg.append(path);
    }
  }
}
