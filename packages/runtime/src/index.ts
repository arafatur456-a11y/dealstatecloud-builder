/**
 * @dsb/runtime: the browser code included in every published site. `src/main.ts` is the bundle entry
 * (built to dist/dsb.js); this file exports the pieces for tests and for the renderer.
 */
export * from './core';
export { monthlyPayment, mortgage, planAmounts } from './modules/calculators';
export { buildPayload, captureUtm, DEFAULT_ENDPOINT, type LeadPayload } from './modules/forms';
export { LANG_KEY } from './modules/language';
export { RUNTIME_STRINGS } from './strings';
