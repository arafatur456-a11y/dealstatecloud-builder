import { beforeEach, describe, expect, it } from 'vitest';
import { initDialogs } from '../src/modules/dialog';
import { driftProgress, initDrifts } from '../src/modules/drift';
import { initToggles } from '../src/modules/toggle';

beforeEach(() => {
  document.body.innerHTML = '';
  document.documentElement.className = '';
});

describe('drift', () => {
  it('goes from 0 (entering) to 1 (leaving)', () => {
    expect(driftProgress(1000, 400, 1000)).toBe(0);
    expect(driftProgress(300, 400, 1000)).toBe(0.5);
    expect(driftProgress(-400, 400, 1000)).toBe(1);
    expect(driftProgress(-2000, 400, 1000)).toBe(1);
  });
  it('holds still with reduced motion', () => {
    document.documentElement.classList.add('motion-reduced');
    document.body.innerHTML = '<div data-drift></div>';
    initDrifts();
    expect(document.querySelector<HTMLElement>('[data-drift]')!.style.getPropertyValue('--drift')).toBe('0.5');
  });
});

describe('dialog', () => {
  it('opens from its button and closes from inside', () => {
    document.body.innerHTML =
      '<button data-dialog-open="cb">Call</button><dialog id="cb"><button data-dialog-close>×</button></dialog>';
    const dialog = document.querySelector('dialog')!;
    // jsdom has no modal dialogs: stand in for them.
    dialog.showModal = function () {
      this.setAttribute('open', '');
    };
    dialog.close = function () {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
    initDialogs();
    const opener = document.querySelector<HTMLButtonElement>('[data-dialog-open]')!;
    expect(opener.getAttribute('aria-haspopup')).toBe('dialog');
    opener.click();
    expect(dialog.open).toBe(true);
    expect(opener.getAttribute('aria-expanded')).toBe('true');
    document.querySelector<HTMLButtonElement>('[data-dialog-close]')!.click();
    expect(dialog.open).toBe(false);
    expect(opener.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('tabs', () => {
  it('change on click, not on hover', () => {
    document.body.innerHTML =
      '<div data-toggle-group="tabs"><button data-toggle="c2">C2</button><button data-toggle="c5">C5</button>' +
      '<div data-toggle-panel="c2"></div><div data-toggle-panel="c5"></div></div>';
    initToggles();
    const group = document.querySelector<HTMLElement>('[data-toggle-group]')!;
    const [c2, c5] = [...document.querySelectorAll<HTMLButtonElement>('[data-toggle]')];
    expect(group.dataset.active).toBe('c2');
    const hover = new Event('pointerenter') as PointerEvent;
    Object.defineProperty(hover, 'pointerType', { value: 'mouse' });
    c5!.dispatchEvent(hover);
    expect(group.dataset.active).toBe('c2');
    c5!.click();
    expect(group.dataset.active).toBe('c5');
    expect(c2!.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector<HTMLElement>('[data-toggle-panel="c2"]')!.hidden).toBe(true);
  });
});
