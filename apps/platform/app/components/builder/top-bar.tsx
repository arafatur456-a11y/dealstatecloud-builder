'use client';
/** The bar over the editor: design and page, undo and redo, screen size, language, saving, preview, publish. */
import Link from 'next/link';
import type { PageKey } from '@dsb/schema';
import type { BT, BuilderKey } from '../../../lib/builder-i18n';
import type { Device } from './canvas';
import { Icon, type IconName } from './icons';
import type { Editor } from './use-editor';

interface Props {
  t: BT;
  editor: Editor;
  brand: string;
  design: string;
  onDesign: () => void;
  page: PageKey;
  pages: PageKey[];
  onPage: (page: PageKey) => void;
  device: Device;
  onDevice: (device: Device) => void;
  languages: ('en' | 'ar')[];
  pageLang: 'en' | 'ar';
  onLang: (lang: 'en' | 'ar') => void;
  panelOpen: boolean;
  onPanel: () => void;
  navigatorOpen: boolean;
  onNavigator: () => void;
  previewUrl: string;
  /** The site's dashboard. */
  dashboard: string;
  onPublish: () => void;
  publishing: boolean;
}

const tool =
  'grid size-9 shrink-0 place-items-center rounded-lg text-fg transition hover:bg-raised focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-35 aria-pressed:bg-raised aria-pressed:text-gold';

function Tool({
  icon,
  label,
  hint,
  className = '',
  ...rest
}: { icon: IconName; label: string; hint?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`${tool} ${className}`}
      title={hint ? `${label} (${hint})` : label}
      aria-label={label}
      {...rest}
    >
      <Icon name={icon} className="size-5" />
    </button>
  );
}

export function TopBar(props: Props) {
  const { t, editor, pages, page, device, languages, pageLang } = props;
  const { saveState } = editor;
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line bg-panel px-2.5 py-1.5 text-sm">
      {/* start: where you are, and going back */}
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        <Link
          href={props.dashboard}
          prefetch={false} // as it is when opened: changes are saved here meanwhile
          className={tool}
          title={t('back.dashboard')}
          aria-label={t('back.dashboard')}
          data-to-dashboard
        >
          <Icon name="back" className="size-5 rtl:-scale-x-100" />
        </Link>
        <Tool
          icon="panel"
          label={t(props.panelOpen ? 'panel.hide' : 'panel.show')}
          aria-pressed={props.panelOpen}
          data-panel-toggle
          onClick={props.onPanel}
        />
        <button
          type="button"
          data-design-switcher
          title={t('design.title')}
          className="hidden max-w-52 min-w-0 rounded-lg px-2 py-1 text-start leading-tight transition hover:bg-raised md:block"
          onClick={props.onDesign}
        >
          <span className="block truncate font-semibold">{props.brand}</span>
          <span className="block truncate text-xs text-muted">{props.design} ▾</span>
        </button>
        <label>
          <span className="sr-only">{t('page')}</span>
          <select
            className="h-9 max-w-40 rounded-lg border border-line bg-raised px-2"
            value={page}
            data-page-select
            onChange={(e) => props.onPage(e.target.value as PageKey)}
          >
            {pages.map((p) => (
              <option key={p} value={p}>
                {t(`page.${p}` as BuilderKey)}
              </option>
            ))}
          </select>
        </label>
        <Tool
          icon="undo"
          label={t('undo')}
          hint="Ctrl+Z"
          className="rtl:-scale-x-100"
          data-undo
          disabled={!editor.canUndo}
          onClick={editor.undo}
        />
        <Tool
          icon="redo"
          label={t('redo')}
          hint="Ctrl+Shift+Z"
          className="rtl:-scale-x-100"
          data-redo
          disabled={!editor.canRedo}
          onClick={editor.redo}
        />
      </div>

      {/* middle: the screen the page is shown on */}
      <div
        className="hidden items-center gap-0.5 rounded-xl border border-line p-0.5 sm:flex"
        role="group"
        aria-label={t('preview.size')}
      >
        {(['desktop', 'tablet', 'phone'] as const).map((d) => (
          <Tool
            key={d}
            icon={d}
            label={t(`preview.${d}`)}
            className="!h-8 !w-10"
            aria-pressed={device === d}
            data-device={d}
            onClick={() => props.onDevice(d)}
          />
        ))}
      </div>

      {/* end: language, saving, publishing */}
      <div className="flex flex-wrap items-center gap-1">
        <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label={t('preview.lang')}>
          {languages.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={pageLang === l}
              data-preview-lang={l}
              className="rounded-md px-2.5 py-1 aria-pressed:bg-raised aria-pressed:text-gold"
              onClick={() => props.onLang(l)}
            >
              {l === 'en' ? 'EN' : 'عربي'}
            </button>
          ))}
        </div>
        <Tool
          icon="layers"
          label={t('navigator.title')}
          aria-pressed={props.navigatorOpen}
          data-navigator-toggle
          onClick={props.onNavigator}
        />
        {saveState === 'conflict' ? (
          <span role="alert" className="flex items-center gap-2 px-2 text-danger" data-save-state={saveState}>
            {t('save.conflict')}
            <button type="button" className="underline" onClick={() => window.location.reload()}>
              {t('save.reload')}
            </button>
          </span>
        ) : (
          <span
            role="status"
            data-save-state={saveState}
            className={`px-1.5 text-xs whitespace-nowrap ${saveState === 'saved' ? 'text-ok' : saveState === 'invalid' || saveState === 'error' ? 'text-danger' : 'text-muted'}`}
          >
            {t(`save.${saveState}`)}
          </span>
        )}
        <button
          type="button"
          data-save-draft
          className="btn-ghost hidden !px-3 !py-1.5 xl:inline-flex"
          disabled={saveState === 'saved' || saveState === 'conflict'}
          onClick={() => void editor.flush()}
        >
          {t('save.draft')}
        </button>
        <a
          href={props.previewUrl}
          target="_blank"
          rel="noopener"
          data-live-preview
          className="btn-ghost hidden !px-3 !py-1.5 lg:inline-flex"
        >
          {t('preview.open')}
        </a>
        <button
          type="button"
          data-publish
          className="btn !px-4 !py-1.5"
          disabled={props.publishing}
          onClick={props.onPublish}
        >
          {t('publish')}
        </button>
      </div>
    </header>
  );
}
