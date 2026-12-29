import { pageContext } from './core';
import { initAvoid } from './modules/avoid';
import { initCarousels } from './modules/carousel';
import { initCounters } from './modules/counter';
import { initCurrency } from './modules/currency';
import { initDialogs } from './modules/dialog';
import { initDoors } from './modules/door';
import { initFavourites } from './modules/favourites';
import { initForms } from './modules/forms';
import { initHeader } from './modules/header';
import { initLanguage } from './modules/language';
import { initLightbox } from './modules/lightbox';
import { initListings, initMaps } from './modules/listings';
import { initMagnetic } from './modules/magnetic';
import { initMasterplans } from './modules/masterplan';
import { initMenus } from './modules/menu';
import { initFinance, initMortgage, initPaymentPlans, initValuator } from './modules/calculators';
import { initParallax } from './modules/parallax';
import { initReveal } from './modules/reveal';
import { initDrifts } from './modules/drift';
import { initTilt } from './modules/tilt';
import { initRoutes, initToggles } from './modules/toggle';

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
    ['menus', () => initMenus()],
    ['reveal', () => initReveal()],
    ['parallax', () => initParallax()],
    ['tilt', () => initTilt()],
    ['magnetic', () => initMagnetic()],
    ['carousels', () => initCarousels()],
    ['counters', () => initCounters(ctx)],
    ['mortgage', () => initMortgage(ctx)],
    ['valuator', () => initValuator(ctx)],
    ['finance', () => initFinance(ctx)],
    ['payment-plans', () => initPaymentPlans(ctx)],
    ['masterplans', () => initMasterplans()],
    ['listings', () => initListings(ctx)],
    ['maps', () => initMaps()],
    ['lightbox', () => initLightbox(ctx)],
    ['forms', () => initForms(ctx)],
    ['doors', () => initDoors()],
    ['drifts', () => initDrifts()],
    ['dialogs', () => initDialogs()],
    ['currency', () => initCurrency(ctx)],
    ['favourites', () => initFavourites()],
    ['toggles', () => initToggles()],
    ['routes', () => initRoutes()],
    ['avoid', () => initAvoid()],
  ];
  for (const [name, init] of modules) {
    try {
      init();
    } catch (error) {
      console.error(`[dsb] ${name} failed`, error);
    }
  }
}

/**
 * Starts the section scripts inside an element added after the page loaded (a section that a page editor such
 * as Elementor draws again while it is edited): exposed as `window.dsb.refresh(element)`.
 */
function refresh(root: ParentNode): void {
  const ctx = pageContext();
  for (const el of root.querySelectorAll<HTMLElement>('[data-reveal]')) el.classList.add('is-visible');
  const modules: [string, () => void][] = [
    ['mortgage', () => initMortgage(ctx, root)],
    ['valuator', () => initValuator(ctx, root)],
    ['finance', () => initFinance(ctx, root)],
    ['payment-plans', () => initPaymentPlans(ctx, root)],
    ['masterplans', () => initMasterplans(root)],
    ['listings', () => initListings(ctx, root)],
    ['maps', () => initMaps(root)],
    ['carousels', () => initCarousels(root)],
    ['magnetic', () => initMagnetic(root)],
    ['menus', () => initMenus(root)],
    ['doors', () => initDoors(root)],
    ['drifts', () => initDrifts(root)],
    ['dialogs', () => initDialogs(root)],
    ['currency', () => initCurrency(ctx, root)],
    ['favourites', () => initFavourites(root)],
    ['toggles', () => initToggles(root)],
    ['routes', () => initRoutes(root)],
    ['avoid', () => initAvoid(root)],
  ];
  for (const [name, init] of modules) {
    try {
      init();
    } catch (error) {
      console.error(`[dsb] ${name} failed`, error);
    }
  }
}

(window as unknown as { dsb: { refresh: typeof refresh } }).dsb = { refresh };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
