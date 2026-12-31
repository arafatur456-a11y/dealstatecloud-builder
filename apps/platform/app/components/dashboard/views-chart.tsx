'use client';
/** Page views per day: one series, so one colour and no legend; the day under the pointer is read out. */
import { useState } from 'react';
import { number, shortDay } from '../../../lib/dashboard/format';
import { useDash } from './context';

const W = 720;
const H = 180;
const PAD = { top: 12, bottom: 24, side: 40 };

/** A round number at or above the highest day. */
function ceiling(max: number) {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= max)!;
}

export function ViewsChart({ series }: { series: { day: string; views: number }[] }) {
  const { lang, d } = useDash();
  const [active, setActive] = useState<number | null>(null);
  const rtl = lang === 'ar';
  const top = ceiling(Math.max(...series.map((s) => s.views)));
  const slot = (W - PAD.side) / series.length;
  const bar = Math.max(4, slot - 6);
  // Time runs with the reading direction, so the scale sits at the start of the line.
  const x = (i: number) => (rtl ? W - PAD.side - (i + 1) * slot : PAD.side + i * slot) + (slot - bar) / 2;
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const base = y(0);
  const point = active === null ? null : series[active]!;
  const middle = active === null ? 0 : ((x(active) + bar / 2) / W) * 100;

  return (
    <div>
      <div className="relative" dir="ltr">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full"
          role="img"
          aria-label={`${d('overview.chart')}: ${number(series.reduce((n, s) => n + s.views, 0))}`}
          onPointerLeave={() => setActive(null)}
        >
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line
                x1={rtl ? 0 : PAD.side}
                x2={rtl ? W - PAD.side : W}
                y1={y(v)}
                y2={y(v)}
                className="stroke-line"
                strokeWidth={1}
              />
              <text
                x={rtl ? W - PAD.side + 8 : PAD.side - 8}
                y={y(v) + 4}
                textAnchor={rtl ? 'start' : 'end'}
                className="fill-muted text-[11px]"
              >
                {number(v)}
              </text>
            </g>
          ))}
          {series.map((s, i) => {
            const height = base - y(s.views);
            const r = Math.min(4, height, bar / 2);
            return (
              <g key={s.day} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
                <rect
                  x={x(i) - (slot - bar) / 2}
                  y={0}
                  width={slot}
                  height={H - PAD.bottom}
                  className={active === i ? 'fill-fg/5' : 'fill-transparent'}
                />
                {s.views ? (
                  <path
                    d={`M${x(i)},${base}v${-(height - r)}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}v${height - r}z`}
                    className={active === null || active === i ? 'fill-gold' : 'fill-gold/60'}
                  />
                ) : null}
                {i % 7 === 0 ? (
                  <text x={x(i) + bar / 2} y={H - 6} textAnchor="middle" className="fill-muted text-[11px]">
                    {shortDay(s.day, lang)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        {point ? (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-line bg-raised px-3 py-1.5 text-center text-xs shadow-lg"
            style={{ left: `clamp(3rem, ${middle}%, calc(100% - 3rem))` }}
          >
            <span className="block text-sm font-semibold text-fg">{number(point.views)}</span>
            <span className="text-muted">{shortDay(point.day, lang)}</span>
          </div>
        ) : null}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted hover:text-fg">{d('overview.table')}</summary>
        <div className="mt-2 max-h-60 overflow-y-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="text-muted">
                <th className="py-1 text-start font-normal">{d('overview.day')}</th>
                <th className="py-1 text-end font-normal">{d('overview.views')}</th>
              </tr>
            </thead>
            <tbody>
              {[...series].reverse().map((s) => (
                <tr key={s.day} className="border-t border-line/60">
                  <td className="py-1">{shortDay(s.day, lang)}</td>
                  <td className="py-1 text-end tabular-nums">{number(s.views)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
