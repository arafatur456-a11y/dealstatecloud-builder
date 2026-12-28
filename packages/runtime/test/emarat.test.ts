import { beforeEach, describe, expect, it } from 'vitest';
import { initDialogs } from '../src/modules/dialog';
import { driftProgress, initStages, stageProgress, stageStep } from '../src/modules/stage';
import { initToggles } from '../src/modules/toggle';

beforeEach(() => {
  document.body.innerHTML = '';
  document.documentElement.className = '';
});

describe('scroll stage', () => {
  it('goes from 0 to 1 while the track scrolls past', () => {
    expect(stageProgress(0, 3000, 1000)).toBe(0);
    expect(stageProgress(-1000, 3000, 1000)).toBe(0.5);
    expect(stageProgress(-2000, 3000, 1000)).toBe(1);
    expect(stageProgress(-9000, 3000, 1000)).toBe(1);
    expect(stageProgress(300, 3000, 1000)).toBe(0);
    expect(stageProgress(0, 900, 1000)).toBe(0);
  });
  it('names the scene from the boundaries', () => {
    expect(stageStep(0)).toBe(1);
    expect(stageStep(0.29)).toBe(1);
    expect(stageStep(0.3)).toBe(2);
    expect(stageStep(0.64)).toBe(2);
    expect(stageStep(0.65)).toBe(3);
    expect(stageStep(1)).toBe(3);
    expect(stageStep(0.5, [0.25, 0.75])).toBe(2);
  });
  it('holds still with reduced motion', () => {
    document.documentElement.classList.add('motion-reduced');
    document.body.innerHTML = '<section data-stage></section><div data-drift></div>';
    initStages();
    const stage = document.querySelector<HTMLElement>('[data-stage]')!;
    expect(stage.classList.contains('is-static')).toBe(true);
    expect(stage.style.getPropertyValue('--p')).toBe('0.0000');
    expect(stage.dataset.step).toBe('1');
    expect(document.querySelector<HTMLElement>('[data-drift]')!.style.getPropertyValue('--drift')).toBe('0.5');
  });
  it('holds the chosen scene in a page editor', () => {
    document.body.innerHTML = '<section data-stage data-stage-preview="interior"></section>';
    document.body.classList.add('elementor-editor-active');
    initStages();
    const stage = document.querySelector<HTMLElement>('[data-stage]')!;
    expect(stage.style.getPropertyValue('--p')).toBe('1.0000');
    expect(stage.dataset.step).toBe('3');
    expect(stage.dataset.stageHeld).toBe('1');
    document.body.classList.remove('elementor-editor-active');
  });
});

describe('drift', () => {
  it('goes from 0 (entering) to 1 (leaving)', () => {
    expect(driftProgress(1000, 400, 1000)).toBe(0);
    expect(driftProgress(300, 400, 1000)).toBe(0.5);
    expect(driftProgress(-400, 400, 1000)).toBe(1);
    expect(driftProgress(-2000, 400, 1000)).toBe(1);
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
