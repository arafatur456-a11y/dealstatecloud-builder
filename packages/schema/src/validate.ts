import type { z } from 'zod';
import { siteContentSchema, type SiteContent } from './content';
import { describeIssue, problem, type Problem } from './messages';
import { sectionDataSchema } from './section-data';
import { siteConfigSchema, type SiteConfig } from './site-config';
import type { FieldDef, TemplateManifest } from './template-manifest';

/**
 * Whole-site validation: the config and content on their own, then everything that needs the template
 * manifest (sections exist and are allowed on their page, section data matches the field definitions,
 * form and ref fields point at things that exist).
 */

export type ValidationMode = 'draft' | 'publish';

export type Result<T> = { ok: true; value: T; problems: [] } | { ok: false; problems: Problem[] };

function fromZod<T>(result: z.ZodSafeParseResult<T>, basePath: PropertyKey[] = []): Result<T> {
  return result.success
    ? { ok: true, value: result.data, problems: [] }
    : { ok: false, problems: result.error.issues.map((issue) => describeIssue(issue, basePath)) };
}

export function parseSiteConfig(input: unknown): Result<SiteConfig> {
  return fromZod(siteConfigSchema.safeParse(input));
}

export function parseSiteContent(input: unknown): Result<SiteContent> {
  return fromZod(siteContentSchema.safeParse(input), ['content']);
}

export interface SiteBundleInput {
  config: unknown;
  content?: unknown;
}

export interface ValidSite {
  config: SiteConfig;
  content: SiteContent;
}

export function validateSite(
  input: SiteBundleInput,
  manifest: TemplateManifest | null,
  mode: ValidationMode = 'draft',
): Result<ValidSite> {
  const config = parseSiteConfig(input.config);
  const content = parseSiteContent(input.content ?? {});
  if (!config.ok || !content.ok) {
    return { ok: false, problems: [...(config.ok ? [] : config.problems), ...(content.ok ? [] : content.problems)] };
  }
  const site = { config: config.value, content: content.value };
  const problems = manifest ? checkAgainstTemplate(site, manifest, mode) : [];
  return problems.length ? { ok: false, problems } : { ok: true, value: site, problems: [] };
}

function checkAgainstTemplate(
  { config, content }: ValidSite,
  manifest: TemplateManifest,
  mode: ValidationMode,
): Problem[] {
  const problems: Problem[] = [];
  const { template, category, languages } = config.site;
  if (template.id !== manifest.id) {
    problems.push(
      problem('dsb.templateMismatch', ['site', 'template', 'id'], { expected: template.id, actual: manifest.id }),
    );
    return problems;
  }
  if (category !== manifest.category) problems.push(problem('dsb.categoryMismatch', ['site', 'category']));

  const sectionDefs = new Map(manifest.sections.map((section) => [section.type, section]));
  const refIds = {
    properties: new Set<string | number>(content.properties.flatMap((p) => [p.property_id, p.slug])),
    projects: new Set<string | number>(content.projects.map((p) => p.slug)),
  };

  for (const [page, value] of Object.entries(config.pages)) {
    if (!value) continue;
    if (!manifest.pages.includes(page as TemplateManifest['pages'][number])) {
      problems.push(problem('dsb.pageNotInTemplate', ['pages', page], { page }));
      continue;
    }
    const seenTypes = new Set<string>();
    value.sections.forEach((section, index) => {
      const path = ['pages', page, 'sections', index];
      const def = sectionDefs.get(section.type);
      if (!def) {
        problems.push(problem('dsb.unknownSection', [...path, 'type'], { type: section.type }));
        return;
      }
      if (!def.pages.includes(page as TemplateManifest['pages'][number])) {
        problems.push(problem('dsb.sectionNotOnPage', [...path, 'type'], { type: section.type, page }));
      }
      if (!def.repeatable && seenTypes.has(section.type)) {
        problems.push(problem('dsb.duplicate', [...path, 'type'], { value: section.type }));
      }
      seenTypes.add(section.type);
      // A disabled section is kept as a draft even when publishing.
      const sectionMode = section.enabled ? mode : 'draft';
      const parsed = sectionDataSchema(def, { languages: languages.enabled, mode: sectionMode }).safeParse(
        section.data,
      );
      if (!parsed.success) {
        problems.push(...parsed.error.issues.map((issue) => describeIssue(issue, [...path, 'data'])));
        return;
      }
      checkLinks(def.fields, parsed.data, [...path, 'data'], config, refIds, problems);
    });
  }
  return problems;
}

/** form fields must name an existing form; ref ids must exist in the content. */
function checkLinks(
  fields: Record<string, FieldDef>,
  data: Record<string, unknown>,
  path: PropertyKey[],
  config: SiteConfig,
  refIds: Record<'properties' | 'projects', Set<string | number>>,
  problems: Problem[],
): void {
  for (const [key, field] of Object.entries(fields)) {
    const value = data[key];
    if (value === undefined) continue;
    if (field.kind === 'form' && typeof value === 'string' && !(value in config.forms)) {
      problems.push(problem('dsb.unknownForm', [...path, key], { form: value }));
    }
    if (field.kind === 'ref') {
      const ids = (value as { ids?: (string | number)[] }).ids ?? [];
      ids.forEach((id, index) => {
        if (!refIds[field.collection].has(id)) {
          problems.push(problem('dsb.unknownRef', [...path, key, 'ids', index], { id, collection: field.collection }));
        }
      });
    }
    if (field.kind === 'list' && Array.isArray(value)) {
      value.forEach((item, index) =>
        checkLinks(field.item, item as Record<string, unknown>, [...path, key, index], config, refIds, problems),
      );
    }
  }
}
