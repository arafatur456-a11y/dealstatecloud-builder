/**
 * @dsb/renderer: SiteConfig + content + template → static files for every enabled language.
 * M2 covers rendering and local preview; ZIP export and the bridge files arrive in M3/M4.
 */
export { loadTemplate, templatesRoot, TemplateError, type LoadedTemplate } from './template';
export {
  renderSite,
  writeSite,
  type RenderOptions,
  type RenderResult,
  type RenderedFile,
  type RenderedView,
} from './render';
export { createLocale, type Locale } from './strings';
export { agentVM, countryVM, destinationVM, insightVM, mapPoint, projectVM, propertyVM, pageUrl } from './content-vm';
export { formVM, LEAD_ENDPOINT } from './forms-vm';
export { sectionVM } from './section-vm';
export { escapeHtml, richText, inlineJson } from './html';
export { rebaseFiles } from './rebase';
export { runtimeBundle, fonts, compactCss, tokensCss } from './assets';
