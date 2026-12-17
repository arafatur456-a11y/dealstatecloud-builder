import { z } from 'zod';
import { projectSchema, propertySchema, siteContentSchema } from './content';
import { siteConfigSchema } from './site-config';
import { templateManifestSchema } from './template-manifest';

const BASE = 'https://schemas.dealstate.cloud';

/**
 * JSON Schema (draft 2020-12) for the main contracts, describing the authored ("input") shape: fields with defaults are optional.
 * Cross-field rules (refinements) are not expressible in JSON Schema; validateSite() remains the
 * authority. These files serve editor autocompletion, builder forms and non-JS consumers.
 */
export function jsonSchemas(): Record<string, Record<string, unknown>> {
  const entries = {
    'site-config': siteConfigSchema,
    'site-content': siteContentSchema,
    'template-manifest': templateManifestSchema,
    property: propertySchema,
    project: projectSchema,
  } as const;
  return Object.fromEntries(
    Object.entries(entries).map(([name, schema]) => [
      name,
      {
        $id: `${BASE}/${name}/1.json`,
        ...z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input', reused: 'ref' }),
      },
    ]),
  );
}
