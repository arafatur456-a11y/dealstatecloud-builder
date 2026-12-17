import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { jsonSchemas } from '../src/json-schema';
import { rawManifest, sample } from './helpers';

const dir = join(import.meta.dirname, '..', 'json-schema');
const committed = (name: string) => JSON.parse(readFileSync(join(dir, `${name}.schema.json`), 'utf8'));

describe('generated JSON Schema', () => {
  const schemas = jsonSchemas();

  it('is up to date (run: npm run generate -w @dsb/schema)', () => {
    for (const [name, schema] of Object.entries(schemas)) expect(committed(name), name).toEqual(schema);
  });

  it('accepts the samples and fixtures', () => {
    const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
    const compiled = new Map<string, ReturnType<typeof ajv.compile>>();
    const check = (name: string, data: unknown) => {
      if (!compiled.has(name)) compiled.set(name, ajv.compile(committed(name)));
      const validate = compiled.get(name)!;
      expect(validate(data), `${name}: ${JSON.stringify(validate.errors)}`).toBe(true);
    };
    for (const kind of ['developer', 'agent'] as const) {
      check('site-config', sample(kind).config);
      check('site-content', sample(kind).content);
      check('template-manifest', rawManifest(kind));
    }
  });

  it('rejects what the zod schema rejects structurally', () => {
    const ajv = new Ajv2020({ strict: false, validateFormats: false });
    const validate = ajv.compile(committed('site-config'));
    const config = sample('developer').config;
    config.site.id = 'Not Valid';
    expect(validate(config)).toBe(false);
  });
});
