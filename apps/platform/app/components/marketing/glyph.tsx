import type { IconName } from '../../../lib/catalog';

const PATHS: Record<IconName, string> = {
  // Building with a chart line: the ERP.
  erp: 'M4 20V6l6-3v17M10 20h10V9l-10-3M7 9h.01M7 13h.01M7 17h.01M14 12l2-2 2 2M14 16h4',
  // Browser window with a cursor: the builder.
  builder: 'M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01M12 13l6 2.5-2.5 1L14.5 19z',
  // Stacked pages: templates.
  templates: 'M7 3h11v14H7zM4 6v15h11M10 7h5M10 10h5M10 13h3',
  // Palette: themes.
  themes:
    'M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.6 0-1.2-1-1.6-1-2.7 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3zM7.5 11h.01M10 7h.01M14.5 7h.01',
  // Two arrows: lead sync.
  leads: 'M4 8h13l-3-3M20 16H7l3 3',
  plus: 'M12 5v14M5 12h14',
};

export function Glyph({ name, className = 'size-6' }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
