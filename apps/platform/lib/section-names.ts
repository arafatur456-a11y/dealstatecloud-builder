/** Everyday names for a design's sections in the builder; the designs themselves name them for designers. */
import type { TemplateManifest } from '@dsb/schema';

/** Headers of inner pages keep their own names; every other hero is the banner a page opens with. */
const HERO = /(^|-)hero(-|$)/;
const INNER = new Set(['page-hero', 'project-hero', 'he-contact-hero', 'he-project-hero', 'dsb-property-hero']);
const COVERS = new Set(['meridian-cover', 'cd-door']);

export function plainNames(manifest: TemplateManifest): TemplateManifest {
  return {
    ...manifest,
    sections: manifest.sections.map((def) => ({
      ...def,
      label:
        COVERS.has(def.type) || (HERO.test(def.type) && !INNER.has(def.type))
          ? { en: 'Hero banner', ar: 'الواجهة الرئيسية' }
          : { en: def.label.en.replace(/ \(signature\)$/, ''), ar: def.label.ar.replace(/ \(حصري\)$/, '') },
    })),
  };
}
