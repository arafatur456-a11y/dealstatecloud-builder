import type { LeadForm, SiteContent } from '@dsb/schema';
import type { Marker } from './edit-markers';
import type { Locale } from './strings';

/** Where published forms send leads: the PHP bridge on the customer's own host (M3). */
export const LEAD_ENDPOINT = '/erp-bridge/index.php?route=lead';

/** International or Saudi local mobile numbers, digits and spaces. Strict checks happen in the bridge. */
/**
 * Browsers compile pattern="" with the v flag, where ( ) and - must be escaped inside [ ]. Arabic-Indic digits
 * are allowed: the bridge converts them.
 */
export const PHONE_PATTERN = '[0-9\u0660-\u0669\u06F0-\u06F9+ \\(\\)\\-]{8,20}';

export interface FormContext {
  /** Prefix for element ids, so the same form can appear twice on a page. */
  idPrefix: string;
  /** Project the form is shown for (project pages): its unit types fill "units.types" options. */
  project?: { slug: string; unitTypes: { id: string; label: string }[] } | null;
  content: SiteContent;
  /** Listing the form is shown for (property pages): sent with the lead as "property". */
  property?: string | null;
  /** Agent the form is shown for (agent profile pages): sent with the lead as "agent". */
  agent?: string | null;
  /** Gated brochure download revealed after a successful submit. */
  download?: string;
}

function optionsFrom(source: string | undefined, ctx: FormContext, locale: Locale) {
  const lang = locale.lang;
  switch (source) {
    case 'units.types':
      if (ctx.project) return ctx.project.unitTypes.map((t) => ({ value: t.id, label: t.label }));
      return [
        ...new Map(
          ctx.content.projects.flatMap((p) => p.unitTypes).map((t) => [t.id, { value: t.id, label: t.label[lang] }]),
        ).values(),
      ];
    case 'projects':
      return ctx.content.projects.map((p) => ({ value: p.slug, label: p.name[lang] }));
    case 'properties.types':
      return [...new Set(ctx.content.properties.map((p) => p.type))].map((type) => ({
        value: type,
        label: locale.t(`type.${type}`),
      }));
    case 'properties.cities':
      return [
        ...new Map(ctx.content.properties.map((p) => [p.city.en, { value: p.city.en, label: p.city[lang] }])).values(),
      ];
    default:
      return [];
  }
}

export function formVM(key: string, form: LeadForm, ctx: FormContext, locale: Locale, marker?: Marker) {
  const lang = locale.lang;
  // The form's own texts are fields of the site, not of the section: "@forms.contact.title".
  const mark = (path: string, text: string) => (marker ? marker(`@forms.${key}.${path}`, text) : text);
  const fields = form.fields.map((field, index) => {
    const id = `${ctx.idPrefix}-${field.name}`;
    const base = {
      id,
      name: field.name,
      label: mark(`fields.${index}.label`, field.label[lang]),
      required: field.required,
      placeholder: field.placeholder?.[lang] ?? '',
    };
    switch (field.kind) {
      case 'textarea':
        return { ...base, isTextarea: true };
      case 'select':
        return {
          ...base,
          isSelect: true,
          placeholderOption: locale.t('select'),
          options: field.options?.length
            ? field.options.map((o) => ({ value: o.value, label: o.label[lang] }))
            : optionsFrom(field.optionsFrom, ctx, locale),
        };
      case 'checkbox':
        return { ...base, isCheckbox: true };
      default: {
        const input = {
          text: { inputType: 'text', autocomplete: field.name === 'name' ? 'name' : '' },
          email: { inputType: 'email', autocomplete: 'email', inputmode: 'email' },
          phone: { inputType: 'tel', autocomplete: 'tel', inputmode: 'tel', pattern: PHONE_PATTERN },
          date: { inputType: 'date' },
        }[field.kind];
        return { ...base, isInput: true, ...input };
      }
    }
  });
  if (form.consent) {
    fields.push({
      id: `${ctx.idPrefix}-consent`,
      name: 'consent',
      label: mark('consent', form.consent[lang]),
      required: true,
      placeholder: '',
      isCheckbox: true,
    });
  }
  const hidden: { name: string; value: string }[] = [{ name: 'purpose', value: form.purpose }];
  if (ctx.project) hidden.push({ name: 'project', value: ctx.project.slug });
  if (ctx.property) hidden.push({ name: 'property', value: ctx.property });
  if (ctx.agent) hidden.push({ name: 'agent', value: ctx.agent });
  return {
    id: `${ctx.idPrefix}-form`,
    key,
    endpoint: LEAD_ENDPOINT,
    purpose: form.purpose,
    title: mark('title', form.title[lang]),
    intro: mark('intro', form.intro?.[lang] ?? ''),
    submitLabel: mark('submitLabel', form.submitLabel[lang]),
    success: form.success[lang],
    downloadLabel: locale.t('download'),
    download: ctx.download ?? '',
    fields,
    hidden,
  };
}
export type FormVM = ReturnType<typeof formVM>;
