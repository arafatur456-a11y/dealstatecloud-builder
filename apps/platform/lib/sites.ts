/** Sites: creation from the onboarding answers, owner-scoped reads, media. */
import { randomBytes } from 'node:crypto';
import { and, desc, eq, like, sql } from 'drizzle-orm';
import { z } from 'zod';
import { validateSite, type Problem, type SiteConfig, type SiteContent } from '@dsb/schema';
import { encryptSecret, randomId } from './crypto';
import { isDuplicate } from './db/errors';
import type { Db } from './db/index';
import { siteMedia, sites } from './db/schema';
import { drawnLogos } from './logo';
import { normalizePhone } from './phone';
import { templateManifest } from './builder';
import { assignUnitIds, erpRecords } from './erp-records';
import { enqueue } from './erp-sync';
import { listTemplates, starterBundle, type StarterJson } from './templates';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'tooLong')
    .optional()
    .transform((v) => v || undefined);
const phone = z.string('required').transform((value, ctx) => {
  const normalized = normalizePhone(value);
  if (!normalized) ctx.addIssue({ code: 'custom', message: 'phone' });
  return normalized ?? '';
});

/** What the onboarding wizard asks (category → design → brand → contact). */
export const onboardingSchema = z.object({
  category: z.enum(['developer', 'agent'], 'required'),
  templateId: z.string('required').regex(/^[a-z0-9-]+$/, 'required'),
  nameEn: z.string('required').trim().min(2, 'required').max(80, 'tooLong'),
  nameAr: z.string('required').trim().min(2, 'required').max(80, 'tooLong'),
  taglineEn: optionalText(160),
  taglineAr: optionalText(160),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'color')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  defaultLang: z.enum(['ar', 'en']).default('ar'),
  phone,
  whatsapp: z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value?.trim()) return undefined;
      const normalized = normalizePhone(value);
      if (!normalized) ctx.addIssue({ code: 'custom', message: 'phone' });
      return normalized ?? undefined;
    }),
  email: z.string('email').trim().toLowerCase().pipe(z.email('email')),
  addressEn: optionalText(200),
  addressAr: optionalText(200),
  fal: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'tenDigits')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  cr: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'tenDigits')
    .optional()
    .or(z.literal('').transform(() => undefined)),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

/** The ERP's site id rule: ^[a-z0-9][a-z0-9-]{0,31}$ */
export function erpIdFrom(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 26)
    .replace(/-+$/g, '');
  return /^[a-z0-9]/.test(slug) ? slug : 'site';
}

async function uniqueErpId(db: Db, base: string): Promise<string> {
  const taken = new Set(
    (
      await db
        .select({ id: sites.erpSiteId })
        .from(sites)
        .where(like(sites.erpSiteId, `${base}%`))
    ).map((r) => r.id),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n += 1) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  return `${base}-${randomBytes(3).toString('hex')}`;
}

/** 48 characters from [A-Za-z0-9], like livix-saas and @dsb/bridge's newSecret(). */
export function newErpSecret(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let secret = '';
  while (secret.length < 48)
    for (const byte of randomBytes(64)) if (byte < 248 && secret.length < 48) secret += alphabet[byte % 62];
  return secret;
}

/**
 * Replaces the demo brand's name everywhere in the starter text with the customer's. Whole words only:
 * the Arabic demo name "دار …" must not rewrite "مدار" inside another word.
 */
export function rename(value: unknown, pairs: [string, string][]): unknown {
  const patterns = pairs
    .filter(([from]) => from.trim())
    .map(([from, to]) => {
      const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return [new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])`, 'gu'), to] as const;
    });
  const walk = (item: unknown): unknown => {
    if (typeof item === 'string') return patterns.reduce((text, [re, to]) => text.replace(re, () => to), item);
    if (Array.isArray(item)) return item.map(walk);
    if (item && typeof item === 'object')
      return Object.fromEntries(Object.entries(item).map(([key, child]) => [key, walk(child)]));
    return item;
  };
  return walk(value);
}

/** Characters a page title may have (packages/schema seo). */
const SEO_TITLE = 70;

/** Page titles a long company name made longer than allowed end after their last whole word that fits. */
export function fitTitles<T extends { seo?: unknown; pages?: unknown }>(config: T): T {
  type Seo = { title?: Record<string, string> } | undefined;
  const pages = Object.values((config.pages ?? {}) as Record<string, { seo?: Seo } | undefined>);
  for (const seo of [config.seo as Seo, ...pages.map((page) => page?.seo)])
    for (const [lang, title] of Object.entries(seo?.title ?? {}))
      if (title.length > SEO_TITLE)
        seo!.title![lang] = title
          .slice(0, SEO_TITLE + 1)
          .replace(/\s+\S*$/, '')
          .slice(0, SEO_TITLE)
          .replace(/[\s|·,–—-]+$/, '');
  return config;
}

export interface BuiltSite {
  config: SiteConfig;
  content: SiteContent;
  media: { path: string; mime: string; bytes: Buffer }[];
}

/** The site a new customer starts with: the design's demo with their brand, contact and licences. */
export function buildStarterSite(
  input: OnboardingInput,
  erpId: string,
): { ok: true; site: BuiltSite } | { ok: false; problems: Problem[] } {
  const template = listTemplates().find((t) => t.id === input.templateId && t.category === input.category);
  if (!template) throw new Error(`no ${input.category} design ${input.templateId}`);
  const starter = starterBundle(template.id);
  const demoName = starter.config.brand.name as { en: string; ar: string };
  // Longest first, so "Aurum Developments" is replaced before "Aurum".
  const pairs: [string, string][] = [
    [demoName.en, input.nameEn],
    [demoName.ar, input.nameAr],
    [demoName.en.split(' ')[0]!, input.nameEn],
    [demoName.ar.split(' ')[0]!, input.nameAr],
  ];
  const config = rename(structuredClone(starter.config), pairs) as StarterJson;
  const content = rename(structuredClone(starter.content), pairs) as StarterJson;

  const colors: Record<string, string> = {
    ...template.colors,
    ...(input.primaryColor ? { primary: input.primaryColor } : {}),
  };
  config.site = {
    ...config.site,
    id: erpId,
    category: input.category,
    template: { id: template.id, version: template.version },
    languages: { ...config.site.languages, default: input.defaultLang },
    domain: null,
  };
  config.brand = {
    ...config.brand,
    name: { en: input.nameEn, ar: input.nameAr },
    tagline:
      input.taglineEn || input.taglineAr
        ? { en: input.taglineEn ?? '', ar: input.taglineAr ?? '' }
        : config.brand.tagline,
    logo: { light: 'media/brand/logo-light.svg', dark: 'media/brand/logo-dark.svg' },
    favicon: 'media/brand/favicon.svg',
    colors: input.primaryColor ? { primary: input.primaryColor } : {},
    contact: {
      phone: input.phone,
      ...(input.whatsapp ? { whatsapp: input.whatsapp } : {}),
      email: input.email,
      ...(input.addressEn || input.addressAr
        ? { address: { en: input.addressEn ?? '', ar: input.addressAr ?? '' } }
        : {}),
      social: {},
    },
    licenses: { ...(input.fal ? { fal: input.fal } : {}), ...(input.cr ? { cr: input.cr } : {}) },
  };
  delete config.brand.profile;
  const tagline = config.brand.tagline as { en: string; ar: string } | undefined;
  config.seo = {
    ...config.seo,
    title: {
      en: tagline?.en ? `${input.nameEn} | ${tagline.en}` : input.nameEn,
      ar: tagline?.ar ? `${input.nameAr} | ${tagline.ar}` : input.nameAr,
    },
  };
  fitTitles(config);

  const checked = validateSite({ config, content }, null, 'draft');
  if (!checked.ok) return { ok: false, problems: checked.problems };
  const logoName = input.defaultLang === 'ar' ? input.nameAr : input.nameEn;
  return {
    ok: true,
    site: {
      config: checked.value.config,
      // Units get their ERP ids now, so the starter's listings can be sent as they are.
      content: assignUnitIds(checked.value.content),
      media: drawnLogos(logoName, colors),
    },
  };
}

export async function createSite(
  db: Db,
  ownerId: number,
  input: OnboardingInput,
): Promise<{ ok: true; id: string } | { ok: false; problems: Problem[] }> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await insertSite(db, ownerId, input);
    } catch (error) {
      // Another site of the same name took the ERP id between looking and saving: the next one is free.
      if (attempt >= 10 || !isDuplicate(error, 'sites_erp_site_id')) throw error;
    }
  }
}

async function insertSite(db: Db, ownerId: number, input: OnboardingInput): ReturnType<typeof createSite> {
  const erpId = await uniqueErpId(db, erpIdFrom(input.nameEn));
  const built = buildStarterSite(input, erpId);
  if (!built.ok) return built;
  const id = randomId();
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(sites).values({
      id,
      ownerId,
      erpSiteId: erpId,
      name: input.nameEn,
      category: input.category,
      templateId: input.templateId,
      config: built.site.config,
      content: built.site.content,
      siteUid: crypto.randomUUID(),
      secretEnc: encryptSecret(newErpSecret()),
      domain: null,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    });
    for (const file of built.site.media) await tx.insert(siteMedia).values({ siteId: id, ...file, createdAt: now });
    // The ERP receives every listing once the site connects; until then they wait in the outbox.
    const records = erpRecords(built.site.config, built.site.content, templateManifest(input.templateId).pages);
    await enqueue(
      tx,
      id,
      [...records].map(([erpId, record]) => ({ id: erpId, action: 'upsert' as const, record })),
    );
  });
  return { ok: true, id };
}

export type SiteRow = typeof sites.$inferSelect;

/** The owner's sites for "My sites", without their pages and content (often a few hundred KB each). */
export async function listSites(db: Db, ownerId: number) {
  return db
    .select({
      id: sites.id,
      erpSiteId: sites.erpSiteId,
      name: sites.name,
      category: sites.category,
      templateId: sites.templateId,
      status: sites.status,
      domain: sites.domain,
      connection: sites.connection,
      publishedAt: sites.publishedAt,
      nameEn: sql<string>`JSON_UNQUOTE(JSON_EXTRACT(${sites.config}, '$.brand.name.en'))`,
      nameAr: sql<string>`JSON_UNQUOTE(JSON_EXTRACT(${sites.config}, '$.brand.name.ar'))`,
      listings: sql<number>`COALESCE(JSON_LENGTH(${sites.content}, '$.properties'), 0)`.mapWith(Number),
      updatedAt: sites.updatedAt,
    })
    .from(sites)
    .where(eq(sites.ownerId, ownerId))
    .orderBy(desc(sites.updatedAt));
}

/** A site only if it belongs to this owner (preview, builder). */
export async function siteForOwner(db: Db, id: string, ownerId: number): Promise<SiteRow | null> {
  if (!/^[A-Za-z0-9_-]{8,24}$/.test(id)) return null;
  const [row] = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, id), eq(sites.ownerId, ownerId)))
    .limit(1);
  return row ?? null;
}

export async function siteMediaFiles(db: Db, siteId: string): Promise<Map<string, Buffer>> {
  const rows = await db
    .select({ path: siteMedia.path, bytes: siteMedia.bytes })
    .from(siteMedia)
    .where(eq(siteMedia.siteId, siteId));
  return new Map(rows.map((r) => [r.path, Buffer.from(r.bytes)]));
}

export async function deleteSite(db: Db, id: string, ownerId: number): Promise<boolean> {
  const [result] = (await db.delete(sites).where(and(eq(sites.id, id), eq(sites.ownerId, ownerId)))) as unknown as [
    { affectedRows: number },
  ];
  return result.affectedRows > 0;
}
