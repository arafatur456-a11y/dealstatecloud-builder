import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Mustache from 'mustache';
import { RUNTIME_STRINGS } from '@dsb/runtime';
import {
  directionOf,
  sectionStylesCss,
  styleFonts,
  type Language,
  type PageKey,
  type SiteConfig,
  type SiteContent,
} from '@dsb/schema';
import { compactCss, fonts, hash, runtimeBundle, tokensCss } from './assets';
import { blockData, blocksCss } from './builder-blocks';
import {
  agentVM,
  countryVM,
  destinationVM,
  insightVM,
  displayPhone,
  pageUrl,
  projectVM,
  propertyVM,
  type AgentVM,
  type CountryVM,
  type DestinationVM,
  type InsightVM,
  type ProjectVM,
  type PropertyVM,
} from './content-vm';
import { mark, resolveMarkers } from './edit-markers';
import { escapeHtml, inlineJson } from './html';
import { MediaRegistry } from './media';
import { sectionVM } from './section-vm';
import {
  applyPermalinks,
  currencyCss,
  currencySwitcher,
  dressPrices,
  pricedLocale,
  propertyExtras,
  siteStrings,
} from './site-extras';
import { createLocale, type Locale } from './strings';
import type { LoadedTemplate } from './template';

// Mustache escapes "/" and "=" by default, which mangles every URL; HTML only needs these five.
Mustache.escape = escapeHtml;

export interface RenderOptions {
  config: SiteConfig;
  content: SiteContent;
  template: LoadedTemplate;
  /** Folder holding the site's media library ("media/…" paths are relative to its parent). */
  mediaRoot?: string;
  /** Media from elsewhere (the platform's database); asked first, then mediaRoot. */
  readMedia?: (ref: string) => Buffer | undefined;
  /** Year in the footer; fixed in tests. */
  year?: number;
  /**
   * Called with every view handed to Mustache and the HTML it gave. The WordPress theme's build records these
   * to check that mustache.php renders the same templates the same way.
   */
  onRender?: (entry: RenderedView) => void;
  /** The builder's page: notes which field each text, photo and button comes from (edit-markers.ts). */
  edit?: boolean;
  /** Render this page only, e.g. { lang: 'en', path: 'about' }. */
  only?: { lang: Language; path: string };
}

export interface RenderedView {
  lang: Language;
  /** Page path ("" for home, "projects/x", …); "404" for the not-found page. */
  path: string;
  /** Section type, or "layout" for the page around the sections. */
  template: string;
  view: unknown;
  html: string;
}

export interface RenderedFile {
  path: string;
  content: string | Buffer;
}

export interface RenderResult {
  files: RenderedFile[];
  /** Media paths used by the pages but not found under mediaRoot. */
  missingMedia: string[];
}

const NAV_ORDER: PageKey[] = ['home', 'projects', 'listings', 'about', 'contact'];
const PAGE_PATH: Record<PageKey, string> = {
  home: '',
  projects: 'projects',
  listings: 'properties',
  about: 'about',
  contact: 'contact',
  project: 'projects',
  property: 'properties',
  agent: 'agents',
  sell: 'sell',
  neighbourhoods: 'neighbourhoods',
  agents: 'agents',
  journal: 'journal',
  'off-market': 'off-market',
  services: 'services',
  countries: 'countries',
  country: 'countries',
  knowledge: 'knowledge-base',
  reviews: 'reviews',
  account: 'account',
  corporate: 'corporate',
  upcoming: 'upcoming-projects',
  careers: 'careers',
  media: 'media',
  enquire: 'enquire',
  destination: 'destinations',
  insight: 'insights',
};

/** Pages of one item (a project, listing, agent, country, destination or insight) and the page that lists them. */
const ITEM_PARENT: Partial<Record<PageKey, PageKey>> = {
  project: 'projects',
  property: 'listings',
  agent: 'agents',
  country: 'countries',
  destination: 'projects',
  insight: 'media',
};

/** Is the menu item `key` the page being shown (or the list a shown item belongs to)? */
const isCurrent = (key: PageKey, currentKey: PageKey) => key === currentKey || ITEM_PARENT[currentKey] === key;

/** Every page the site has, by key: its address and whether it is the one shown (for a design's own menu). */
function pageLinks(config: SiteConfig, lang: Parameters<typeof pageUrl>[0], currentKey: PageKey) {
  const links: Partial<Record<PageKey, { url: string; current: boolean }>> = {};
  for (const key of Object.keys(config.pages) as PageKey[]) {
    if (ITEM_PARENT[key]) continue;
    links[key] = { url: pageUrl(lang, PAGE_PATH[key]), current: isCurrent(key, currentKey) };
  }
  return links;
}

function absolute(config: SiteConfig, path: string): string {
  return config.site.domain ? `${config.site.domain}${path}` : path;
}

export { displayPhone };

function siteVM(
  config: SiteConfig,
  locale: Locale,
  media: MediaRegistry,
  currentKey: PageKey,
  year: number,
  countries: { name: string; url: string; current: boolean }[] = [],
) {
  const lang = locale.lang;
  const { brand } = config;
  const digitsOnly = (phone: string) => phone.replace(/[^\d]/g, '');
  const nav = NAV_ORDER.filter((key) => config.pages[key]?.sections.some((s) => s.enabled)).map((key) => ({
    key,
    label: locale.t(`nav.${key}`),
    url: pageUrl(lang, PAGE_PATH[key]),
    current: isCurrent(key, currentKey),
  }));
  const social = Object.entries(brand.contact.social).map(([network, url]) => ({ network, url, label: network }));
  return {
    name: brand.name[lang],
    tagline: brand.tagline?.[lang] ?? '',
    logo: { light: media.url(brand.logo.light), dark: media.url(brand.logo.dark ?? brand.logo.light) },
    favicon: media.url(brand.favicon),
    homeUrl: pageUrl(lang),
    listingsUrl: config.pages.listings ? pageUrl(lang, 'properties') : '',
    nav,
    links: pageLinks(config, lang, currentKey),
    /** The site's countries (markets) for menus and footers: name, page address and whether it is shown. */
    countries,
    hasCountries: countries.length > 0,
    headerCta: config.pages.contact ? { label: locale.t('cta.header'), href: pageUrl(lang, 'contact') } : null,
    contact: {
      phone: brand.contact.phone,
      phoneHref: `tel:${brand.contact.phone}`,
      phoneDisplay: displayPhone(brand.contact.phone),
      whatsappDisplay: brand.contact.whatsapp ? displayPhone(brand.contact.whatsapp) : '',
      whatsappHref: brand.contact.whatsapp ? `https://wa.me/${digitsOnly(brand.contact.whatsapp)}` : '',
      email: brand.contact.email,
      address: brand.contact.address?.[lang] ?? '',
      hours: brand.contact.hours?.[lang] ?? '',
      mapUrl: brand.contact.mapUrl ?? '',
    },
    social,
    hasSocial: social.length > 0,
    licenses: brand.licenses.fal || brand.licenses.cr ? brand.licenses : null,
    profile: brand.profile
      ? { photo: media.url(brand.profile.photo), title: brand.profile.title[lang], bio: brand.profile.bio[lang] }
      : null,
    year: locale.number(year).replace(/[,٬]/g, ''),
  };
}

/** Choices for listing search forms, from the listings the site actually has. */
function listingFacets(content: SiteContent, locale: Locale) {
  const lang = locale.lang;
  const properties = content.properties;
  const types = [...new Set(properties.map((p) => locale.extras?.typeKey(p) ?? p.type))];
  const cities = [...new Map(properties.map((p) => [p.city.en, p.city[lang]])).entries()];
  const purposes = [...new Set(properties.map((p) => p.purpose))];
  const prices = properties.filter((p) => p.purpose === 'sale').map((p) => p.price_sar);
  const top = Math.max(0, ...prices);
  const largest = Math.max(0, ...properties.map((p) => p.area_sqm));
  const areaSteps = [50, 100, 150, 200, 300, 500, 1000].filter((step) => step < largest);
  const features = [...new Set(properties.flatMap((p) => p.features))];
  const steps = [500_000, 1_000_000, 2_000_000, 3_000_000, 5_000_000, 10_000_000, 20_000_000].filter(
    (step) => step < top,
  );
  return {
    has: properties.length > 0,
    types: types.map((value) => ({ value, label: locale.t(`type.${value}`) })),
    cities: cities.map(([value, label]) => ({ value, label })),
    purposes: purposes.map((value) => ({ value, label: locale.t(`purpose.${value}`) })),
    hasPurposes: purposes.length > 1,
    beds: [1, 2, 3, 4, 5].map((value) => ({ value, label: locale.t('beds.min', { count: locale.number(value) }) })),
    baths: [1, 2, 3, 4, 5].map((value) => ({ value, label: locale.t('beds.min', { count: locale.number(value) }) })),
    prices: steps.map((value) => ({ value, label: locale.t('price.max', { price: locale.price(value) }) })),
    areas: areaSteps.map((value) => ({ value, label: locale.t('area.min', { area: locale.number(value) }) })),
    features: features.map((value) => ({
      value,
      label: locale.strings[`feature.${value}`] ?? value.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
    })),
    count: properties.length,
    countLabel:
      properties.length === 1
        ? locale.t('listings.one')
        : locale.t('listings.count', { count: locale.number(properties.length) }),
  };
}

interface PagePlan {
  key: PageKey;
  path: string;
  project: SiteContent['projects'][number] | null;
  property: SiteContent['properties'][number] | null;
  agent?: SiteContent['agents'][number] | null;
  country?: SiteContent['countries'][number] | null;
  destination?: SiteContent['destinations'][number] | null;
  insight?: SiteContent['insights'][number] | null;
}

/** Every page of the site for one language: fixed pages, plus one per project / property / agent. */
function plan(config: SiteConfig, content: SiteContent): PagePlan[] {
  const pages: PagePlan[] = [];
  for (const key of Object.keys(config.pages) as PageKey[]) {
    if (key === 'project')
      content.projects.forEach((project) =>
        pages.push({ key, path: `projects/${project.slug}`, project, property: null }),
      );
    else if (key === 'property')
      content.properties.forEach((property) =>
        pages.push({ key, path: `properties/${property.slug}`, project: null, property }),
      );
    else if (key === 'agent')
      content.agents.forEach((agent) =>
        pages.push({ key, path: `agents/${agent.slug}`, project: null, property: null, agent }),
      );
    else if (key === 'country')
      content.countries.forEach((country) =>
        pages.push({ key, path: `countries/${country.slug}`, project: null, property: null, country }),
      );
    else if (key === 'destination')
      content.destinations.forEach((destination) =>
        pages.push({ key, path: `destinations/${destination.slug}`, project: null, property: null, destination }),
      );
    else if (key === 'insight')
      content.insights.forEach((insight) =>
        pages.push({ key, path: `insights/${insight.slug}`, project: null, property: null, insight }),
      );
    else pages.push({ key, path: PAGE_PATH[key], project: null, property: null });
  }
  return pages;
}

export async function renderSite(options: RenderOptions): Promise<RenderResult> {
  const { config, content, template } = options;
  const { manifest } = template;
  const media = new MediaRegistry();
  const files: RenderedFile[] = [];
  const year = options.year ?? new Date().getFullYear();

  const styledSections = Object.values(config.pages).flatMap((page) => page?.sections ?? []);
  const fontSet = fonts(manifest.tokens, config, options.edit ? 'all' : styleFonts(styledSections));
  // The builder's widgets come before the design's own rules, like the shared sections a design uses.
  const extraCss = blocksCss(template, config);
  const designCss = extraCss ? [...template.css.slice(0, -1), extraCss, ...template.css.slice(-1)] : template.css;
  const switcherCss = currencyCss(config);
  const css = compactCss([fontSet.css, ...designCss, ...(switcherCss ? [switcherCss] : [])].join('\n'));
  const cssPath = `assets/css/site.${hash(css)}.css`;
  const js = await runtimeBundle();
  const jsPath = `assets/js/dsb.${hash(js)}.js`;
  files.push({ path: cssPath, content: css }, { path: jsPath, content: js });
  files.push(...fontSet.files.map((file) => ({ path: file.path, content: file.content })));

  const languages = config.site.languages.enabled;
  const sitemap: { lang: Language; path: string }[] = [];
  const tokenCss = tokensCss(manifest.tokens, config);
  const sectionDefs = new Map(manifest.sections.map((s) => [s.type, s]));
  const pages = plan(config, content);
  const motionClass =
    options.edit || manifest.tokens.motion === 'none'
      ? 'motion-none'
      : manifest.tokens.motion === 'reduced'
        ? 'motion-reduced'
        : '';

  for (const lang of languages) {
    const digits = lang === 'ar' ? config.site.languages.digits : 'latn';
    const locale: Locale = pricedLocale(
      createLocale(lang, digits, siteStrings(template.strings[lang], content, lang)),
      config,
    );
    if (content.taxonomies || content.agencies) locale.extras = propertyExtras(content);
    const other = languages.find((l) => l !== lang) as Language | undefined;
    const runtimeStrings = {
      ...RUNTIME_STRINGS[lang],
      ...Object.fromEntries(Object.entries(template.strings[lang]).filter(([k]) => k in RUNTIME_STRINGS[lang])),
    };

    const facets = listingFacets(content, locale);
    // Every country, for maps, lists and menus on any page.
    const countries: (CountryVM & { first: boolean })[] = content.countries.map((c, index) => ({
      ...countryVM(c, locale, media, content.properties, content.projects),
      first: index === 0,
    }));

    // Every destination, and every insight newest first, for lists on any page.
    const destinations: (DestinationVM & { first: boolean })[] = content.destinations.map((d, index) => ({
      ...destinationVM(d, locale, media, content.properties, content.projects),
      first: index === 0,
    }));
    const insights: InsightVM[] = [...content.insights]
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .map((i) => insightVM(i, locale, media));

    const renderPage = (page: PagePlan, notFound = false): string => {
      const project: ProjectVM | null = page.project ? projectVM(page.project, locale, media) : null;
      const property: PropertyVM | null = page.property ? propertyVM(page.property, locale, media) : null;
      const agent: AgentVM | null = page.agent ? agentVM(page.agent, locale, media, content.properties) : null;
      const country: CountryVM | null = page.country ? countries.find((c) => c.slug === page.country!.slug)! : null;
      const destination: DestinationVM | null = page.destination
        ? destinations.find((d) => d.slug === page.destination!.slug)!
        : null;
      const insight: InsightVM | null = page.insight ? insights.find((i) => i.slug === page.insight!.slug)! : null;
      // On the 404 page no menu item is the current page.
      const site = siteVM(
        config,
        locale,
        media,
        notFound ? ('not-found' as PageKey) : page.key,
        year,
        countries.map((c) => ({ name: c.name, url: c.url, current: !notFound && c.slug === page.country?.slug })),
      );
      const url = pageUrl(lang, page.path);
      const pageConfig = config.pages[page.key]!;
      const t = locale.strings;

      const sectionsHtml = notFound
        ? notFoundHtml(locale, site.homeUrl)
        : pageConfig.sections
            .filter((section) => section.enabled)
            .map((section) => {
              const draw = () => {
                const def = sectionDefs.get(section.type);
                if (!def) return '';
                // Values carry their field only where someone needs it: in the builder, and on styled sections.
                const marked = Boolean(options.edit || section.style || section.elements);
                const base = sectionVM(def, section.data, {
                  locale,
                  media,
                  config,
                  content,
                  uid: section.uid,
                  project,
                  property: property?.slug ?? null,
                  agent: agent?.slug ?? null,
                  ...(marked ? { mark } : {}),
                });
                const data = blockData(def, { ...def.defaults, ...section.data }, base, {
                  lang,
                  number: locale.number,
                  insights,
                  pages: manifest.pages,
                });
                const view = {
                  uid: section.uid,
                  data,
                  site,
                  project,
                  property,
                  agent,
                  country,
                  countries,
                  hasCountries: countries.length > 0,
                  destination,
                  destinations,
                  hasDestinations: destinations.length > 0,
                  insight,
                  insights,
                  hasInsights: insights.length > 0,
                  // On an insight's page, the other insights (newest first) for "more to read".
                  otherInsights: insight ? insights.filter((i) => i.slug !== insight.slug) : insights,
                  facets,
                  t,
                  lang,
                  page: { key: page.key, lang, dir: directionOf(lang) },
                };
                const drawn = Mustache.render(template.sections[section.type]!, view, template.partials);
                const resolved = marked ? resolveMarkers(drawn, { edit: options.edit ?? false, section }) : drawn;
                // A section with nothing to show yet still has its place on the builder's page.
                const plain =
                  options.edit && !resolved.includes(`data-dsb-section="${section.uid}"`)
                    ? `<div data-dsb-section="${section.uid}" data-dsb-s="${section.uid}" data-dsb-empty></div>`
                    : resolved;
                const html = template.blocks?.wrap.has(section.type)
                  ? `<div class="dsb-borrowed">${plain}</div>`
                  : plain;
                options.onRender?.({ lang, path: notFound ? '404' : page.path, template: section.type, view, html });
                return html;
              };
              if (!options.edit) return draw();
              // In the builder one section that cannot be drawn must not take the page with it.
              let html: string;
              try {
                html = draw();
              } catch (error) {
                console.error(`[render] section ${section.type} (${section.uid}):`, error);
                html = `<div data-dsb-section="${section.uid}" data-dsb-s="${section.uid}" data-dsb-empty data-dsb-failed></div>`;
              }
              // The builder replaces a section between these when it changes (apps/platform canvas-patch.ts).
              return `<!--dsb-start:${section.uid}-->${html}<!--dsb-end:${section.uid}-->`;
            })
            .join('\n');

      const name =
        project?.name ?? property?.title ?? agent?.name ?? country?.name ?? destination?.name ?? insight?.title ?? '';
      const seoTitle = pageConfig.seo?.title?.[lang];
      const title = notFound
        ? `${locale.t('notFound.title')} | ${site.name}`
        : page.key === 'home'
          ? config.seo.title[lang]
          : `${seoTitle || name || locale.t(`nav.${page.key}`)} | ${site.name}`;
      const propertySummary = page.property
        ? [property!.typeLabel, property!.purposeLabel, property!.location, property!.price].join(' · ')
        : '';
      const agentSummary = agent ? [agent.role, agent.region, site.name].filter(Boolean).join(' · ') : '';
      const description =
        pageConfig.seo?.description?.[lang] ||
        project?.summary ||
        propertySummary ||
        agentSummary ||
        (country ? country.tagline || country.citiesLabel : '') ||
        (destination ? destination.tagline || destination.category : '') ||
        (insight ? insight.excerpt : '') ||
        config.seo.description[lang];
      const ogImage = media.url(
        pageConfig.seo?.ogImage ??
          (project
            ? page.project!.cover
            : (page.property?.gallery[0] ??
              (page.agent
                ? page.agent.photo
                : page.country
                  ? page.country.image
                  : page.destination
                    ? page.destination.image
                    : page.insight
                      ? page.insight.image
                      : config.seo.ogImage))),
      );
      const view = {
        page: {
          key: page.key,
          lang,
          dir: directionOf(lang),
          digits,
          motionClass,
          title,
          description,
          // Canonical, hreflang and og:url must be absolute; without a domain (drafts, ZIP before setup) they are left out.
          canonical: config.site.domain && !notFound ? absolute(config, url) : '',
          noindex: notFound,
          alternates: languages.map((l) => ({ lang: l, href: absolute(config, pageUrl(l, page.path)) })),
          xDefault: absolute(config, '/'),
          ogLocale: lang === 'ar' ? 'ar_SA' : 'en_US',
          ogImage: ogImage ? absolute(config, ogImage) : '',
          themeColor: manifest.tokens.colors.surface,
          tokensCss:
            notFound || options.edit
              ? tokenCss
              : tokenCss +
                sectionStylesCss(
                  pageConfig.sections.filter((section) => section.enabled),
                  (ref) => media.url(ref),
                ),
          preload: fontSet.preload[lang].map((href) => ({ href, as: 'font', type: 'font/woff2', crossorigin: true })),
          switch: other
            ? {
                lang: other,
                href: pageUrl(other, notFound ? '' : page.path),
                label: locale.t('otherLangLabel'),
                title: locale.t('switchTo'),
              }
            : null,
          jsonLd: notFound
            ? ''
            : page.key === 'home'
              ? inlineJson(organizationLd(config, site, lang))
              : agent
                ? inlineJson(agentLd(config, site, agent, ogImage))
                : '',
        },
        site,
        t,
        assets: { css: `/${cssPath}`, js: `/${jsPath}` },
        sectionsHtml,
        runtimeStringsJson: inlineJson(runtimeStrings),
      };
      const drawn = Mustache.render(template.partials.layout!, view, template.partials);
      const html = config.currencies ? currencySwitcher(dressPrices(drawn), config, lang) : drawn;
      options.onRender?.({ lang, path: notFound ? '404' : page.path, template: 'layout', view, html });
      return html;
    };

    if (options.only && options.only.lang !== lang) continue;
    for (const page of pages) {
      if (options.only && options.only.path !== page.path) continue;
      files.push({ path: `${lang}/${page.path ? `${page.path}/` : ''}index.html`, content: renderPage(page) });
      if (config.site.domain) sitemap.push({ lang, path: page.path });
    }
    if (options.only) continue;
    // Uses the home page's header and footer; hosts send unknown addresses under /<lang>/ to this page.
    const notFoundPage = renderPage({ key: 'home', path: '', project: null, property: null }, true);
    files.push({ path: `${lang}/404.html`, content: notFoundPage });
    if (lang === config.site.languages.default) files.push({ path: '404.html', content: notFoundPage });
  }

  files.push({ path: 'index.html', content: rootRedirect(config) });
  files.push({ path: 'robots.txt', content: robotsTxt(config) });
  if (config.site.domain) files.push({ path: 'sitemap.xml', content: sitemapXml(config, sitemap, languages) });

  const missingMedia: string[] = [];
  // One page for the builder: its photos are served one by one, not copied along with every change.
  if (options.only) return { files, missingMedia };
  const addressed = applyPermalinks(files, config);
  for (const ref of [...media.used].sort()) {
    const supplied = options.readMedia?.(ref);
    const source = options.mediaRoot ? join(options.mediaRoot, ref) : '';
    if (supplied) addressed.push({ path: ref, content: supplied });
    else if (source && existsSync(source)) addressed.push({ path: ref, content: readFileSync(source) });
    else missingMedia.push(ref);
  }
  return { files: addressed, missingMedia };
}

function notFoundHtml(locale: Locale, homeUrl: string): string {
  const e = escapeHtml;
  return `<section class="section not-found"><div class="container not-found__inner"><p class="eyebrow">404</p><h1 class="not-found__title">${e(locale.t('notFound.title'))}</h1><p class="not-found__text">${e(locale.t('notFound.text'))}</p><a class="btn" href="${e(homeUrl)}">${e(locale.t('notFound.home'))}</a></div></section>`;
}

/** Every page in every language, with its translations (Google's hreflang sitemap form). */
function sitemapXml(config: SiteConfig, pages: { lang: Language; path: string }[], languages: Language[]): string {
  const e = escapeHtml;
  const urls = pages.map(({ lang, path }) => {
    const alternates = languages
      .map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${e(absolute(config, pageUrl(l, path)))}"/>`)
      .join('');
    return `<url><loc>${e(absolute(config, pageUrl(lang, path)))}</loc>${alternates}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

function robotsTxt(config: SiteConfig): string {
  const lines = ['User-agent: *', 'Disallow: /erp-bridge/', 'Disallow: /wp-json/'];
  if (config.site.domain) lines.push('', `Sitemap: ${config.site.domain}/sitemap.xml`);
  return `${lines.join('\n')}\n`;
}

function organizationLd(config: SiteConfig, site: ReturnType<typeof siteVM>, lang: Language) {
  return {
    '@context': 'https://schema.org',
    '@type': config.site.category === 'agent' ? 'RealEstateAgent' : 'Organization',
    name: site.name,
    url: absolute(config, pageUrl(lang)),
    logo: absolute(config, site.logo.light),
    telephone: config.brand.contact.phone,
    email: config.brand.contact.email,
    ...(site.contact.address ? { address: site.contact.address } : {}),
    sameAs: site.social.map((s) => s.url),
  };
}

/** A profile page's person: schema.org RealEstateAgent working for the site's brand. */
function agentLd(config: SiteConfig, site: ReturnType<typeof siteVM>, agent: AgentVM, image: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'RealEstateAgent',
    name: agent.name,
    jobTitle: agent.role,
    // Before the plain values, so the JSON never ends in "}}" (which reads as an unrendered Mustache tag).
    worksFor: { '@type': 'Organization', name: site.name, url: absolute(config, site.homeUrl) },
    url: absolute(config, agent.url),
    ...(image ? { image: absolute(config, image) } : {}),
    ...(agent.phone ? { telephone: agent.phone } : {}),
    ...(agent.email ? { email: agent.email } : {}),
    ...(agent.region ? { areaServed: agent.region } : {}),
  };
}

/** "/" sends visitors to their last chosen language, else the site's default language. */
function rootRedirect(config: SiteConfig): string {
  const { default: fallback, enabled } = config.site.languages;
  const links = !config.site.domain
    ? ''
    : enabled
        .map((lang) => `<link rel="alternate" hreflang="${lang}" href="${absolute(config, pageUrl(lang))}">`)
        .join('');
  return `<!doctype html><html lang="${fallback}" dir="${directionOf(fallback)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(config.brand.name[fallback])}</title><meta name="robots" content="noindex"><script>(function(){var l=${JSON.stringify(fallback)},e=${JSON.stringify(enabled)};try{var s=localStorage.getItem('dsb:lang');if(e.indexOf(s)>-1)l=s}catch(x){}location.replace('/'+l+'/'+location.search+location.hash)})()</script><noscript><meta http-equiv="refresh" content="0; url=/${fallback}/"></noscript>${links}</head><body><a href="/${fallback}/">${escapeHtml(config.brand.name[fallback])}</a></body></html>`;
}

export function writeSite(files: RenderedFile[], outDir: string): void {
  rmSync(outDir, { recursive: true, force: true });
  for (const file of files) {
    const target = join(outDir, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
}
