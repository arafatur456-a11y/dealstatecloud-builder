import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseSiteContent, validateSite, type SiteConfig, type SiteContent } from '@dsb/schema';
import { loadTemplate, renderSite, templatesRoot } from '../src/index';

/** Agent profile pages (the "agent" page key) on Copper's demo: one page per agent at /<lang>/agents/<slug>/. */
const demoDir = join(templatesRoot(), 'agent-copper', 'demo');
let config: SiteConfig;
let content: SiteContent;
const html = new Map<string, string>();

beforeAll(async () => {
  const template = loadTemplate('agent-copper');
  const checked = validateSite(
    JSON.parse(readFileSync(join(demoDir, 'site.json'), 'utf8')),
    template.manifest,
    'draft',
  );
  if (!checked.ok) throw new Error(JSON.stringify(checked.problems));
  ({ config, content } = checked.value);
  const result = await renderSite({ ...checked.value, template, mediaRoot: demoDir, year: 2026 });
  for (const f of result.files) if (f.path.endsWith('.html')) html.set(f.path, String(f.content));
}, 60_000);

const page = (path: string) => {
  const text = html.get(path);
  if (!text) throw new Error(`no page ${path}`);
  return text;
};

describe('agent profile pages', () => {
  it('renders one page per agent and language', () => {
    expect(content.agents.map((a) => a.slug)).toEqual([
      'faisal-al-otaibi',
      'reem-al-harbi',
      'omar-bakr',
      'noura-al-dossary',
    ]);
    for (const agent of content.agents)
      for (const lang of ['en', 'ar']) expect(html.has(`${lang}/agents/${agent.slug}/index.html`)).toBe(true);
  });

  it('links each team row to its agent, and keeps the team CTA a general enquiry', () => {
    const team = page('en/agents/index.html');
    for (const agent of content.agents) expect(team).toContain(`href="/en/agents/${agent.slug}/"`);
    expect(team).toMatch(/href="\/en\/contact\/"[^>]*>\s*Talk to an adviser/);
    expect(page('ar/agents/index.html')).toContain('href="/ar/agents/reem-al-harbi/"');
  });

  it('shows name, role, licence, region, languages and contacts, with the name isolated', () => {
    const en = page('en/agents/faisal-al-otaibi/index.html');
    expect(en).toContain('<bdi>Faisal Al-Otaibi</bdi>');
    expect(en).toContain('Managing partner');
    expect(en).toContain('FAL licence 1100000101');
    expect(en).toContain('href="tel:+966500000001"');
    expect(en).toContain('href="mailto:faisal@agency.example"');
    expect(en).toContain(`href="https://wa.me/966500000001?text=`);
    expect(en).toContain('<title>Faisal Al-Otaibi | ');
    const ar = page('ar/agents/faisal-al-otaibi/index.html');
    expect(ar).toContain('<bdi>فيصل العتيبي</bdi>');
    expect(ar).toContain('رخصة فال 1100000101');
  });

  it('counts active listings, closed volume, years and reply time in tabular figures', () => {
    const en = page('en/agents/faisal-al-otaibi/index.html');
    const stats = en.slice(en.indexOf('cp-agent__stats'));
    // Faisal has three listings, one of them sold: two are active.
    expect(stats).toMatch(/<dd><bdi>2<\/bdi><\/dd>/);
    expect(stats).toContain('SAR 412M');
    expect(stats).toContain('<bdi>16</bdi>');
    expect(stats).toContain('30 minutes');
    // Arabic plural forms: 15 is "few"/"many" territory, 45 too; both read as minutes.
    expect(page('ar/agents/reem-al-harbi/index.html')).toContain('15 دقيقة');
    expect(page('ar/agents/noura-al-dossary/index.html')).toContain('45 دقيقة');
  });

  it('lists only the agent’s active listings, each linking to its page', () => {
    const omar = page('en/agents/omar-bakr/index.html');
    const own = content.properties.filter((p) => p.agent === 'omar-bakr' && p.status === 'available');
    expect(own.length).toBeGreaterThan(0);
    for (const p of own) expect(omar).toContain(`href="/en/properties/${p.slug}/"`);
    expect(page('en/agents/faisal-al-otaibi/index.html')).not.toContain('href="/en/properties/villa-hittin-sold/"');
  });

  it('links neighbourhood cards to the listings there', () => {
    const noura = page('en/agents/noura-al-dossary/index.html');
    expect(noura).toContain('href="/en/properties/?q=Corniche"');
    expect(page('ar/agents/omar-bakr/index.html')).toContain(
      `href="/ar/properties/?q=${encodeURIComponent('أبحر الشمالية')}"`,
    );
  });

  it('sends the agent with the lead from their contact form', () => {
    const reem = page('en/agents/reem-al-harbi/index.html');
    expect(reem).toMatch(/<input type="hidden" name="agent" value="reem-al-harbi">/);
    expect(reem).toContain('data-dsb-form="agent"');
  });

  it('describes the agent in JSON-LD and marks Agents as the current menu page', () => {
    const en = page('en/agents/omar-bakr/index.html');
    const ld = JSON.parse(en.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]!) as Record<
      string,
      unknown
    >;
    expect(ld).toMatchObject({ '@type': 'RealEstateAgent', name: 'Omar Bakr', telephone: '+966500000003' });
    expect(en).toMatch(/<a[^>]*href="\/en\/agents\/"[^>]*aria-current="page"/);
  });
});

describe('agents in the content schema', () => {
  it('needs a listing’s agent to exist and agent addresses to be unique', () => {
    const broken = structuredClone(content);
    broken.properties[0]!.agent = 'nobody';
    broken.agents.push(structuredClone(broken.agents[0]!));
    const problems = parseSiteContent(broken).problems.map((p) => `${p.path} ${p.code}`);
    expect(problems).toContain('content.properties.0.agent dsb.unknownRef');
    expect(problems.some((p) => p.startsWith('content.agents.4.slug'))).toBe(true);
  });

  it('checks licence, phone and reply time', () => {
    const broken = structuredClone(content);
    broken.agents[0]!.fal = '123';
    broken.agents[0]!.phone = '0500000000';
    broken.agents[0]!.response_minutes = 0;
    const paths = parseSiteContent(broken).problems.map((p) => p.path);
    expect(paths).toEqual(
      expect.arrayContaining(['content.agents.0.fal', 'content.agents.0.phone', 'content.agents.0.response_minutes']),
    );
  });

  it('defaults to no agents', () => {
    const { agents: _none, ...rest } = structuredClone(content);
    for (const p of rest.properties) delete p.agent;
    const parsed = parseSiteContent(rest);
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.value.agents).toEqual([]);
  });

  it('keeps the demo config on the agent page sections', () => {
    expect(config.pages.agent?.sections.map((s) => s.type)).toEqual([
      'cp-agent-profile',
      'cp-agent-listings',
      'cp-agent-areas',
      'cp-agent-contact',
    ]);
  });
});
