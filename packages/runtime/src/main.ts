import { pageContext } from './core';
import { initCounters } from './modules/counter';
import { initForms } from './modules/forms';
import { initHeader } from './modules/header';
import { initLanguage } from './modules/language';
import { initLightbox } from './modules/lightbox';
import { initListings, initMaps } from './modules/listings';
import { initMasterplans } from './modules/masterplan';
import { initMortgage, initPaymentPlans } from './modules/calculators';
import { initParallax } from './modules/parallax';
import { initReveal } from './modules/reveal';
import { initTilt } from './modules/tilt';

/**
 * Entry point of dsb.js, loaded with `defer` on every page. Each module only acts when its elements
 * are on the page; one failing module never stops the others.
 */
function start(): void {
  const root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js', 'dsb-ready');
  const ctx = pageContext();
  const modules: [string, () => void][] = [
    ['language', () => initLanguage()],
    ['header', () => initHeader()],
    ['reveal', () => initReveal()],
    ['parallax', () => initParallax()],
    ['tilt', () => initTilt()],
    ['counters', () => initCounters(ctx)],
    ['mortgage', () => initMortgage(ctx)],
    ['payment-plans', () => initPaymentPlans(ctx)],
    ['masterplans', () => initMasterplans()],
    ['listings', () => initListings(ctx)],
    ['maps', () => initMaps()],
    ['lightbox', () => initLightbox(ctx)],
    ['forms', () => initForms(ctx)],
  ];
  for (const [name, init] of modules) {
    try {
      init();
    } catch (error) {
      console.error(`[dsb] ${name} failed`, error);
    }
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
