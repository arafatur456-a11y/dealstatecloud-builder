'use client';
/** One agent: their profile page (/agents/<slug>/), with the listings that name them. */
import type { Agent, Property } from '@dsb/schema';
import type { CT } from '../../../lib/content-i18n';
import { agentFields } from '../../../lib/content-model';
import { ItemFields } from './widgets';

export function AgentEditor({
  agent,
  properties,
  onChange,
  ct,
  lang,
}: {
  agent: Agent;
  properties: readonly Property[];
  onChange: (next: Agent) => void;
  ct: CT;
  lang: 'en' | 'ar';
}) {
  const own = properties.filter((p) => p.agent === agent.slug);
  return (
    <div className="grid gap-5">
      <ItemFields item={agent} fields={agentFields} onChange={onChange} />
      <div className="grid gap-1.5" data-agent-listings={own.length}>
        <h3 className="text-sm font-semibold">{ct('agent.listings', { n: own.length })}</h3>
        {own.length ? (
          <ul className="grid gap-1 text-sm text-muted">
            {own.map((p) => (
              <li key={p.property_id}>
                {p.title[lang] || p.slug} <span className="text-xs">({p.status})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{ct('agent.noListings')}</p>
        )}
      </div>
    </div>
  );
}
