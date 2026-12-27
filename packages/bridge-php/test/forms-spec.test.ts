import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSiteContent, type SiteConfig } from '@dsb/schema';
import { bridgeFormsSpec } from '../src/index';

const demo = (id: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, '../../templates', id, 'demo', 'site.json'), 'utf8')) as {
    config: SiteConfig;
    content: unknown;
  };

describe('bridge forms spec', () => {
  it('names the agents a lead can carry (agent profile pages), in both languages', () => {
    const site = demo('agent-copper');
    const parsed = parseSiteContent(site.content);
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
    const spec = bridgeFormsSpec(site.config, parsed.value);
    expect(spec.catalog.agents['reem-al-harbi']).toEqual({ en: 'Reem Al-Harbi', ar: 'ريم الحربي' });
    expect(Object.keys(spec.catalog.agents)).toHaveLength(4);
    expect(spec.forms.agent).toMatchObject({ purpose: 'viewing', erp: { tag: 'agent-profile' } });
  });

  it('has an empty agent catalog for a site without agents', () => {
    const site = demo('dev-skyline');
    const parsed = parseSiteContent(site.content);
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
    expect(bridgeFormsSpec(site.config, parsed.value).catalog.agents).toEqual({});
  });
});
