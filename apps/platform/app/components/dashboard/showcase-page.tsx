import { Showcase } from './showcase';
import { builderT, type BuilderKey } from '../../../lib/builder-i18n';
import { loadDash } from '../../../lib/dashboard/load';
import { showcases, showcaseSection, type Showcase as What } from '../../../lib/dashboard/model';

/** The page of reviews or of partners. */
export async function ShowcasePage({ siteId, what }: { siteId: string; what: What }) {
  const { site, config, content, manifest, lang } = await loadDash(siteId);
  const t = builderT(lang);
  const places = showcases(config, manifest, what);
  const addType = showcaseSection(manifest, what);
  const types = new Set([...places.map((p) => p.type), addType]);
  return (
    <Showcase
      what={what}
      config={config}
      content={content}
      revision={site.revision}
      places={places.map((p) => ({ ...p, pageName: t(`page.${p.page}` as BuilderKey) }))}
      sections={manifest.sections.filter((s) => types.has(s.type))}
      addType={addType}
    />
  );
}
