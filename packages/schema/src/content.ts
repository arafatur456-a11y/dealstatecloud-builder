import { z } from 'zod';
import {
  count,
  httpsUrlSchema,
  keySchema,
  localizedText,
  localizedTextSchema,
  mediaRefSchema,
  nonNegative,
  periodSchema,
  isoDateSchema,
  emailSchema,
  phoneSchema,
  slugSchema,
} from './primitives';
import { agencySchema, PROPERTY_TYPES, propertyExtras, taxonomiesSchema } from './site-extras';

/**
 * Listings and projects. They live in their own platform tables and are referenced from sections
 * through "ref" fields; the renderer receives them together with the SiteConfig as a SiteContent.
 *
 * Property numbers and names follow the ERP property store (livix-crm-frontend lib/property-store.ts):
 * property_id, price_sar, bedrooms, bathrooms, rooms, master_bedrooms, garage, driver_room, area_sqm,
 * land_area_sqm, near_park. City and district are bilingual here; the ERP push (M7) sends one language.
 */

export const geoSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const propertySchema = z
  .strictObject({
    /** Stable positive integer: the ERP's property_id for this site. */
    property_id: z.int().positive(),
    slug: slugSchema,
    title: localizedText(150),
    description: localizedText(5000),
    purpose: z.enum(['sale', 'rent']),
    price_sar: nonNegative(),
    rent_period: z.enum(['yearly', 'monthly']).nullable().default(null),
    type: z.enum(PROPERTY_TYPES),
    status: z.enum(['available', 'reserved', 'sold', 'rented']).default('available'),
    city: localizedText(80),
    district: localizedText(80),
    bedrooms: count(),
    bathrooms: count(),
    rooms: count().optional(),
    master_bedrooms: count().optional(),
    garage: count().optional(),
    driver_room: count().optional(),
    area_sqm: nonNegative(),
    land_area_sqm: nonNegative().optional(),
    near_park: z.boolean().optional(),
    /** Feature keys (pool, elevator, …); labels come from the template's i18n strings. */
    features: z.array(keySchema).max(40).default([]),
    geo: geoSchema.optional(),
    gallery: z.array(mediaRefSchema).max(60).default([]),
    floorplans: z.array(mediaRefSchema).max(20).default([]),
    video: httpsUrlSchema.optional(),
    featured: z.boolean().default(false),
    /** Set when the listing is a unit of one of the site's projects. */
    project: slugSchema.optional(),
    /** The agent who markets the listing (one of the site's agents), shown on their profile page. */
    agent: slugSchema.optional(),
    ...propertyExtras,
  })
  .superRefine((property, ctx) => {
    if ((property.purpose === 'rent') !== (property.rent_period !== null)) {
      ctx.addIssue({ code: 'custom', message: 'dsb.rentPeriod', path: ['rent_period'] });
    }
    if (
      (property.status === 'sold' && property.purpose !== 'sale') ||
      (property.status === 'rented' && property.purpose !== 'rent')
    ) {
      ctx.addIssue({ code: 'custom', message: 'dsb.statusPurpose', path: ['status'] });
    }
  });
export type Property = z.infer<typeof propertySchema>;

export const unitSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/, { error: 'dsb.key' }),
  /** The unit's property_id in the ERP property store; the platform assigns it (unique with the listings'). */
  property_id: z.int().positive().optional(),
  /** Unit type label key, e.g. "2br", "townhouse-a"; listed in the project's unitTypes. */
  type: slugSchema,
  floor: z.int().min(-5).max(200).optional(),
  area_sqm: nonNegative(),
  price_sar: nonNegative(),
  status: z.enum(['available', 'reserved', 'sold']).default('available'),
  floorplan: mediaRefSchema.optional(),
});

export const unitTypeSchema = z.strictObject({
  id: slugSchema,
  label: localizedText(60),
  bedrooms: count(),
  floorplan: mediaRefSchema.optional(),
});

export const paymentPlanSchema = z
  .strictObject({
    name: localizedText(60),
    milestones: z
      .array(
        z.strictObject({
          label: localizedText(80),
          percent: z.number().gt(0).max(100),
        }),
      )
      .min(1)
      .max(24),
  })
  .superRefine((plan, ctx) => {
    const total = Math.round(plan.milestones.reduce((sum, milestone) => sum + milestone.percent, 0) * 100) / 100;
    if (total !== 100)
      ctx.addIssue({ code: 'custom', message: 'dsb.paymentPlanTotal', path: ['milestones'], params: { total } });
  });
export type PaymentPlan = z.infer<typeof paymentPlanSchema>;

export const projectSchema = z
  .strictObject({
    slug: slugSchema,
    name: localizedText(100),
    summary: localizedText(300),
    description: localizedText(5000),
    status: z.enum(['off-plan', 'launching', 'under-construction', 'delivered']),
    city: localizedText(80),
    district: localizedText(80),
    geo: geoSchema.optional(),
    handover: periodSchema.optional(),
    cover: mediaRefSchema,
    gallery: z.array(mediaRefSchema).max(60).default([]),
    starting_price_sar: nonNegative().optional(),
    unitTypes: z.array(unitTypeSchema).max(30).default([]),
    units: z.array(unitSchema).max(2000).default([]),
    masterplan: z
      .strictObject({
        image: mediaRefSchema,
        /** Polygons in percent of the image (0–100), so they scale with it: "x1,y1 x2,y2 …" */
        zones: z
          .array(
            z.strictObject({
              unit: z.string().min(1).max(24),
              polygon: z.string().regex(/^(?:\d{1,3}(?:\.\d+)?,\d{1,3}(?:\.\d+)? ?){3,}$/, { error: 'dsb.polygon' }),
            }),
          )
          .max(2000),
      })
      .optional(),
    paymentPlans: z.array(paymentPlanSchema).max(8).default([]),
    progress: z
      .array(
        z.strictObject({
          date: periodSchema,
          percent: z.number().min(0).max(100),
          caption: localizedTextSchema,
          media: z.array(mediaRefSchema).max(20).default([]),
        }),
      )
      .max(60)
      .default([]),
    brochures: z
      .array(
        z.strictObject({
          label: localizedText(60),
          file: z.strictObject({ en: mediaRefSchema.optional(), ar: mediaRefSchema.optional() }),
          /** Ask for name and phone (sent to the ERP) before the download. */
          gated: z.boolean().default(true),
        }),
      )
      .max(10)
      .default([]),
    amenities: z.array(keySchema).max(40).default([]),
  })
  .superRefine((project, ctx) => {
    const unitIds = new Set<string>();
    project.units.forEach((unit, index) => {
      if (unitIds.has(unit.id))
        ctx.addIssue({
          code: 'custom',
          message: 'dsb.duplicate',
          path: ['units', index, 'id'],
          params: { value: unit.id },
        });
      unitIds.add(unit.id);
    });
    const typeIds = new Set(project.unitTypes.map((type) => type.id));
    project.units.forEach((unit, index) => {
      if (!typeIds.has(unit.type))
        ctx.addIssue({
          code: 'custom',
          message: 'dsb.unknownRef',
          path: ['units', index, 'type'],
          params: { id: unit.type, collection: 'unitTypes' },
        });
    });
    project.masterplan?.zones.forEach((zone, index) => {
      if (!unitIds.has(zone.unit))
        ctx.addIssue({
          code: 'custom',
          message: 'dsb.unknownUnit',
          path: ['masterplan', 'zones', index, 'unit'],
          params: { unit: zone.unit },
        });
    });
  });
export type Project = z.infer<typeof projectSchema>;

/**
 * The agency's agents (advisers), each with a profile page at /<lang>/agents/<slug>/: who they are, their
 * licence, what they market (listings name them in "agent") and the neighbourhoods they cover.
 */
export const agentSchema = z.strictObject({
  slug: slugSchema,
  name: localizedText(80),
  /** Job title, e.g. "Managing partner". */
  role: localizedText(80),
  /** Where they are licensed to work, e.g. "Riyadh" or "Jeddah coast". */
  region: localizedText(80).optional(),
  bio: localizedText(3000),
  photo: mediaRefSchema,
  /** The agency they work for (content.agencies). */
  agency: slugSchema.optional(),
  /** REGA FAL licence: 10 digits (same rule as the brand's and the ERP's). */
  fal: z
    .string()
    .regex(/^\d{10}$/, { error: 'dsb.falLicense' })
    .optional(),
  /** Languages they work in, as the visitor reads them, e.g. "Arabic, English". */
  languages: localizedText(120).optional(),
  phone: phoneSchema.optional(),
  whatsapp: phoneSchema.optional(),
  email: emailSchema.optional(),
  /** Years working in the market. */
  years: count(80).optional(),
  /** Value of the sales and leases they have closed, in SAR. */
  closed_sar: nonNegative().optional(),
  /** Usual time to answer an enquiry, in minutes. */
  response_minutes: z.int().min(1).max(10080).optional(),
  /** Neighbourhoods they cover; the profile links each to the listings there. */
  areas: z
    .array(
      z.strictObject({
        name: localizedText(80),
        city: localizedText(80).optional(),
        image: mediaRefSchema.optional(),
      }),
    )
    .max(12)
    .default([]),
});
export type Agent = z.infer<typeof agentSchema>;

/**
 * The countries (markets) the agency works in, each with a page at /<lang>/countries/<slug>/: a picture, a
 * summary and the cities it covers. The page lists the listings and projects in those cities (matched by the
 * city's English name), and designs place each country on a map by its coordinates.
 */
export const countrySchema = z.strictObject({
  slug: slugSchema,
  name: localizedText(80),
  /** One line under the name, e.g. "Riyadh, Jeddah and the Red Sea coast". */
  tagline: localizedText(160).optional(),
  summary: localizedText(3000),
  image: mediaRefSchema,
  /** Cities covered; listings and projects in these cities show on the country's page. */
  cities: z
    .array(z.strictObject({ name: localizedText(80) }))
    .max(20)
    .default([]),
  /** The map pin. */
  geo: geoSchema,
});
export type Country = z.infer<typeof countrySchema>;

/**
 * Holiday-home destinations a developer builds in, each with a page at /<lang>/destinations/<slug>/: a category
 * (e.g. "Beach & lake"), pictures, a summary and the cities it covers. Like a country, its page lists the
 * projects and listings in those cities (matched by the city's English name).
 */
export const destinationSchema = z.strictObject({
  slug: slugSchema,
  name: localizedText(80),
  /** The kind of place, used to group destinations, e.g. "Beach & lake" or "Mountain". */
  category: localizedText(60),
  tagline: localizedText(160).optional(),
  summary: localizedText(3000),
  image: mediaRefSchema,
  gallery: z.array(mediaRefSchema).max(12).default([]),
  cities: z
    .array(z.strictObject({ name: localizedText(80) }))
    .max(20)
    .default([]),
  geo: geoSchema,
});
export type Destination = z.infer<typeof destinationSchema>;

/**
 * Articles (news, guides, market notes), each with a page at /<lang>/insights/<slug>/. Lists show the newest
 * first. The body is plain text: a blank line starts a paragraph.
 */
export const insightSchema = z.strictObject({
  slug: slugSchema,
  title: localizedText(160),
  category: localizedText(60),
  date: isoDateSchema,
  excerpt: localizedText(400),
  body: localizedText(20000),
  image: mediaRefSchema,
  author: localizedText(80).optional(),
});
export type Insight = z.infer<typeof insightSchema>;

export const siteContentSchema = z
  .strictObject({
    /** The site's own names, labels, places and custom fields, and the agencies its agents work for. */
    taxonomies: taxonomiesSchema.optional(),
    agencies: z.array(agencySchema).max(200).optional(),
    properties: z.array(propertySchema).max(5000).default([]),
    projects: z.array(projectSchema).max(200).default([]),
    agents: z.array(agentSchema).max(200).default([]),
    countries: z.array(countrySchema).max(60).default([]),
    destinations: z.array(destinationSchema).max(60).default([]),
    insights: z.array(insightSchema).max(500).default([]),
  })
  .superRefine((content, ctx) => {
    const unique = <T>(items: T[], key: (item: T) => string | number, path: string, field: string) => {
      const seen = new Set<string | number>();
      items.forEach((item, index) => {
        const value = key(item);
        if (seen.has(value))
          ctx.addIssue({ code: 'custom', message: 'dsb.duplicate', path: [path, index, field], params: { value } });
        seen.add(value);
      });
    };
    unique(content.properties, (p) => p.property_id, 'properties', 'property_id');
    unique(content.properties, (p) => p.slug, 'properties', 'slug');
    unique(content.projects, (p) => p.slug, 'projects', 'slug');
    unique(content.agents, (a) => a.slug, 'agents', 'slug');
    unique(content.countries, (c) => c.slug, 'countries', 'slug');
    unique(content.destinations, (d) => d.slug, 'destinations', 'slug');
    unique(content.insights, (i) => i.slug, 'insights', 'slug');
    unique(content.agencies ?? [], (a) => a.slug, 'agencies', 'slug');
    const agencies = new Set(content.agencies?.map((agency) => agency.slug));
    for (const name of ['properties', 'agents'] as const)
      content[name].forEach((item, index) => {
        if (item.agency && !agencies.has(item.agency))
          ctx.addIssue({
            code: 'custom',
            message: 'dsb.unknownRef',
            path: [name, index, 'agency'],
            params: { id: item.agency, collection: 'agencies' },
          });
      });
    const agents = new Set(content.agents.map((agent) => agent.slug));
    content.properties.forEach((property, index) => {
      if (property.agent && !agents.has(property.agent))
        ctx.addIssue({
          code: 'custom',
          message: 'dsb.unknownRef',
          path: ['properties', index, 'agent'],
          params: { id: property.agent, collection: 'agents' },
        });
    });
    // Units go to the ERP property store too, so their ids must not collide with the listings'.
    const erpIds = new Set(content.properties.map((p) => p.property_id));
    content.projects.forEach((project, p) =>
      project.units.forEach((unit, u) => {
        if (unit.property_id === undefined) return;
        if (erpIds.has(unit.property_id))
          ctx.addIssue({
            code: 'custom',
            message: 'dsb.duplicate',
            path: ['projects', p, 'units', u, 'property_id'],
            params: { value: unit.property_id },
          });
        erpIds.add(unit.property_id);
      }),
    );
    const projects = new Set(content.projects.map((project) => project.slug));
    content.properties.forEach((property, index) => {
      if (property.project && !projects.has(property.project)) {
        ctx.addIssue({
          code: 'custom',
          message: 'dsb.unknownRef',
          path: ['properties', index, 'project'],
          params: { id: property.project, collection: 'projects' },
        });
      }
    });
  });
export type SiteContent = z.infer<typeof siteContentSchema>;
