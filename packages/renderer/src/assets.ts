import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DesignTokens, SiteConfig } from '@dsb/schema';
import { packageDirFrom, templatesRoot } from './template';

export const hash = (content: string | Uint8Array) => createHash('sha256').update(content).digest('hex').slice(0, 10);

const RADIUS: Record<DesignTokens['radius'], string> = { none: '0px', sm: '4px', md: '8px', lg: '14px', xl: '24px' };

/** :root custom properties from the template's tokens with the customer's overrides on top. */
export function tokensCss(tokens: DesignTokens, config: SiteConfig): string {
  const colors = { ...tokens.colors, ...config.brand.colors };
  const fonts = {
    en: { ...tokens.fonts.en, ...(config.brand.fonts?.en ?? {}) },
    ar: { ...tokens.fonts.ar, ...(config.brand.fonts?.ar ?? {}) },
  };
  // The schema allows letters, digits, spaces and hyphens only; anything else never reaches the <style>.
  const family = (name: string, fallback: string) => `'${name.replace(/[^A-Za-z0-9 -]/g, '')}', ${fallback}`;
  const vars = Object.entries(colors).map(([name, value]) => `--c-${name}:${value}`);
  return [
    `:root{${vars.join(';')};--radius:${RADIUS[tokens.radius]};--font-heading:${family(fonts.en.heading, 'Georgia, serif')};--font-body:${family(fonts.en.body, 'system-ui, sans-serif')}}`,
    `:root:lang(ar){--font-heading:${family(fonts.ar.heading, 'Tahoma, sans-serif')};--font-body:${family(fonts.ar.body, 'Tahoma, sans-serif')}}`,
  ].join('');
}

interface FontRegistry {
  families: Record<string, { package: string; weight?: string; weights?: number[]; files: Record<string, string> }>;
  unicodeRanges: Record<string, string>;
}

export interface FontFile {
  path: string;
  content: Buffer;
}

const fontFiles = new Map<string, FontFile>();

/** A font file with its fingerprinted name; read once per process (fonts change only with a deployment). */
function fontFile(source: string, name: string): FontFile {
  const hit = fontFiles.get(source);
  if (hit) return hit;
  const content = readFileSync(source);
  const file = { path: `assets/fonts/${name.replace('.woff2', '')}.${hash(content)}.woff2`, content };
  fontFiles.set(source, file);
  return file;
}

/** @font-face rules and the woff2 files they need, for the fonts this site uses. */
export function fonts(
  tokens: DesignTokens,
  config: SiteConfig,
  /** More families to include: those chosen for single elements, or "all" in the builder's page. */
  extra: string[] | 'all' = [],
): { css: string; files: FontFile[]; preload: Record<'en' | 'ar', string[]> } {
  const registry = JSON.parse(readFileSync(join(templatesRoot(), '_core/fonts.json'), 'utf8')) as FontRegistry;
  const chosen = {
    en: { ...tokens.fonts.en, ...(config.brand.fonts?.en ?? {}) },
    ar: { ...tokens.fonts.ar, ...(config.brand.fonts?.ar ?? {}) },
  };
  const languages = config.site.languages.enabled;
  const wanted = new Map<string, Set<string>>();
  for (const lang of languages) {
    for (const name of [chosen[lang].heading, chosen[lang].body]) {
      const subsets = wanted.get(name) ?? new Set<string>();
      subsets.add('latin');
      if (lang === 'ar') subsets.add('arabic');
      wanted.set(name, subsets);
    }
  }
  for (const name of extra === 'all' ? Object.keys(registry.families) : extra) {
    const subsets = wanted.get(name) ?? new Set<string>();
    subsets.add('latin');
    if (languages.includes('ar')) subsets.add('arabic');
    wanted.set(name, subsets);
  }
  const rules: string[] = [];
  const files = new Map<string, FontFile>();
  for (const [name, subsets] of wanted) {
    const family = registry.families[name];
    if (!family) continue; // Not self-hosted: falls back to the system font stack.
    const dir = join(packageDirFrom(templatesRoot(), family.package), 'files');
    for (const subset of subsets) {
      const pattern = family.files[subset];
      if (!pattern) continue;
      const weights = family.weights ? family.weights.map(String) : [family.weight ?? '400'];
      for (const weight of weights) {
        const file = pattern.replace('{weight}', weight);
        const { path, content } = fontFile(join(dir, file), file);
        files.set(path, { path, content });
        rules.push(
          `@font-face{font-family:'${name}';font-style:normal;font-display:swap;font-weight:${weight};src:url(/${path}) format('woff2');unicode-range:${registry.unicodeRanges[subset]}}`,
        );
      }
    }
  }
  const fileFor = (name: string, subset: string) =>
    [...files.keys()].find((p) =>
      p.includes(`/${registry.families[name]?.files[subset]?.split('-{weight}')[0]?.replace('.woff2', '') ?? '§'}`),
    );
  const preload = {
    en: [fileFor(chosen.en.heading, 'latin')].filter((p): p is string => Boolean(p)).map((p) => `/${p}`),
    ar: [fileFor(chosen.ar.heading, 'arabic')].filter((p): p is string => Boolean(p)).map((p) => `/${p}`),
  };
  return { css: rules.join('\n'), files: [...files.values()], preload };
}

/** Strips comments and collapses whitespace; enough for hand-written CSS without a build tool. */
export function compactCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

let fontSources: Map<string, string> | null = null;

/** One font file by its fingerprinted path, without rendering a site; undefined when there is none. */
export function fontByPath(path: string): FontFile | undefined {
  const [, name] = /^assets\/fonts\/([\w-]+)\.[0-9a-f]{10}\.woff2$/.exec(path) ?? [];
  if (!name) return undefined;
  if (!fontSources) {
    const registry = JSON.parse(readFileSync(join(templatesRoot(), '_core/fonts.json'), 'utf8')) as FontRegistry;
    fontSources = new Map();
    for (const family of Object.values(registry.families)) {
      const dir = join(packageDirFrom(templatesRoot(), family.package), 'files');
      const weights = family.weights ? family.weights.map(String) : [family.weight ?? '400'];
      for (const pattern of Object.values(family.files))
        for (const weight of weights) {
          const file = pattern.replace('{weight}', weight);
          fontSources.set(file.replace('.woff2', ''), join(dir, file));
        }
    }
  }
  const source = fontSources.get(name);
  if (!source || !existsSync(source)) return undefined;
  const file = fontFile(source, `${name}.woff2`);
  return file.path === path ? file : undefined;
}

let runtimeCache: string | null = null;

/**
 * The browser runtime (dsb.js), bundled from source once per process. Where esbuild or the runtime's source is
 * not available (a deployed platform server), the bundle prebuilt by `npm run build -w @dsb/runtime` is used.
 */
export async function runtimeBundle(): Promise<string> {
  if (runtimeCache) return runtimeCache;
  const runtimeDir = join(dirname(templatesRoot()), 'runtime');
  try {
    const { build } = await import('esbuild');
    // Same options as packages/runtime/scripts/build.mjs.
    const result = await build({
      entryPoints: ['src/main.ts'],
      bundle: true,
      minify: true,
      format: 'iife',
      target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
      legalComments: 'none',
      absWorkingDir: runtimeDir,
      write: false,
    });
    runtimeCache = result.outputFiles[0]!.text;
  } catch (error) {
    const prebuilt = join(runtimeDir, 'dist', 'dsb.js');
    if (!existsSync(prebuilt)) throw error;
    runtimeCache = readFileSync(prebuilt, 'utf8');
  }
  return runtimeCache;
}

/** Names of the self-hosted font families a person can choose from. */
export function fontFamilies(): string[] {
  const registry = JSON.parse(readFileSync(join(templatesRoot(), '_core/fonts.json'), 'utf8')) as FontRegistry;
  return Object.keys(registry.families);
}
