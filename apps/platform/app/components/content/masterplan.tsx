'use client';
/**
 * The masterplan: an image with a zone (polygon, in percent of the image) over each unit. Click the corners of a
 * unit to draw its zone; one click and "Close zone" places a small square.
 */
import { useRef, useState } from 'react';
import type { Project } from '@dsb/schema';
import { problemsAt } from '../../../lib/builder-model';
import type { CT } from '../../../lib/content-i18n';
import { boxAround, parsePolygon, polygonText, type Point } from '../../../lib/content-model';
import { mediaUrl, useBuilder } from '../builder/context';
import { inputClass, Problems } from './widgets';

const COLORS: Record<string, string> = { available: '#3fb27f', reserved: '#e2b34c', sold: '#d9534f' };

export function MasterplanEditor({
  project,
  onChange,
  ct,
}: {
  project: Project;
  onChange: (next: Project) => void;
  ct: CT;
}) {
  const { siteId, pickMedia, problems } = useBuilder();
  const plan = project.masterplan;
  const zones = plan?.zones ?? [];
  const free = project.units.filter((u) => !zones.some((z) => z.unit === u.id));
  const [unit, setUnit] = useState<string>(free[0]?.id ?? project.units[0]?.id ?? '');
  const [points, setPoints] = useState<Point[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const status = new Map(project.units.map((u) => [u.id, u.status]));

  const setPlan = (next: NonNullable<Project['masterplan']> | undefined) => {
    const { masterplan: _old, ...rest } = project;
    onChange(next ? { ...rest, masterplan: next } : rest);
  };

  const close = (shape: Point[]) => {
    if (!plan || !unit) return;
    const polygon = polygonText(shape.length >= 3 ? shape : boxAround(shape[0]!));
    const others = plan.zones.filter((z) => z.unit !== unit);
    setPlan({ ...plan, zones: [...others, { unit, polygon }] });
    setPoints([]);
    const nextFree = project.units.find((u) => u.id !== unit && !others.some((z) => z.unit === u.id));
    if (nextFree) setUnit(nextFree.id);
  };

  if (!plan)
    return (
      <div className="grid gap-3">
        <p className="text-sm text-muted">{ct('masterplan.none')}</p>
        <button
          type="button"
          className="btn-ghost justify-self-start !px-3 !py-1.5 text-sm"
          onClick={() => pickMedia((image) => setPlan({ image, zones: [] }))}
        >
          {ct('masterplan.image')}
        </button>
      </div>
    );

  const toPoint = (e: React.MouseEvent): Point | null => {
    const box = svg.current?.getBoundingClientRect();
    if (!box?.width || !box.height) return null;
    return [((e.clientX - box.left) / box.width) * 100, ((e.clientY - box.top) / box.height) * 100];
  };

  return (
    <div className="grid gap-4" data-masterplan>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-ghost !px-3 !py-1.5 text-sm"
          onClick={() => pickMedia((image) => setPlan({ ...plan, image }))}
        >
          {ct('masterplan.image')}
        </button>
        <span className="text-xs text-muted">{ct('masterplan.zones', { n: zones.length })}</span>
        <button
          type="button"
          className="ms-auto text-sm text-danger hover:underline"
          onClick={() => setPlan(undefined)}
        >
          {ct('masterplan.remove')}
        </button>
      </div>
      <p className="text-xs text-muted">{ct('masterplan.help')}</p>
      {project.units.length ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs text-muted">
            {ct('masterplan.unit')}
            <select
              className={`${inputClass} !py-1`}
              value={unit}
              data-zone-unit
              onChange={(e) => {
                setUnit(e.target.value);
                setPoints([]);
              }}
            >
              {project.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.id}
                  {zones.some((z) => z.unit === u.id) ? ' ✓' : ''}
                </option>
              ))}
            </select>
          </label>
          {points.length ? (
            <>
              <span className="text-xs text-muted">{ct('masterplan.points', { n: points.length })}</span>
              <button type="button" className="btn !px-3 !py-1.5 text-sm" data-zone-close onClick={() => close(points)}>
                {ct('masterplan.close')}
              </button>
              <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" onClick={() => setPoints([])}>
                {ct('masterplan.cancel')}
              </button>
            </>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted">{ct('masterplan.noUnits')}</p>
      )}

      <div className="relative overflow-hidden rounded-lg border border-line bg-ink" dir="ltr">
        {/* library images come from an API route */}
        <img src={mediaUrl(siteId, plan.image)} alt="" className="block w-full select-none" draggable={false} />
        <svg
          ref={svg}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className={`absolute inset-0 size-full ${project.units.length ? 'cursor-crosshair' : ''}`}
          data-zone-canvas
          onClick={(e) => {
            if (!unit) return;
            const point = toPoint(e);
            if (!point) return;
            const first = points[0];
            if (first && points.length >= 3 && Math.hypot(first[0] - point[0], first[1] - point[1]) < 2)
              return close(points);
            setPoints([...points, point]);
          }}
        >
          {zones.map((zone, index) => {
            const shape = parsePolygon(zone.polygon);
            const color = COLORS[status.get(zone.unit) ?? ''] ?? '#888';
            return (
              <polygon
                key={`${zone.unit}-${index}`}
                points={shape.map((p) => p.join(',')).join(' ')}
                fill={color}
                fillOpacity={hover === index || zone.unit === unit ? 0.55 : 0.3}
                stroke={zone.unit === unit ? '#fff' : color}
                strokeWidth={zone.unit === unit ? 0.6 : 0.3}
                vectorEffect="non-scaling-stroke"
                data-zone={zone.unit}
                onMouseEnter={() => setHover(index)}
                onMouseLeave={() => setHover(null)}
              >
                <title>{ct('masterplan.zoneOf', { unit: zone.unit })}</title>
              </polygon>
            );
          })}
          {points.length ? (
            <polyline
              points={points.map((p) => p.join(',')).join(' ')}
              fill="rgb(226 179 76 / 0.25)"
              stroke="#e2b34c"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          {points.map((p, i) => (
            <circle key={i} cx={p[0]} cy={p[1]} r={0.8} fill={i === 0 ? '#fff' : '#e2b34c'} />
          ))}
        </svg>
      </div>

      {zones.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {zones.map((zone, index) => (
            <li
              key={`${zone.unit}-${index}`}
              className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs"
              onMouseEnter={() => setHover(index)}
              onMouseLeave={() => setHover(null)}
            >
              <span dir="ltr">{zone.unit}</span>
              <button
                type="button"
                aria-label={`${ct('masterplan.removeZone')} ${zone.unit}`}
                className="text-muted hover:text-danger"
                onClick={() => setPlan({ ...plan, zones: zones.filter((_, i) => i !== index) })}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Problems problems={problemsAt(problems, ['masterplan'])} />
    </div>
  );
}
