/** A design's demo site, public at /templates/<id>/demo/: the gallery's live preview. */
import 'server-only';
import { loadTemplate } from '@dsb/renderer';
import { validateSite } from '@dsb/schema';
import { renderPreview } from './preview';
import { starterBundle } from './templates';

export const demoBase = (templateId: string) => `/templates/${templateId}/demo`;

/** Rendered once per server instance: the demo changes only with a deployment. */
const STARTED = new Date(0);

export function renderDemo(templateId: string): Promise<Map<string, Buffer>> {
  // Validation fills in the schema's defaults, as for every saved site.
  const checked = validateSite(starterBundle(templateId), loadTemplate(templateId).manifest, 'draft');
  if (!checked.ok) throw new Error(`demo of ${templateId} is not a valid site`);
  const { config, content } = checked.value;
  return renderPreview({
    id: `demo-${templateId}`,
    templateId,
    config,
    content,
    updatedAt: STARTED,
    media: async () => new Map(),
    base: demoBase(templateId),
  });
}
