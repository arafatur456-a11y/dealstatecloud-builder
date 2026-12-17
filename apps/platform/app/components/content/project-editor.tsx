'use client';
/** One project: overview and unit types, units, payment plans, construction updates, brochures, masterplan. */
import { useId, useState } from 'react';
import type { LocalizedText, Project } from '@dsb/schema';
import { problemsAt, textDef } from '../../../lib/builder-model';
import type { CT, ContentKey } from '../../../lib/content-i18n';
import {
  blankPlan,
  planTotal,
  progressListDef,
  projectOverviewFields,
  thisMonth,
  uniqueSlug,
  unitTypeListDef,
  withValue,
  type Brochure,
  type UnitType,
} from '../../../lib/content-model';
import { useBuilder } from '../builder/context';
import { Field } from '../builder/fields';
import { MasterplanEditor } from './masterplan';
import { UnitsEditor } from './units';
import { GeoEditor, inputClass, ItemFields, KeysEditor, PdfPicker, PlainField, Problems } from './widgets';

const TABS = ['overview', 'units', 'plans', 'progress', 'brochures', 'masterplan'] as const;
type Tab = (typeof TABS)[number];
const TAB_KEY: Record<Tab, ContentKey> = {
  overview: 'project.overview',
  units: 'project.units',
  plans: 'project.plans',
  progress: 'project.progress',
  brochures: 'project.brochures',
  masterplan: 'project.masterplan',
};
/** Which tab shows a problem at this path. */
const tabOf = (path: string): Tab => {
  const head = path.split('.')[0];
  if (head === 'units') return 'units';
  if (head === 'paymentPlans') return 'plans';
  if (head === 'progress') return 'progress';
  if (head === 'brochures') return 'brochures';
  if (head === 'masterplan') return 'masterplan';
  return 'overview';
};

export function ProjectEditor({
  project,
  onChange,
  ct,
  amenities,
}: {
  project: Project;
  onChange: (next: Project) => void;
  ct: CT;
  amenities: { key: string; label: string }[];
}) {
  const { problems } = useBuilder();
  const [tab, setTab] = useState<Tab>('overview');
  const bad = new Set(problems.map((p) => tabOf(p.path)));
  return (
    <div className="grid gap-5">
      <nav className="flex flex-wrap gap-1 border-b border-line" aria-label={ct('tab.projects')}>
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            data-project-tab={id}
            aria-current={tab === id ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm transition ${tab === id ? 'border-gold text-fg' : 'border-transparent text-muted hover:text-fg'}`}
            onClick={() => setTab(id)}
          >
            {ct(TAB_KEY[id])}
            {id === 'units' ? <span className="ms-1 text-xs text-muted">({project.units.length})</span> : null}
            {bad.has(id) ? <span className="ms-1 inline-block size-1.5 rounded-full bg-danger align-middle" /> : null}
          </button>
        ))}
      </nav>
      {tab === 'overview' ? (
        <Overview project={project} onChange={onChange} ct={ct} amenities={amenities} />
      ) : tab === 'units' ? (
        <UnitsEditor project={project} onChange={onChange} ct={ct} />
      ) : tab === 'plans' ? (
        <PlansEditor project={project} onChange={onChange} ct={ct} />
      ) : tab === 'progress' ? (
        <Field
          def={progressListDef}
          value={project.progress}
          path={['progress']}
          onChange={(value) => {
            const list = (value as Project['progress']) ?? [];
            // A new update starts this month rather than as a copy of the last one's date.
            if (list.length > project.progress.length) list[list.length - 1] = { ...list.at(-1)!, date: thisMonth() };
            onChange({ ...project, progress: list });
          }}
        />
      ) : tab === 'brochures' ? (
        <BrochuresEditor project={project} onChange={onChange} ct={ct} />
      ) : (
        <MasterplanEditor project={project} onChange={onChange} ct={ct} />
      )}
      {problems.some((p) => tabOf(p.path) !== tab) ? (
        <div className="rounded-lg border border-danger/40 p-3 text-sm" data-problems-elsewhere>
          <p className="mb-1 font-medium">{ct('edit.problemsElsewhere')}</p>
          <ul className="flex flex-wrap gap-2">
            {[...bad]
              .filter((id) => id !== tab)
              .map((id) => (
                <li key={id}>
                  <button type="button" className="text-danger underline" onClick={() => setTab(id)}>
                    {ct(TAB_KEY[id])}
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function Overview({
  project,
  onChange,
  ct,
  amenities,
}: {
  project: Project;
  onChange: (next: Project) => void;
  ct: CT;
  amenities: { key: string; label: string }[];
}) {
  const id = useId();
  const { problems } = useBuilder();
  return (
    <div className="grid gap-5">
      <ItemFields item={project} fields={projectOverviewFields.slice(0, 1)} onChange={onChange} />
      <PlainField label={ct('project.slug')} help={ct('project.slugHelp')} path={['slug']} htmlFor={`${id}-slug`}>
        <input
          id={`${id}-slug`}
          dir="ltr"
          className={`${inputClass} max-w-md`}
          maxLength={80}
          value={project.slug}
          data-slug
          aria-invalid={problemsAt(problems, ['slug']).length > 0 || undefined}
          onChange={(e) => onChange({ ...project, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
        />
      </PlainField>
      <ItemFields item={project} fields={projectOverviewFields.slice(1)} onChange={onChange} />
      <PlainField
        label={ct('project.handover')}
        help={ct('project.handoverHelp')}
        path={['handover']}
        htmlFor={`${id}-ho`}
      >
        <input
          id={`${id}-ho`}
          dir="ltr"
          className={`${inputClass} max-w-40`}
          maxLength={7}
          placeholder="2028-Q4"
          value={project.handover ?? ''}
          onChange={(e) => onChange(withValue(project, 'handover', e.target.value.trim().toUpperCase()))}
        />
      </PlainField>
      <GeoEditor
        label={ct('project.location')}
        value={project.geo}
        path={['geo']}
        ct={ct}
        onChange={(geo) => onChange(withValue(project, 'geo', geo))}
      />
      <KeysEditor
        label={ct('project.amenities')}
        value={project.amenities}
        path={['amenities']}
        suggestions={amenities}
        ct={ct}
        onChange={(next) => onChange({ ...project, amenities: next })}
      />
      <div className="grid gap-2">
        <p className="text-xs text-muted">{ct('types.help')}</p>
        <Field
          def={unitTypeListDef}
          value={project.unitTypes}
          path={['unitTypes']}
          onChange={(value) => onChange(withUnitTypes(project, (value as UnitType[]) ?? []))}
        />
      </div>
    </div>
  );
}

/** Unit types changed: a new type gets a free code, a renamed code is renamed in the units too. */
function withUnitTypes(project: Project, types: UnitType[]): Project {
  const old = project.unitTypes;
  let units = project.units;
  if (types.length > old.length) {
    const added = types.at(-1)!;
    const taken = types.slice(0, -1).map((t) => t.id);
    types = [...types.slice(0, -1), { ...added, id: uniqueSlug(added.id || 'type', taken) }];
  } else if (types.length === old.length) {
    types.forEach((type, i) => {
      const before = old[i]!.id;
      if (type.id !== before && !types.some((t, j) => j !== i && t.id === before))
        units = units.map((u) => (u.type === before ? { ...u, type: type.id } : u));
    });
  }
  return { ...project, unitTypes: types, units };
}

function PlansEditor({ project, onChange, ct }: { project: Project; onChange: (next: Project) => void; ct: CT }) {
  const { problems } = useBuilder();
  const plans = project.paymentPlans;
  const set = (index: number, plan: (typeof plans)[number] | null) =>
    onChange({
      ...project,
      paymentPlans: plan === null ? plans.filter((_, i) => i !== index) : plans.map((p, i) => (i === index ? plan : p)),
    });
  return (
    <div className="grid gap-4" data-plans>
      {plans.length ? null : <p className="text-sm text-muted">{ct('plans.none')}</p>}
      {plans.map((plan, index) => {
        const total = planTotal(plan);
        return (
          <section key={index} className="grid gap-3 rounded-lg border border-line bg-ink/40 p-4" data-plan={index}>
            <Field
              def={textDef({ en: 'Plan name', ar: 'اسم الخطة' }, { max: 60, required: true })}
              value={plan.name}
              path={['paymentPlans', index, 'name']}
              onChange={(name) => set(index, { ...plan, name: name as LocalizedText })}
            />
            <ol className="grid gap-2">
              {plan.milestones.map((milestone, m) => (
                <li key={m} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1fr_auto]">
                  <Field
                    def={textDef({ en: `Payment ${m + 1}`, ar: `الدفعة ${m + 1}` }, { max: 80, required: true })}
                    value={milestone.label}
                    path={['paymentPlans', index, 'milestones', m, 'label']}
                    nested
                    onChange={(label) =>
                      set(index, {
                        ...plan,
                        milestones: plan.milestones.map((x, i) =>
                          i === m ? { ...x, label: label as LocalizedText } : x,
                        ),
                      })
                    }
                  />
                  <div className="flex items-end gap-2">
                    <label className="grid gap-1 text-xs text-muted">
                      {ct('plans.percent')}
                      <input
                        type="number"
                        dir="ltr"
                        min={0}
                        max={100}
                        step={0.5}
                        className={`${inputClass} w-24`}
                        value={Number.isFinite(milestone.percent) ? milestone.percent : ''}
                        data-percent
                        onChange={(e) =>
                          set(index, {
                            ...plan,
                            milestones: plan.milestones.map((x, i) =>
                              i === m ? { ...x, percent: e.target.value === '' ? NaN : Number(e.target.value) } : x,
                            ),
                          })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="pb-2 text-sm text-danger hover:underline disabled:opacity-30"
                      disabled={plan.milestones.length <= 1}
                      onClick={() => set(index, { ...plan, milestones: plan.milestones.filter((_, i) => i !== m) })}
                    >
                      {ct('remove')}
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn-ghost !px-3 !py-1.5 text-sm"
                disabled={plan.milestones.length >= 24}
                onClick={() =>
                  set(index, {
                    ...plan,
                    milestones: [
                      ...plan.milestones,
                      { label: { en: '', ar: '' }, percent: Math.max(0, Math.round((100 - total) * 100) / 100) || 10 },
                    ],
                  })
                }
              >
                + {ct('plans.addMilestone')}
              </button>
              <span className={`text-sm ${total === 100 ? 'text-muted' : 'text-danger'}`} data-plan-total={total}>
                {total === 100 ? ct('plans.total', { total }) : ct('plans.totalBad', { total })}
              </span>
              <button
                type="button"
                className="ms-auto text-sm text-danger hover:underline"
                onClick={() => set(index, null)}
              >
                {ct('plans.remove')}
              </button>
            </div>
            <Problems
              problems={problemsAt(problems, ['paymentPlans', index, 'milestones']).filter(
                (p) => p.path === `paymentPlans.${index}.milestones`,
              )}
            />
          </section>
        );
      })}
      {plans.length < 8 ? (
        <button
          type="button"
          className="btn-ghost justify-self-start !px-3 !py-1.5 text-sm"
          data-add-plan
          onClick={() => onChange({ ...project, paymentPlans: [...plans, blankPlan()] })}
        >
          + {ct('plans.add')}
        </button>
      ) : null}
    </div>
  );
}

function BrochuresEditor({ project, onChange, ct }: { project: Project; onChange: (next: Project) => void; ct: CT }) {
  const list = project.brochures;
  const set = (index: number, brochure: Brochure | null) =>
    onChange({
      ...project,
      brochures:
        brochure === null ? list.filter((_, i) => i !== index) : list.map((b, i) => (i === index ? brochure : b)),
    });
  return (
    <div className="grid gap-4" data-brochures>
      {list.length ? null : <p className="text-sm text-muted">{ct('brochures.none')}</p>}
      {list.map((brochure, index) => (
        <section key={index} className="grid gap-3 rounded-lg border border-line bg-ink/40 p-4" data-brochure={index}>
          <Field
            def={textDef({ en: 'Name', ar: 'الاسم' }, { max: 60, required: true })}
            value={brochure.label}
            path={['brochures', index, 'label']}
            onChange={(label) => set(index, { ...brochure, label: label as LocalizedText })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {(['en', 'ar'] as const).map((l) => (
              <PdfPicker
                key={l}
                label={ct(l === 'en' ? 'brochures.fileEn' : 'brochures.fileAr')}
                value={brochure.file[l]}
                path={['brochures', index, 'file', l]}
                ct={ct}
                onChange={(path) => set(index, { ...brochure, file: withValue(brochure.file, l, path) })}
              />
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-gold"
              checked={brochure.gated}
              onChange={(e) => set(index, { ...brochure, gated: e.target.checked })}
            />
            {ct('brochures.gated')}
          </label>
          <button
            type="button"
            className="justify-self-end text-sm text-danger hover:underline"
            onClick={() => set(index, null)}
          >
            {ct('brochures.remove')}
          </button>
        </section>
      ))}
      {list.length < 10 ? (
        <button
          type="button"
          className="btn-ghost justify-self-start !px-3 !py-1.5 text-sm"
          data-add-brochure
          onClick={() =>
            onChange({
              ...project,
              brochures: [...list, { label: { en: 'Brochure', ar: 'الكتيّب' }, file: {}, gated: true }],
            })
          }
        >
          + {ct('brochures.add')}
        </button>
      ) : null}
    </div>
  );
}
