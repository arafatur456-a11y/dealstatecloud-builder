import { itemPagePath } from '../../../../../lib/content-model';
import { loadDash } from '../../../../../lib/dashboard/load';
import {
  addedOn,
  cityOptions,
  FILTER_KEYS,
  filterProperties,
  nameIn,
  names,
  pick,
  statusKey,
  typeKey,
  type PropertyFilter,
} from '../../../../../lib/dashboard/model';
import { PropertyTable, type Row } from '../../../../components/dashboard/property-table';

const PER_PAGE = 25;

export default async function PropertiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { siteId } = await params;
  const query = await searchParams;
  const { site, config, content, manifest, lang } = await loadDash(siteId);
  const filter: PropertyFilter = {};
  for (const key of FILTER_KEYS)
    if (typeof query[key] === 'string' && query[key]) filter[key] = query[key].slice(0, 100);
  const since = site.createdAt.toISOString();
  const found = filterProperties(content.properties, filter, since);
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(query.page)) || 1));
  const known = names(content.taxonomies);
  const labels = content.taxonomies?.labels ?? [];
  const agents = new Map(content.agents.map((a) => [a.slug, pick(a.name, lang)]));
  const options = (list: { key: string; label: { en: string; ar: string } }[]) =>
    list.map(({ key, label }) => ({ value: key, label: pick(label, lang) || key }));
  const { enabled, default: main } = config.site.languages;

  const rows = found.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((p): Row => ({
    id: p.property_id,
    title: pick(p.title, lang) || p.slug,
    place: [pick(p.district, lang), pick(p.city, lang)].filter(Boolean).join(lang === 'ar' ? '، ' : ', '),
    type: nameIn(known.types, typeKey(p), lang),
    status: nameIn(known.statuses, statusKey(p), lang),
    statusKey: statusKey(p),
    open: p.status === 'available',
    purpose: nameIn(known.purposes, p.purpose, lang),
    price: p.price_sar,
    period: p.rent_period,
    featured: p.featured,
    labels: (p.labels ?? []).map((key) => nameIn(labels, key, lang)),
    agent: p.agent ? (agents.get(p.agent) ?? p.agent) : '',
    photo: p.gallery[0] ?? null,
    added: addedOn(p, since),
    previewPath: itemPagePath(manifest.pages, { kind: 'property', slug: p.slug, project: p.project }),
  }));
  return (
    <PropertyTable
      key={`${filter.q ?? ''}|${filter.id ?? ''}`}
      rows={rows}
      matches={found.map((p) => p.property_id)}
      total={content.properties.length}
      page={page}
      pages={pages}
      filter={filter}
      options={{
        cities: cityOptions(content, lang),
        types: options(known.types),
        statuses: options(known.statuses),
        purposes: options(known.purposes),
        labels: options(labels),
        agents: [...agents].map(([value, label]) => ({ value, label })),
      }}
      previewLang={enabled.includes(lang) ? lang : main}
      hasPages={manifest.pages.includes('property')}
      projects={manifest.pages.includes('project')}
    />
  );
}
