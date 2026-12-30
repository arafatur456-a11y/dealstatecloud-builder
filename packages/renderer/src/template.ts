import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import type { BuilderBlocks } from './builder-blocks';
import { templateManifestSchema, type TemplateManifest } from '@dsb/schema';

/**
 * A design loaded from packages/templates/<id>, together with the shared _core it builds on.
 * A design's partials/ override core partials of the same name (header, footer, …); core partials
 * stay reachable as core/<name>.
 */
export interface LoadedTemplate {
  dir: string;
  manifest: TemplateManifest;
  /** Section type → Mustache source */
  sections: Record<string, string>;
  /** Partial name → Mustache source ("header", "core/header", …) */
  partials: Record<string, string>;
  /** Core CSS then design CSS, in order */
  css: string[];
  /** UI strings: core strings with the design's merged over them */
  strings: Record<'en' | 'ar', Record<string, string>>;
  /** The visual builder's extra widgets, when loaded with loadBuilderTemplate (builder-blocks.ts). */
  blocks?: BuilderBlocks;
}

const require = createRequire(import.meta.url);

let rootCache: string | null = null;

/**
 * packages/templates. Found through the package, or, inside a bundled server (Next.js, Vercel functions) where
 * module paths are rewritten, by DSB_TEMPLATES_DIR or by looking up from the working folder.
 */
export function templatesRoot(): string {
  if (rootCache) return rootCache;
  const candidates: string[] = [];
  if (process.env.DSB_TEMPLATES_DIR) candidates.push(process.env.DSB_TEMPLATES_DIR);
  try {
    candidates.push(dirname(require.resolve('@dsb/templates/package.json')));
  } catch {
    // Bundled: resolved below.
  }
  for (let dir = process.cwd(); ; dir = dirname(dir)) {
    candidates.push(join(dir, 'packages', 'templates'), join(dir, 'node_modules', '@dsb', 'templates'));
    if (dirname(dir) === dir) break;
  }
  const found = candidates.find((dir) => existsSync(join(dir, '_core', 'fonts.json')));
  if (!found) throw new TemplateError('packages/templates not found (set DSB_TEMPLATES_DIR)');
  rootCache = found;
  return found;
}

/** A dependency's folder (e.g. a font package), looked up from packages/templates like Node does. */
export function packageDirFrom(start: string, name: string): string {
  for (let dir = start; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    if (dirname(dir) === dir) throw new TemplateError(`${name} is not installed`);
  }
}

function readMustacheDir(dir: string): Record<string, string> {
  if (!existsSync(dir)) return {};
  return Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith('.mustache'))
      .map((file) => [basename(file, '.mustache'), readFileSync(join(dir, file), 'utf8')]),
  );
}

function readStrings(file: string): Record<'en' | 'ar', Record<string, string>> {
  if (!existsSync(file)) return { en: {}, ar: {} };
  const data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string>>;
  return { en: data.en ?? {}, ar: data.ar ?? {} };
}

export class TemplateError extends Error {}

/**
 * Shared sections a design "uses": _core/sections/<type>.json (definition), <type>.mustache (markup) and an
 * optional <type>.css. A definition lists every page the section can go on; only the design's pages are kept.
 */
function coreSections(dir: string, types: string[], pages: string[], id: string) {
  const defs: { type: string; pages: string[] }[] = [];
  const markup: Record<string, string> = {};
  // Helpers every shared section relies on (cards, chips, head rows), then each section's own rules.
  const css: string[] = types.length ? [join(dir, '_shared.css')] : [];
  for (const type of types) {
    const file = join(dir, `${type}.json`);
    if (!/^[a-z0-9-]+$/.test(type) || !existsSync(file)) {
      throw new TemplateError(`Template "${id}" uses unknown shared section "${type}"`);
    }
    const def = JSON.parse(readFileSync(file, 'utf8')) as { type: string; pages: string[] };
    def.pages = def.pages.filter((page) => pages.includes(page));
    if (!def.pages.length) throw new TemplateError(`Shared section "${type}" fits none of "${id}"'s pages`);
    defs.push(def);
    const source = join(dir, `${type}.mustache`);
    if (existsSync(source)) markup[type] = readFileSync(source, 'utf8');
    css.push(join(dir, `${type}.css`));
  }
  return { defs, markup, css };
}

export function loadTemplate(id: string, root = templatesRoot()): LoadedTemplate {
  if (!/^[a-z0-9-]+$/.test(id) || id.startsWith('_')) throw new TemplateError(`Invalid template id "${id}"`);
  // Read at run time; a deployed platform ships these files through next.config's outputFileTracingIncludes.
  const dir = join(/*turbopackIgnore: true*/ root, id);
  const coreDir = join(/*turbopackIgnore: true*/ root, '_core');
  const manifestFile = join(dir, 'manifest.json');
  if (!existsSync(manifestFile)) throw new TemplateError(`Template "${id}" not found in ${root}`);
  const raw = JSON.parse(readFileSync(manifestFile, 'utf8')) as {
    pages?: string[];
    use?: string[];
    sections?: { type: string }[];
  };
  const coreSectionsDir = join(/*turbopackIgnore: true*/ root, '_core', 'sections');
  const shared = coreSections(coreSectionsDir, raw.use ?? [], raw.pages ?? [], id);
  const ownTypes = new Set((raw.sections ?? []).map((section) => section.type));
  raw.sections = [...shared.defs.filter((def) => !ownTypes.has(def.type)), ...(raw.sections ?? [])];
  const parsed = templateManifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new TemplateError(`Template "${id}" manifest is invalid: ${JSON.stringify(parsed.error.issues.slice(0, 5))}`);
  }
  const manifest = parsed.data;
  if (manifest.id !== id) throw new TemplateError(`Template folder "${id}" holds manifest "${manifest.id}"`);

  const sections = { ...shared.markup, ...readMustacheDir(join(dir, 'sections')) };
  const missing = manifest.sections.map((s) => s.type).filter((type) => !(type in sections));
  if (missing.length) throw new TemplateError(`Template "${id}" has no markup for sections: ${missing.join(', ')}`);

  const core = readMustacheDir(join(coreDir, 'partials'));
  const own = readMustacheDir(join(dir, 'partials'));
  const partials: Record<string, string> = {
    ...core,
    ...Object.fromEntries(Object.entries(core).map(([name, source]) => [`core/${name}`, source])),
    ...own,
  };

  const coreStrings = readStrings(join(coreDir, 'i18n.json'));
  const ownStrings = readStrings(join(dir, 'i18n.json'));
  const css = [
    join(coreDir, 'css/base.css'),
    join(coreDir, 'css/components.css'),
    ...shared.css,
    join(dir, 'styles.css'),
  ]
    .filter(existsSync)
    .map((file) => readFileSync(file, 'utf8'));

  return {
    dir,
    manifest,
    sections,
    partials,
    css,
    strings: { en: { ...coreStrings.en, ...ownStrings.en }, ar: { ...coreStrings.ar, ...ownStrings.ar } },
  };
}
