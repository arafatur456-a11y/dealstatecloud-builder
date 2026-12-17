import type { Language, Project, Property } from '@dsb/schema';
import type { MediaRegistry } from './media';
import { inlineJson, richText } from './html';
import type { Locale } from './strings';

/**
 * Projects and properties as templates see them: one language, formatted numbers, ready URLs.
 * Keep these shapes stable: the Elementor widgets (Phase 2) build the same view models in PHP.
 */

export const pageUrl = (lang: Language, path = '') => `/${lang}/${path ? `${path.replace(/^\/|\/$/g, '')}/` : ''}`;

const humanize = (key: string) => key.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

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
      availableLabel: locale.plural('availableUnits', available),
      soldOut: units.length > 0 && available === 0,
    };
  });
  const typeLabel = new Map(unitTypes.map((type) => [type.id, type.label]));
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

export function propertyVM(property: Property, locale: Locale, media: MediaRegistry) {
  const lang = locale.lang;
  const cover = property.gallery[0];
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
    type: property.type,
    typeLabel: locale.t(`type.${property.type}`),
    status: property.status,
    statusLabel: locale.t(`unit.${property.status}`),
    location: [property.district[lang], property.city[lang]].filter(Boolean).join(lang === 'ar' ? '، ' : ', '),
    bedrooms: property.bedrooms,
    bedroomsLabel: property.bedrooms === 0 ? locale.t('studio') : locale.plural('bedrooms', property.bedrooms),
    bathrooms: locale.number(property.bathrooms),
    area: `${locale.number(property.area_sqm)} ${locale.t('sqm')}`,
    cover: media.url(cover),
    gallery: property.gallery.map((ref, index) => ({ src: media.url(ref), index: index + 1 })),
    featured: property.featured,
    project: property.project ?? '',
  };
}
export type PropertyVM = ReturnType<typeof propertyVM>;
