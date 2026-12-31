import type { Agent, Country, Destination, Insight, Language, Project, Property } from '@dsb/schema';
import type { MediaRegistry } from './media';
import { inlineJson, richText } from './html';
import type { Locale } from './strings';

/**
 * Projects and properties as templates see them: one language, formatted numbers, ready URLs.
 * Keep these shapes stable: the Elementor widgets (Phase 2) build the same view models in PHP.
 */

export const pageUrl = (lang: Language, path = '') => `/${lang}/${path ? `${path.replace(/^\/|\/$/g, '')}/` : ''}`;

const humanize = (key: string) => key.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

function bedroomsRange(beds: number[], locale: Locale): string {
  if (!beds.length) return '';
  const low = Math.min(...beds);
  const high = Math.max(...beds);
  return low === high ? locale.number(low) : `${locale.number(low)}–${locale.number(high)}`;
}

/** An OpenStreetMap embed showing a point (`span` degrees either side) and a link to the full map. */
function mapEmbed(geo: { lat: number; lng: number }, span: number) {
  const box = [geo.lng - span, geo.lat - span * 0.6, geo.lng + span, geo.lat + span * 0.6].map((n) => n.toFixed(5));
  return {
    embed: `https://www.openstreetmap.org/export/embed.html?bbox=${box.join('%2C')}&layer=mapnik&marker=${geo.lat.toFixed(5)}%2C${geo.lng.toFixed(5)}`,
    link: `https://www.openstreetmap.org/?mlat=${geo.lat}&mlon=${geo.lng}#map=14/${geo.lat}/${geo.lng}`,
  };
}

export function projectVM(project: Project, locale: Locale, media: MediaRegistry) {
  const lang = locale.lang;
  const unitTypes = project.unitTypes.map((type) => {
    const units = project.units.filter((unit) => unit.type === type.id);
    const prices = units.map((unit) => unit.price_sar).filter((p) => p > 0);
    const areas = units.map((unit) => unit.area_sqm).filter((a) => a > 0);
    const fromPrice = prices.length ? Math.min(...prices) : 0;
    const available = units.filter((unit) => unit.status === 'available').length;
    return {
      id: type.id,
      label: type.label[lang],
      bedrooms: type.bedrooms,
      bedroomsLabel: type.bedrooms === 0 ? locale.t('studio') : locale.plural('bedrooms', type.bedrooms),
      floorplan: media.url(type.floorplan),
      fromPrice,
      fromPriceLabel: fromPrice ? locale.t('from', { price: locale.price(fromPrice) }) : '',
      areaLabel: areas.length
        ? `${locale.number(Math.min(...areas))}${Math.max(...areas) !== Math.min(...areas) ? `–${locale.number(Math.max(...areas))}` : ''} ${locale.t('sqm')}`
        : '',
      available,
      /** Homes of this type in all, and the share still available (whole percent), for availability bars. */
      total: units.length,
      totalLabel: locale.number(units.length),
      availableCount: locale.number(available),
      availablePercent: units.length ? Math.round((available / units.length) * 100) : 0,
      availableLabel: locale.plural('availableUnits', available),
      soldOut: units.length > 0 && available === 0,
    };
  });
  const typeLabel = new Map(unitTypes.map((type) => [type.id, type.label]));
  const typeBeds = new Map(unitTypes.map((type) => [type.id, type.bedroomsLabel]));
  const counts = { available: 0, reserved: 0, sold: 0 };
  for (const unit of project.units) counts[unit.status] += 1;
  const units = project.units.map((unit) => {
    const statusLabel = locale.t(`unit.${unit.status}`);
    const parts = [
      unit.id,
      typeLabel.get(unit.type) ?? unit.type,
      `${locale.number(unit.area_sqm)} ${locale.t('sqm')}`,
    ];
    parts.push(unit.status === 'available' && unit.price_sar ? locale.price(unit.price_sar) : statusLabel);
    return {
      id: unit.id,
      type: unit.type,
      typeLabel: typeLabel.get(unit.type) ?? unit.type,
      status: unit.status,
      statusLabel,
      floor: unit.floor ?? null,
      area: locale.number(unit.area_sqm),
      price: unit.price_sar ? locale.price(unit.price_sar) : '',
      priceValue: unit.price_sar,
      floorLabel: unit.floor === undefined ? '' : locale.number(unit.floor),
      bedroomsLabel: typeBeds.get(unit.type) ?? '',
      isAvailable: unit.status === 'available',
      label: parts.join(' · '),
      floorplan: media.url(unit.floorplan),
    };
  });
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  const progress = project.progress.map((step, index, all) => ({
    date: locale.period(step.date),
    percent: step.percent,
    percentLabel: `${locale.number(step.percent)}%`,
    caption: step.caption[lang],
    media: step.media.map((ref) => media.url(ref)),
    cover: media.url(step.media[0]),
    latest: index === all.length - 1,
  }));
  const startingPrice =
    project.starting_price_sar ??
    (unitTypes.length ? Math.min(...unitTypes.map((t) => t.fromPrice).filter(Boolean)) : 0);
  const location = [project.district[lang], project.city[lang]].filter(Boolean).join(lang === 'ar' ? '، ' : ', ');
  const planConfig = {
    defaultPrice: Number.isFinite(startingPrice) ? startingPrice : 0,
    plans: project.paymentPlans.map((plan) => ({
      name: plan.name[lang],
      milestones: plan.milestones.map((m) => ({ label: m.label[lang], percent: m.percent })),
    })),
  };
  return {
    slug: project.slug,
    url: pageUrl(lang, `projects/${project.slug}`),
    name: project.name[lang],
    summary: project.summary[lang],
    descriptionHtml: richText(project.description[lang]),
    status: project.status,
    statusLabel: locale.t(`status.${project.status}`),
    city: project.city[lang],
    district: project.district[lang],
    location,
    mapUrl: project.geo ? `https://www.google.com/maps/search/?api=1&query=${project.geo.lat},${project.geo.lng}` : '',
    /** An embeddable map around the project's pin, and its page on OpenStreetMap (as listings have). */
    map: project.geo ? mapEmbed(project.geo, 0.02) : null,
    handover: project.handover ? locale.period(project.handover) : '',
    handoverLabel: project.handover ? locale.t('handover', { date: locale.period(project.handover) }) : '',
    cover: media.url(project.cover),
    gallery: project.gallery.map((ref, index) => ({
      src: media.url(ref),
      index: index + 1,
      caption: `${project.name[lang]} ${locale.number(index + 1)}`,
    })),
    hasGallery: project.gallery.length > 0,
    startingPrice: Number.isFinite(startingPrice) && startingPrice > 0 ? locale.price(startingPrice) : '',
    startingPriceValue: Number.isFinite(startingPrice) && startingPrice > 0 ? startingPrice : 0,
    /** Bedrooms across the unit types: "2–4", or one number. */
    bedroomsRange: bedroomsRange(
      unitTypes.map((type) => type.bedrooms),
      locale,
    ),
    startingPriceLabel:
      Number.isFinite(startingPrice) && startingPrice > 0
        ? locale.t('from', { price: locale.price(startingPrice) })
        : '',
    unitTypes,
    hasUnitTypes: unitTypes.length > 0,
    units,
    hasUnits: units.length > 0,
    statusLabels: {
      available: locale.t('unit.available'),
      reserved: locale.t('unit.reserved'),
      sold: locale.t('unit.sold'),
    },
    availability: {
      ...counts,
      total: units.length,
      availableLabel: locale.number(counts.available),
      reservedLabel: locale.number(counts.reserved),
      soldLabel: locale.number(counts.sold),
      totalLabel: locale.number(units.length),
      label: locale.plural('availableUnits', counts.available),
      soldPercent: units.length ? Math.round((counts.sold / units.length) * 100) : 0,
    },
    masterplan: project.masterplan
      ? {
          image: media.url(project.masterplan.image),
          zones: project.masterplan.zones.map((zone) => {
            const unit = unitById.get(zone.unit);
            return {
              unit: zone.unit,
              points: zone.polygon,
              status: unit?.status ?? 'sold',
              label: unit?.label ?? zone.unit,
            };
          }),
        }
      : null,
    paymentPlans: project.paymentPlans.map((plan, index) => ({
      index,
      name: plan.name[lang],
      milestones: plan.milestones.map((m) => ({
        label: m.label[lang],
        percent: m.percent,
        percentLabel: `${locale.number(m.percent, 2)}%`,
      })),
    })),
    hasPaymentPlans: project.paymentPlans.length > 0,
    /** For the payment-plan widget's JSON block ({{{planConfigJson}}}). */
    planConfigJson: inlineJson(planConfig),
    priceOptions: unitTypes
      .filter((type) => type.fromPrice > 0)
      .map((type) => ({ label: `${type.label} · ${type.fromPriceLabel}`, value: type.fromPrice })),
    progress,
    hasProgress: progress.length > 0,
    latestProgress: progress.at(-1) ?? null,
    brochures: project.brochures
      .map((brochure) => ({
        label: brochure.label[lang],
        file: media.url(brochure.file[lang] ?? brochure.file[lang === 'ar' ? 'en' : 'ar']),
        gated: brochure.gated,
      }))
      .filter((brochure) => brochure.file),
    amenities: project.amenities.map((key) => ({ key, label: locale.strings[`amenity.${key}`] ?? humanize(key) })),
    hasAmenities: project.amenities.length > 0,
  };
}
export type ProjectVM = ReturnType<typeof projectVM>;

/** Property types where bedroom and bathroom counts mean nothing. */
const NO_ROOMS = new Set(['land', 'farm', 'warehouse', 'shop', 'building']);

export function propertyVM(property: Property, locale: Locale, media: MediaRegistry) {
  const lang = locale.lang;
  const cover = property.gallery[0];
  const { extras } = locale;
  const typeKey = extras?.typeKey(property) ?? property.type;
  const statusLabel = locale.t(extras?.statusLabelKey(property) ?? `unit.${property.status}`);
  return {
    id: property.property_id,
    slug: property.slug,
    url: pageUrl(lang, `properties/${property.slug}`),
    title: property.title[lang],
    descriptionHtml: richText(property.description[lang]),
    purpose: property.purpose,
    purposeLabel: locale.t(`purpose.${property.purpose}`),
    price: locale.price(property.price_sar),
    priceSuffix: property.rent_period ? locale.t(`rent.${property.rent_period}`) : '',
    type: typeKey as string,
    typeLabel: locale.t(`type.${typeKey}`),
    status: property.status,
    statusLabel,
    location: [property.district[lang], property.city[lang]].filter(Boolean).join(lang === 'ar' ? '، ' : ', '),
    bedrooms: property.bedrooms,
    bedroomsLabel: property.bedrooms === 0 ? locale.t('studio') : locale.plural('bedrooms', property.bedrooms),
    bathrooms: locale.number(property.bathrooms),
    bathroomsValue: property.bathrooms,
    area: `${locale.number(property.area_sqm)} ${locale.t('sqm')}`,
    cover: media.url(cover),
    gallery: property.gallery.map((ref, index) => ({ src: media.url(ref), index: index + 1 })),
    featured: property.featured,
    project: property.project ?? '',
    // Raw values for the listings filter (data attributes) and structured data.
    priceValue: property.price_sar,
    areaValue: property.area_sqm,
    /** Price per square metre (SAR), rounded; 0 without an area. */
    perAreaValue: property.area_sqm > 0 ? Math.round(property.price_sar / property.area_sqm) : 0,
    perArea:
      property.area_sqm > 0
        ? `${locale.price(Math.round(property.price_sar / property.area_sqm))}/${locale.t('sqm')}`
        : '',
    /** Feature keys, space-separated (the listings search's "feature" filter reads them). */
    featureKeys: property.features.join(' '),
    cityKey: property.city.en,
    city: property.city[lang],
    purposeIs: { [property.purpose]: true },
    statusIs: { [property.status]: true },
    closed: property.status === 'sold' || property.status === 'rented',
    hasRooms: !NO_ROOMS.has(property.type),
    bathroomsLabel: locale.plural('bathrooms', property.bathrooms),
    landArea: property.land_area_sqm ? `${locale.number(property.land_area_sqm)} ${locale.t('sqm')}` : '',
    facts: [
      { label: locale.t('fact.type'), value: locale.t(`type.${typeKey}`) },
      { label: locale.t('fact.purpose'), value: locale.t(`purpose.${property.purpose}`) },
      ...(NO_ROOMS.has(property.type)
        ? []
        : [
            { label: locale.t('fact.bedrooms'), value: locale.number(property.bedrooms) },
            { label: locale.t('fact.bathrooms'), value: locale.number(property.bathrooms) },
          ]),
      { label: locale.t('fact.area'), value: `${locale.number(property.area_sqm)} ${locale.t('sqm')}` },
      ...(property.land_area_sqm
        ? [{ label: locale.t('fact.land'), value: `${locale.number(property.land_area_sqm)} ${locale.t('sqm')}` }]
        : []),
      ...(property.garage ? [{ label: locale.t('fact.garage'), value: locale.number(property.garage) }] : []),
      { label: locale.t('fact.status'), value: statusLabel },
      ...(extras?.facts(property, locale) ?? []),
    ],
    features: property.features.map((key) => ({ key, label: locale.strings[`feature.${key}`] ?? humanize(key) })),
    hasFeatures: property.features.length > 0,
    floorplans: property.floorplans.map((ref, index) => ({ src: media.url(ref), index: index + 1 })),
    hasFloorplans: property.floorplans.length > 0,
    galleryCount: property.gallery.length,
    galleryLabel: locale.t('photos', { count: locale.number(property.gallery.length) }),
    galleryRest: property.gallery.slice(1, 5).map((ref, index) => ({ src: media.url(ref), index: index + 2 })),
    whatsappText: encodeURIComponent(
      locale.t('whatsappAbout', { title: property.title[lang], id: String(property.property_id) }),
    ),
    video: property.video ?? '',
    map: property.geo
      ? {
          embed: `https://www.openstreetmap.org/export/embed.html?bbox=${[
            property.geo.lng - 0.01,
            property.geo.lat - 0.006,
            property.geo.lng + 0.01,
            property.geo.lat + 0.006,
          ]
            .map((n) => n.toFixed(5))
            .join('%2C')}&layer=mapnik&marker=${property.geo.lat.toFixed(5)}%2C${property.geo.lng.toFixed(5)}`,
          link: `https://www.openstreetmap.org/?mlat=${property.geo.lat}&mlon=${property.geo.lng}#map=15/${property.geo.lat}/${property.geo.lng}`,
        }
      : null,
  };
}
export type PropertyVM = ReturnType<typeof propertyVM>;

/** "+966500000000" → "+966 50 000 0000"; other countries keep their E.164 form. */
export function displayPhone(phone: string): string {
  const saudi = /^\+966(5\d)(\d{3})(\d{4})$/.exec(phone) ?? /^\+966(1\d)(\d{3})(\d{4})$/.exec(phone);
  if (saudi) return `+966 ${saudi[1]} ${saudi[2]} ${saudi[3]}`;
  const toll = /^\+?(800|920)(\d{3})(\d{3,4})$/.exec(phone);
  return toll ? `${toll[1]} ${toll[2]} ${toll[3]}` : phone;
}

/**
 * An agent as their profile page and team sections see them. `listings` are the listings that name the agent and
 * are still on the market; `areas` link to the site's listings in each neighbourhood.
 */
export function agentVM(agent: Agent, locale: Locale, media: MediaRegistry, properties: readonly Property[]) {
  const lang = locale.lang;
  const own = properties.filter((p) => p.agent === agent.slug);
  const active = own.filter((p) => p.status === 'available' || p.status === 'reserved');
  const closed = own.length - active.length;
  const stats: { key: string; value: string; label: string }[] = [
    { key: 'listings', value: locale.number(active.length), label: locale.t('agent.statListings') },
  ];
  if (agent.closed_sar)
    stats.push({
      key: 'closed',
      value: locale.t('agent.closedValue', { amount: locale.number(Math.round(agent.closed_sar / 1_000_000)) }),
      label: locale.t('agent.statClosed'),
    });
  if (agent.years !== undefined)
    stats.push({ key: 'years', value: locale.number(agent.years), label: locale.t('agent.statYears') });
  if (agent.response_minutes)
    stats.push({
      key: 'response',
      value:
        agent.response_minutes < 60
          ? locale.plural('agent.minutes', agent.response_minutes)
          : locale.plural('agent.hours', Math.round(agent.response_minutes / 60)),
      label: locale.t('agent.statResponse'),
    });
  const digitsOnly = (phone: string) => phone.replace(/[^\d]/g, '');
  const name = agent.name[lang];
  return {
    slug: agent.slug,
    url: pageUrl(lang, `agents/${agent.slug}`),
    name,
    role: agent.role[lang],
    region: agent.region?.[lang] ?? '',
    bioHtml: richText(agent.bio[lang]),
    photo: media.url(agent.photo),
    fal: agent.fal ?? '',
    falLabel: agent.fal ? locale.t('agent.fal', { fal: agent.fal }) : '',
    languages: agent.languages?.[lang] ?? '',
    phone: agent.phone ?? '',
    phoneHref: agent.phone ? `tel:${agent.phone}` : '',
    phoneDisplay: agent.phone ? displayPhone(agent.phone) : '',
    whatsappHref: agent.whatsapp
      ? `https://wa.me/${digitsOnly(agent.whatsapp)}?text=${encodeURIComponent(locale.t('agent.whatsappText', { name }))}`
      : '',
    email: agent.email ?? '',
    emailHref: agent.email ? `mailto:${agent.email}` : '',
    hasContact: Boolean(agent.phone || agent.whatsapp || agent.email),
    stats,
    listings: active.map((p) => propertyVM(p, locale, media)),
    hasListings: active.length > 0,
    listingsLabel:
      active.length === 1
        ? locale.t('listings.one')
        : locale.t('listings.count', { count: locale.number(active.length) }),
    closedCount: closed,
    areas: agent.areas.map((area) => {
      const homes = properties.filter((p) => p.district.en === area.name.en).length;
      return {
        name: area.name[lang],
        city: area.city?.[lang] ?? '',
        image: media.url(area.image),
        url: `${pageUrl(lang, 'properties')}?q=${encodeURIComponent(area.name[lang])}`,
        homes,
        homesLabel:
          homes === 1 ? locale.t('listings.one') : locale.t('listings.count', { count: locale.number(homes) }),
      };
    }),
    hasAreas: agent.areas.length > 0,
  };
}
export type AgentVM = ReturnType<typeof agentVM>;

/**
 * Where a point sits on a design's world map, in percent of the map's width and height: equirectangular,
 * longitudes −180…180 and latitudes 80…−60 (Antarctica and the far north left out).
 */
export function mapPoint(geo: { lat: number; lng: number }): { x: number; y: number } {
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    x: round(((geo.lng + 180) / 360) * 100),
    y: round(((80 - Math.min(80, Math.max(-60, geo.lat))) / 140) * 100),
  };
}

/** A country (market) page: its picture and summary, the cities it covers and what is on sale there. */
export function countryVM(
  country: Country,
  locale: Locale,
  media: MediaRegistry,
  properties: readonly Property[],
  projects: readonly Project[],
) {
  const lang = locale.lang;
  const cities = new Set(country.cities.map((city) => city.name.en));
  const listings = properties.filter(
    (p) => cities.has(p.city.en) && (p.status === 'available' || p.status === 'reserved'),
  );
  const own = projects.filter((p) => cities.has(p.city.en));
  const point = mapPoint(country.geo);
  return {
    slug: country.slug,
    url: pageUrl(lang, `countries/${country.slug}`),
    name: country.name[lang],
    tagline: country.tagline?.[lang] ?? '',
    summaryHtml: richText(country.summary[lang]),
    image: media.url(country.image),
    cities: country.cities.map((city) => ({
      name: city.name[lang],
      url: `${pageUrl(lang, 'properties')}?q=${encodeURIComponent(city.name[lang])}`,
    })),
    citiesLabel: country.cities.map((city) => city.name[lang]).join(' · '),
    hasCities: country.cities.length > 0,
    listings: listings.map((p) => propertyVM(p, locale, media)),
    hasListings: listings.length > 0,
    listingsLabel:
      listings.length === 1
        ? locale.t('listings.one')
        : locale.t('listings.count', { count: locale.number(listings.length) }),
    projects: own.map((p) => projectVM(p, locale, media)),
    hasProjects: own.length > 0,
    mapX: point.x,
    mapY: point.y,
  };
}
export type CountryVM = ReturnType<typeof countryVM>;

/**
 * A destination page (holiday homes): its category, pictures, summary, the cities it covers and the projects and
 * listings there (matched by the city's English name, as for countries).
 */
export function destinationVM(
  destination: Destination,
  locale: Locale,
  media: MediaRegistry,
  properties: readonly Property[],
  projects: readonly Project[],
) {
  const lang = locale.lang;
  const cities = new Set(destination.cities.map((city) => city.name.en));
  const listings = properties.filter(
    (p) => cities.has(p.city.en) && (p.status === 'available' || p.status === 'reserved'),
  );
  const own = projects.filter((p) => cities.has(p.city.en));
  const point = mapPoint(destination.geo);
  return {
    slug: destination.slug,
    url: pageUrl(lang, `destinations/${destination.slug}`),
    name: destination.name[lang],
    category: destination.category[lang],
    tagline: destination.tagline?.[lang] ?? '',
    summaryHtml: richText(destination.summary[lang]),
    image: media.url(destination.image),
    gallery: destination.gallery.map((ref, index) => ({ src: media.url(ref), index })),
    hasGallery: destination.gallery.length > 0,
    citiesLabel: destination.cities.map((city) => city.name[lang]).join(' · '),
    hasCities: destination.cities.length > 0,
    listings: listings.map((p) => propertyVM(p, locale, media)),
    hasListings: listings.length > 0,
    projects: own.map((p) => projectVM(p, locale, media)),
    hasProjects: own.length > 0,
    mapX: point.x,
    mapY: point.y,
  };
}
export type DestinationVM = ReturnType<typeof destinationVM>;

/** An insight (article): its card fields and, on its own page, the body. */
export function insightVM(insight: Insight, locale: Locale, media: MediaRegistry) {
  const lang = locale.lang;
  const words = insight.body[lang].split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 200));
  return {
    slug: insight.slug,
    url: pageUrl(lang, `insights/${insight.slug}`),
    title: insight.title[lang],
    category: insight.category[lang],
    date: insight.date,
    dateLabel: locale.date(insight.date),
    excerpt: insight.excerpt[lang],
    bodyHtml: richText(insight.body[lang]),
    image: media.url(insight.image),
    author: insight.author?.[lang] ?? '',
    readingLabel: locale.plural('insight.minutes', minutes),
  };
}
export type InsightVM = ReturnType<typeof insightVM>;
