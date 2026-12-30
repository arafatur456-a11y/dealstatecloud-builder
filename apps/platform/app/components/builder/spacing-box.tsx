'use client';
/** The space around and inside something, as a picture with a number on each side. */
import type { ElementStyle } from '@dsb/schema';
import { useBuilder } from './context';

type Box = NonNullable<ElementStyle['padding']>;
const SIDES = ['top', 'start', 'end', 'bottom'] as const;
const PLACE: Record<(typeof SIDES)[number], string> = {
  top: 'col-start-2 row-start-1',
  start: 'col-start-1 row-start-2',
  end: 'col-start-3 row-start-2',
  bottom: 'col-start-2 row-start-3',
};

function Sides({
  name,
  label,
  value,
  min,
  onChange,
  children,
}: {
  name: 'margin' | 'padding';
  label: string;
  value: Box;
  min: number;
  onChange: (value: Box | undefined) => void;
  children?: React.ReactNode;
}) {
  const { t, narrow } = useBuilder();
  const mirrored = narrow === 'ar';
  const sideName = (side: (typeof SIDES)[number]) =>
    t(`side.${side === 'start' || side === 'end' ? ((side === 'start') === mirrored ? 'right' : 'left') : side}`);
  return (
    <div
      dir={mirrored ? 'rtl' : 'ltr'}
      className={`grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center gap-1 rounded-lg border border-dashed p-1 ${name === 'margin' ? 'border-muted/60 bg-ink/40' : 'border-gold/70 bg-gold/10'}`}
      role="group"
      aria-label={label}
    >
      <span className="col-start-1 row-start-1 px-1 text-[10px] leading-tight text-muted">{label}</span>
      {SIDES.map((side) => (
        <input
          key={side}
          type="number"
          inputMode="numeric"
          dir="ltr"
          min={min}
          max={400}
          data-space={`${name}-${side}`}
          aria-label={`${label}: ${sideName(side)}`}
          title={sideName(side)}
          placeholder="–"
          value={value[side] ?? ''}
          className={`${PLACE[side]} mx-auto w-12 rounded border border-line bg-raised px-1 py-1 text-center text-xs text-fg outline-none focus:border-gold`}
          onChange={(e) => {
            const next = { ...value };
            const number = Number(e.target.value);
            if (e.target.value === '' || Number.isNaN(number)) delete next[side];
            else next[side] = Math.min(400, Math.max(min, number));
            onChange(Object.keys(next).length ? next : undefined);
          }}
        />
      ))}
      <div className="col-start-2 row-start-2">{children}</div>
    </div>
  );
}

export function SpacingBox({ style, onChange }: { style: ElementStyle; onChange: (patch: ElementStyle) => void }) {
  const { t } = useBuilder();
  return (
    <Sides
      name="margin"
      label={t('style.outside')}
      value={style.margin ?? {}}
      min={-200}
      onChange={(margin) => onChange({ margin })}
    >
      <Sides
        name="padding"
        label={t('style.inside')}
        value={style.padding ?? {}}
        min={0}
        onChange={(padding) => onChange({ padding })}
      >
        <div className="h-7 rounded bg-raised" />
      </Sides>
    </Sides>
  );
}
