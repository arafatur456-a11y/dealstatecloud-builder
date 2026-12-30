'use client';
/** The look of a section or an element: letters, colours, background, border, shadow, space. */
import { useId, type ReactNode } from 'react';
import type { ElementStyle, FieldDef } from '@dsb/schema';
import { mediaUrl, useBuilder } from './context';
import { inputClass } from './fields';
import { Icon } from './icons';
import { SpacingBox } from './spacing-box';

export interface StyleProps {
  style: ElementStyle;
  /** Changes these settings; undefined clears one. */
  onChange: (patch: ElementStyle, name: string) => void;
  /** Families that can be chosen besides the site's own. */
  fonts: string[];
  /** The design's colours. */
  swatches: string[];
  kind: FieldDef['kind'] | 'section';
}

function Group({ title, open, name, children }: { title: string; open?: boolean; name: string; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-xl border border-line bg-raised/30" data-style-group={name}>
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-sm font-medium">
        {title}
        <span aria-hidden className="text-muted transition group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="grid gap-3 border-t border-line p-3">{children}</div>
    </details>
  );
}

function Row({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  const Tag = htmlFor ? 'label' : 'span';
  return (
    <div className="grid gap-1">
      <Tag htmlFor={htmlFor} className="text-xs text-muted">
        {label}
      </Tag>
      {children}
    </div>
  );
}

export function ColorPicker({
  label,
  value,
  swatches,
  name,
  onChange,
}: {
  label: string;
  value: string | undefined;
  swatches: string[];
  name: string;
  onChange: (value: string | undefined) => void;
}) {
  const { t } = useBuilder();
  const id = useId();
  return (
    <Row label={label} htmlFor={id}>
      <div className="flex flex-wrap items-center gap-1.5" data-color={name}>
        {swatches.map((color) => (
          <button
            key={color}
            type="button"
            title={color}
            aria-label={`${label}: ${color}`}
            aria-pressed={value?.toLowerCase() === color.toLowerCase()}
            className="size-6 rounded-full border border-line aria-pressed:ring-2 aria-pressed:ring-gold"
            style={{ background: color }}
            onClick={() => onChange(color)}
          />
        ))}
        <input
          type="color"
          aria-label={`${label}: ${t('style.anyColor')}`}
          title={t('style.anyColor')}
          className="size-7 cursor-pointer rounded border border-line bg-transparent p-0"
          value={/^#[0-9a-f]{6}$/i.test(value ?? '') ? value : '#888888'}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
        />
        <input
          id={id}
          dir="ltr"
          className={`${inputClass} !w-24 !px-2 !py-1 !text-xs`}
          placeholder="#"
          maxLength={7}
          // Typed step by step: only a whole colour is stored.
          key={value ?? ''}
          defaultValue={value ?? ''}
          onBlur={(e) => {
            const text = e.target.value.trim();
            const color = text && !text.startsWith('#') ? `#${text}` : text;
            if (!color) onChange(undefined);
            else if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) onChange(color.toUpperCase());
            else e.target.value = value ?? '';
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        {value ? (
          <button type="button" className="text-xs text-muted hover:text-gold" onClick={() => onChange(undefined)}>
            {t('style.reset')}
          </button>
        ) : null}
      </div>
    </Row>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  start,
  name,
  onChange,
}: {
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Where the handle stands while nothing is set. */
  start: number;
  name: string;
  onChange: (value: number | undefined) => void;
}) {
  const id = useId();
  return (
    <Row label={label} htmlFor={id}>
      <div className="flex items-center gap-2" dir="ltr">
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value ?? start}
          className={`min-w-0 flex-1 accent-gold ${value === undefined ? 'opacity-50' : ''}`}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <input
          id={id}
          type="number"
          data-style={name}
          min={min}
          max={max}
          step={step}
          value={value ?? ''}
          placeholder="–"
          className={`${inputClass} !w-16 !px-1.5 !py-1 text-center !text-xs`}
          onChange={(e) => {
            const number = Number(e.target.value);
            if (e.target.value === '') onChange(undefined);
            else if (number >= min && number <= max) onChange(number);
          }}
        />
        <span className="w-4 text-xs text-muted">{unit}</span>
      </div>
    </Row>
  );
}

export function AlignButtons({ style, onChange }: Pick<StyleProps, 'style' | 'onChange'>) {
  const { t, narrow } = useBuilder();
  // As on the page being edited: its texts begin on the right in Arabic, whatever the builder's own language.
  const mirrored = narrow === 'ar';
  const name = (align: 'start' | 'center' | 'end') =>
    t(`style.align.${align === 'center' ? align : (align === 'start') === mirrored ? 'right' : 'left'}`);
  return (
    <div className="flex gap-1" dir={mirrored ? 'rtl' : 'ltr'} role="group" aria-label={t('style.align')}>
      {(['start', 'center', 'end'] as const).map((align) => (
        <button
          key={align}
          type="button"
          data-align={align}
          aria-pressed={style.align === align}
          title={name(align)}
          aria-label={name(align)}
          className="grid h-9 flex-1 place-items-center rounded-lg border border-line hover:border-gold aria-pressed:border-gold aria-pressed:bg-gold/15 aria-pressed:text-gold"
          onClick={() => onChange({ align: style.align === align ? undefined : align }, 'align')}
        >
          <Icon
            name={align === 'start' ? 'alignStart' : align === 'end' ? 'alignEnd' : 'alignCenter'}
            className={`size-5 ${mirrored ? '-scale-x-100' : ''}`}
          />
        </button>
      ))}
    </div>
  );
}

export function StyleControls({ style, onChange, fonts, swatches, kind }: StyleProps) {
  const { t, siteId, pickMedia } = useBuilder();
  const id = useId();
  const letters = kind !== 'image' && kind !== 'images';
  const bg = style.background;
  const set = <K extends keyof ElementStyle>(name: K, value: ElementStyle[K]) =>
    onChange({ [name]: value } as ElementStyle, name);
  const button =
    'rounded-lg border border-line px-2 py-1.5 text-xs hover:border-gold aria-pressed:border-gold aria-pressed:bg-gold/15 aria-pressed:text-gold';
  return (
    <div className="grid gap-3" data-style-controls>
      {letters ? (
        <Group title={t('style.letters')} name="letters" open>
          <Row label={t('style.font')} htmlFor={`${id}-font`}>
            <select
              id={`${id}-font`}
              className={inputClass}
              data-style="font"
              value={style.font ?? ''}
              onChange={(e) => set('font', e.target.value || undefined)}
            >
              <option value="">{t('style.asDesigned')}</option>
              <option value="heading">{t('style.fontHeading')}</option>
              <option value="body">{t('style.fontBody')}</option>
              {fonts.map((font) => (
                <option key={font} value={font}>
                  {font}
                </option>
              ))}
            </select>
          </Row>
          <Slider
            label={t('style.size')}
            name="size"
            min={8}
            max={160}
            unit="px"
            start={20}
            value={style.size}
            onChange={(v) => set('size', v)}
          />
          <Row label={t('style.weight')} htmlFor={`${id}-weight`}>
            <select
              id={`${id}-weight`}
              className={inputClass}
              data-style="weight"
              value={style.weight ?? ''}
              onChange={(e) => set('weight', (Number(e.target.value) || undefined) as ElementStyle['weight'])}
            >
              <option value="">{t('style.asDesigned')}</option>
              {([300, 400, 500, 600, 700, 800] as const).map((weight) => (
                <option key={weight} value={weight}>
                  {t(`style.weight.${weight}`)}
                </option>
              ))}
            </select>
          </Row>
          <Slider
            label={t('style.lineHeight')}
            name="lineHeight"
            min={0.8}
            max={3}
            step={0.05}
            start={1.4}
            value={style.lineHeight}
            onChange={(v) => set('lineHeight', v)}
          />
          <ColorPicker
            label={t('style.color')}
            name="color"
            value={style.color}
            swatches={swatches}
            onChange={(v) => set('color', v)}
          />
          <Row label={t('style.align')}>
            <AlignButtons style={style} onChange={onChange} />
          </Row>
        </Group>
      ) : null}

      <Group title={t('style.background')} name="background" open={kind === 'section'}>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={t('style.background')}>
          <button
            type="button"
            className={button}
            aria-pressed={!bg}
            data-background="none"
            onClick={() => set('background', undefined)}
          >
            {t('style.asDesigned')}
          </button>
          <button
            type="button"
            className={button}
            aria-pressed={bg?.type === 'color'}
            data-background="color"
            onClick={() => set('background', { type: 'color', color: swatches[0] ?? '#FFFFFF' })}
          >
            {t('style.bg.color')}
          </button>
          <button
            type="button"
            className={button}
            aria-pressed={bg?.type === 'gradient'}
            data-background="gradient"
            onClick={() =>
              set('background', {
                type: 'gradient',
                from: swatches[0] ?? '#1D63D8',
                to: swatches[1] ?? '#12151C',
                angle: 135,
              })
            }
          >
            {t('style.bg.gradient')}
          </button>
          <button
            type="button"
            className={button}
            aria-pressed={bg?.type === 'image'}
            data-background="image"
            onClick={() =>
              pickMedia((image) => set('background', { type: 'image', image, overlay: '#000000', strength: 40 }))
            }
          >
            {t('style.bg.photo')}
          </button>
        </div>
        {bg?.type === 'color' ? (
          <ColorPicker
            label={t('style.color')}
            name="background"
            value={bg.color}
            swatches={swatches}
            onChange={(color) => set('background', color ? { ...bg, color } : undefined)}
          />
        ) : null}
        {bg?.type === 'gradient' ? (
          <>
            <ColorPicker
              label={t('style.from')}
              name="from"
              value={bg.from}
              swatches={swatches}
              onChange={(from) => from && set('background', { ...bg, from })}
            />
            <ColorPicker
              label={t('style.to')}
              name="to"
              value={bg.to}
              swatches={swatches}
              onChange={(to) => to && set('background', { ...bg, to })}
            />
            <Slider
              label={t('style.direction')}
              name="angle"
              min={0}
              max={360}
              step={5}
              unit="°"
              start={135}
              value={bg.angle}
              onChange={(angle) => set('background', { ...bg, angle: angle ?? 135 })}
            />
          </>
        ) : null}
        {bg?.type === 'image' ? (
          <>
            <button
              type="button"
              className="overflow-hidden rounded-lg border border-line text-xs hover:border-gold"
              onClick={() => pickMedia((image) => set('background', { ...bg, image }))}
            >
              {/* thumbnails come from an API route */}
              <img src={mediaUrl(siteId, bg.image)} alt="" className="h-20 w-full object-cover" />
              <span className="block py-1">{t('canvas.changePhoto')}</span>
            </button>
            <ColorPicker
              label={t('style.overlay')}
              name="overlay"
              value={bg.overlay}
              swatches={['#000000', '#FFFFFF', ...swatches.slice(0, 3)]}
              onChange={(overlay) => set('background', { ...bg, overlay: overlay ?? '#000000' })}
            />
            <Slider
              label={t('style.strength')}
              name="strength"
              min={0}
              max={100}
              unit="%"
              start={40}
              value={bg.strength}
              onChange={(strength) => set('background', { ...bg, strength: strength ?? 0 })}
            />
          </>
        ) : null}
      </Group>

      <Group title={t('style.space')} name="space">
        <SpacingBox style={style} onChange={(patch) => onChange(patch, 'space')} />
      </Group>

      <Group title={t('style.border')} name="border">
        <Slider
          label={t('style.borderWidth')}
          name="borderWidth"
          min={0}
          max={20}
          unit="px"
          start={0}
          value={style.border?.width}
          onChange={(width) =>
            set(
              'border',
              width === undefined
                ? undefined
                : { style: 'solid', color: swatches[0] ?? '#000000', ...style.border, width },
            )
          }
        />
        {style.border ? (
          <>
            <Row label={t('style.borderStyle')}>
              <div className="flex gap-1.5">
                {(['solid', 'dashed', 'dotted'] as const).map((kindOf) => (
                  <button
                    key={kindOf}
                    type="button"
                    className={`${button} flex-1`}
                    aria-pressed={style.border!.style === kindOf}
                    onClick={() => set('border', { ...style.border!, style: kindOf })}
                  >
                    {t(`style.border.${kindOf}`)}
                  </button>
                ))}
              </div>
            </Row>
            <ColorPicker
              label={t('style.color')}
              name="border"
              value={style.border.color}
              swatches={swatches}
              onChange={(color) => color && set('border', { ...style.border!, color })}
            />
          </>
        ) : null}
        <Slider
          label={t('style.radius')}
          name="radius"
          min={0}
          max={100}
          unit="px"
          start={0}
          value={style.radius}
          onChange={(v) => set('radius', v)}
        />
        <Row label={t('style.shadow')} htmlFor={`${id}-shadow`}>
          <select
            id={`${id}-shadow`}
            className={inputClass}
            data-style="shadow"
            value={style.shadow ?? ''}
            onChange={(e) => set('shadow', (e.target.value || undefined) as ElementStyle['shadow'])}
          >
            <option value="">{t('style.asDesigned')}</option>
            {(['none', 'soft', 'medium', 'strong'] as const).map((shadow) => (
              <option key={shadow} value={shadow}>
                {t(`style.shadow.${shadow}`)}
              </option>
            ))}
          </select>
        </Row>
      </Group>
    </div>
  );
}
