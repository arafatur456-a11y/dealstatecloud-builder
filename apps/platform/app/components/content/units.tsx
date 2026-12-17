'use client';
/** A project's units: a table with filters and pages, inline editing, bulk add, bulk status and delete. */
import { useMemo, useState } from 'react';
import type { Project } from '@dsb/schema';
import { problemsAt } from '../../../lib/builder-model';
import type { CT } from '../../../lib/content-i18n';
import {
  bulkUnits,
  filterUnits,
  renameUnit,
  UNIT_STATUS,
  unitCounts,
  withoutUnits,
  type Unit,
  type UnitFilter,
} from '../../../lib/content-model';
import { useBuilder } from '../builder/context';
import { inputClass, Problems } from './widgets';

const PAGE = 50;
const cell = `${inputClass} !px-2 !py-1`;

export function UnitsEditor({
  project,
  onChange,
  ct,
}: {
  project: Project;
  onChange: (next: Project) => void;
  ct: CT;
}) {
  const { lang, problems } = useBuilder();
  const [filter, setFilter] = useState<UnitFilter>({});
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const types = project.unitTypes;
  const shown = useMemo(() => filterUnits(project.units, filter), [project.units, filter]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);
  const rows = shown.slice(current * PAGE, current * PAGE + PAGE);
  const counts = unitCounts(project.units);
  const selectedShown = rows.filter((i) => selected.has(project.units[i]!.id));

  const setUnit = (index: number, patch: Partial<Unit>) =>
    onChange({ ...project, units: project.units.map((u, i) => (i === index ? { ...u, ...patch } : u)) });
  const remove = (ids: Set<string>) => {
    onChange(withoutUnits(project, ids));
    setSelected(new Set());
  };

  if (!types.length) return <p className="text-sm text-muted">{ct('units.needTypes')}</p>;

  return (
    <div className="grid gap-4" data-units>
      <p className="text-sm text-muted" data-unit-summary>
        {ct('units.summary', { total: project.units.length, ...counts })}
      </p>
      <Problems problems={problemsAt(problems, ['units']).filter((p) => p.path === 'units')} />

      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted">
          {ct('units.filterText')}
          <input
            dir="ltr"
            className={`${cell} w-32`}
            value={filter.text ?? ''}
            onChange={(e) => {
              setFilter({ ...filter, text: e.target.value });
              setPage(0);
            }}
          />
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {ct('units.type')}
          <select
            className={cell}
            value={filter.type ?? ''}
            onChange={(e) => {
              setFilter({ ...filter, type: e.target.value || undefined });
              setPage(0);
            }}
          >
            <option value="">{ct('units.filterAll')}</option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label[lang] || type.id}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {ct('units.status')}
          <select
            className={cell}
            value={filter.status ?? ''}
            onChange={(e) => {
              setFilter({ ...filter, status: e.target.value || undefined });
              setPage(0);
            }}
          >
            <option value="">{ct('units.filterAll')}</option>
            {UNIT_STATUS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label[lang]}
              </option>
            ))}
          </select>
        </label>
        <div className="ms-auto flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-ghost !px-3 !py-1.5 text-sm"
            data-add-unit
            disabled={project.units.length >= 2000}
            onClick={() => {
              const last = project.units.at(-1);
              const [unit] = bulkUnits(project.units, {
                prefix: last?.id.replace(/\d+$/, '') ?? 'U-',
                from: Number(last?.id.match(/\d+$/)?.[0] ?? 0) + 1,
                count: 1,
                digits: last?.id.match(/\d+$/)?.[0]?.length ?? 2,
                type: last?.type ?? types[0]!.id,
                floor: last?.floor,
                area_sqm: last?.area_sqm ?? 0,
                price_sar: last?.price_sar ?? 0,
              });
              if (!unit) return;
              onChange({ ...project, units: [...project.units, unit] });
              setFilter({});
              setPage(Math.floor(project.units.length / PAGE));
            }}
          >
            + {ct('units.add')}
          </button>
          <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" onClick={() => setBulkOpen(!bulkOpen)}>
            {ct('units.bulk')}
          </button>
        </div>
      </div>

      {bulkOpen ? (
        <BulkAdd
          project={project}
          ct={ct}
          onAdd={(units) => {
            onChange({ ...project, units: [...project.units, ...units] });
            setBulkOpen(false);
            setFilter({});
            setPage(Math.floor(project.units.length / PAGE));
          }}
        />
      ) : null}

      {selected.size ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gold/40 bg-gold/5 px-3 py-2 text-sm">
          <span>{ct('units.selected', { n: selected.size })}</span>
          <label className="ms-2 flex items-center gap-1.5 text-xs text-muted">
            {ct('units.setStatus')}
            <select
              className={cell}
              value=""
              data-bulk-status
              onChange={(e) => {
                const status = e.target.value as Unit['status'];
                if (!status) return;
                onChange({
                  ...project,
                  units: project.units.map((u) => (selected.has(u.id) ? { ...u, status } : u)),
                });
              }}
            >
              <option value="">—</option>
              {UNIT_STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label[lang]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="ms-auto text-sm text-danger hover:underline"
            onClick={() => {
              if (confirm(ct('units.deleteConfirm', { n: selected.size }))) remove(selected);
            }}
          >
            {ct('units.deleteSelected')}
          </button>
        </div>
      ) : null}

      {project.units.length ? (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[38rem] text-sm">
            <thead className="bg-raised text-xs text-muted">
              <tr>
                <th className="w-8 px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label={ct('units.selectAll')}
                    className="size-4 accent-gold"
                    checked={rows.length > 0 && selectedShown.length === rows.length}
                    onChange={(e) => {
                      const next = new Set(selected);
                      for (const i of rows) {
                        if (e.target.checked) next.add(project.units[i]!.id);
                        else next.delete(project.units[i]!.id);
                      }
                      setSelected(next);
                    }}
                  />
                </th>
                {(
                  [
                    'units.id',
                    'units.type',
                    'units.floor',
                    'units.area',
                    'units.price',
                    'units.status',
                    'units.erp',
                  ] as const
                ).map((key) => (
                  <th key={key} className="px-1.5 py-2 text-start font-medium">
                    {ct(key)}
                  </th>
                ))}
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((index) => {
                const unit = project.units[index]!;
                const own = problemsAt(problems, ['units', index]);
                return (
                  <tr
                    key={index}
                    className={`border-t border-line align-top ${own.length ? 'bg-danger/5' : ''}`}
                    data-unit={unit.id}
                  >
                    <td className="px-1.5 py-1.5">
                      <input
                        type="checkbox"
                        aria-label={unit.id}
                        className="size-4 accent-gold"
                        checked={selected.has(unit.id)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(unit.id);
                          else next.delete(unit.id);
                          setSelected(next);
                        }}
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        dir="ltr"
                        aria-label={ct('units.id')}
                        className={`${cell} w-20`}
                        maxLength={24}
                        value={unit.id}
                        data-cell="id"
                        aria-invalid={problemsAt(problems, ['units', index, 'id']).length > 0 || undefined}
                        onChange={(e) => onChange(renameUnit(project, index, e.target.value.trim()))}
                      />
                      <Problems problems={own} />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <select
                        aria-label={ct('units.type')}
                        className={`${cell} max-w-36`}
                        value={unit.type}
                        data-cell="type"
                        onChange={(e) => setUnit(index, { type: e.target.value })}
                      >
                        {types.map((type) => (
                          <option key={type.id} value={type.id}>
                            {type.label[lang] || type.id}
                          </option>
                        ))}
                        {types.some((t) => t.id === unit.type) ? null : <option value={unit.type}>{unit.type}</option>}
                      </select>
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        dir="ltr"
                        aria-label={ct('units.floor')}
                        className={`${cell} w-14`}
                        min={-5}
                        max={200}
                        step={1}
                        value={unit.floor ?? ''}
                        data-cell="floor"
                        onChange={(e) => {
                          const { floor: _old, ...rest } = unit;
                          const next =
                            e.target.value === '' ? rest : { ...rest, floor: Math.round(Number(e.target.value)) };
                          onChange({ ...project, units: project.units.map((u, i) => (i === index ? next : u)) });
                        }}
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        dir="ltr"
                        aria-label={ct('units.area')}
                        className={`${cell} w-20`}
                        min={0}
                        value={Number.isFinite(unit.area_sqm) ? unit.area_sqm : ''}
                        data-cell="area"
                        onChange={(e) =>
                          setUnit(index, { area_sqm: e.target.value === '' ? NaN : Number(e.target.value) })
                        }
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        dir="ltr"
                        aria-label={ct('units.price')}
                        className={`${cell} w-28`}
                        min={0}
                        step={1000}
                        value={Number.isFinite(unit.price_sar) ? unit.price_sar : ''}
                        data-cell="price"
                        onChange={(e) =>
                          setUnit(index, { price_sar: e.target.value === '' ? NaN : Number(e.target.value) })
                        }
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <select
                        aria-label={ct('units.status')}
                        className={cell}
                        value={unit.status}
                        data-cell="status"
                        onChange={(e) => setUnit(index, { status: e.target.value as Unit['status'] })}
                      >
                        {UNIT_STATUS.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label[lang]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5 text-xs text-muted" dir="ltr" data-cell="erp">
                      {unit.property_id ?? ct('units.erpNew')}
                    </td>
                    <td className="px-1 py-1.5">
                      <button
                        type="button"
                        title={ct('units.remove')}
                        aria-label={ct('units.remove')}
                        className="rounded px-1.5 text-danger hover:bg-raised"
                        onClick={() => remove(new Set([unit.id]))}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted">{ct('units.none')}</p>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-center gap-3 text-sm" data-unit-pages>
          <button
            type="button"
            className="btn-ghost !px-3 !py-1 text-sm"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            {ct('units.prev')}
          </button>
          <span className="text-muted">{ct('units.page', { n: current + 1, pages })}</span>
          <button
            type="button"
            className="btn-ghost !px-3 !py-1 text-sm"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            {ct('units.next')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function BulkAdd({ project, ct, onAdd }: { project: Project; ct: CT; onAdd: (units: Unit[]) => void }) {
  const { lang } = useBuilder();
  const [spec, setSpec] = useState({
    prefix: 'A-',
    from: 1,
    count: 10,
    digits: 2,
    type: project.unitTypes[0]!.id,
    floor: '' as string,
    area_sqm: 120,
    price_sar: 1_000_000,
  });
  const units = bulkUnits(project.units, {
    ...spec,
    floor: spec.floor === '' ? undefined : Math.round(Number(spec.floor)),
  });
  const number = (
    key: 'from' | 'count' | 'digits' | 'area_sqm' | 'price_sar',
    label: string,
    min = 0,
    max?: number,
  ) => (
    <label className="grid gap-1 text-xs text-muted">
      {label}
      <input
        type="number"
        dir="ltr"
        className={`${cell} w-28`}
        min={min}
        max={max}
        value={spec[key]}
        data-bulk={key}
        onChange={(e) => setSpec({ ...spec, [key]: Math.max(min, Number(e.target.value) || 0) })}
      />
    </label>
  );
  return (
    <div className="grid gap-3 rounded-lg border border-line bg-ink/40 p-4" data-bulk-panel>
      <h3 className="text-sm font-semibold">{ct('units.bulkTitle')}</h3>
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-xs text-muted">
          {ct('units.prefix')}
          <input
            dir="ltr"
            className={`${cell} w-24`}
            maxLength={12}
            value={spec.prefix}
            data-bulk="prefix"
            onChange={(e) => setSpec({ ...spec, prefix: e.target.value.replace(/[^A-Za-z0-9_-]/g, '') })}
          />
        </label>
        {number('from', ct('units.from'))}
        {number('count', ct('units.count'), 1, 2000)}
        {number('digits', ct('units.digits'), 1, 6)}
        <label className="grid gap-1 text-xs text-muted">
          {ct('units.type')}
          <select
            className={cell}
            value={spec.type}
            data-bulk="type"
            onChange={(e) => setSpec({ ...spec, type: e.target.value })}
          >
            {project.unitTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label[lang] || type.id}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {ct('units.floor')}
          <input
            type="number"
            dir="ltr"
            className={`${cell} w-20`}
            value={spec.floor}
            onChange={(e) => setSpec({ ...spec, floor: e.target.value })}
          />
        </label>
        {number('area_sqm', ct('units.area'))}
        {number('price_sar', ct('units.price'))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs text-muted" dir="auto">
          {units.length ? ct('units.example', { first: units[0]!.id, last: units.at(-1)!.id }) : '—'}
        </p>
        <button
          type="button"
          className="btn ms-auto !py-1.5 text-sm"
          disabled={!units.length || !/^[A-Za-z0-9]/.test(units[0]?.id ?? '')}
          data-bulk-create
          onClick={() => onAdd(units)}
        >
          {ct('units.create', { n: units.length })}
        </button>
      </div>
    </div>
  );
}
