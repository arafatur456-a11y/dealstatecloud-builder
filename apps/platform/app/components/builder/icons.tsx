/** Line drawings for the builder's buttons and widgets (24 × 24, one path each). */
const PATHS = {
  heading: 'M6 4v16M18 4v16M6 12h12',
  text: 'M4 6h16M4 11h16M4 16h10',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9h.01',
  button: 'M3 8h18v8H3zM8 12h8',
  spacer: 'M4 4h16M4 20h16M12 8v8M9 10l3-3 3 3M9 14l3 3 3-3',
  divider: 'M3 12h18M7 7h10M7 17h10',
  iconBox: 'M4 4h16v16H4zM12 8l1.2 2.5 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  slider: 'M7 5h10v14H7zM3 8v8M21 8v8',
  home: 'M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6',
  form: 'M5 3h14v18H5zM8 7h8M8 11h8M8 16h5',
  person: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 4-7 8-7s8 2 8 7',
  numbers: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  masonry: 'M4 4h7v10H4zM13 4h7v6h-7zM4 16h7v4H4zM13 12h7v8h-7z',
  calculator: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
  chart: 'M4 4v16h16M7 15l4-5 3 3 5-7',
  hero: 'M3 5h18v14H3zM7 10h10M9 14h6',
  columns2: 'M4 5h7v14H4zM13 5h7v14h-7z',
  columns3: 'M3 5h5v14H3zM9.5 5h5v14h-5zM16 5h5v14h-5z',
  split: 'M4 5h7v14H4zM14 8h6M14 12h6M14 16h4',
  quote: 'M5 17c3 0 4-3 4-6V7H4v5h4M14 17c3 0 4-3 4-6V7h-5v5h4',
  services: 'M5 6h.01M9 6h11M5 12h.01M9 12h11M5 18h.01M9 18h11',
  price: 'M12 3v18M16 7H10a2.5 2.5 0 000 5h4a2.5 2.5 0 010 5H7',
  blog: 'M4 4h16v16H4zM7 8h10M7 12h4M7 16h4M14 12h3v4h-3z',
  question: 'M9 9a3 3 0 116 0c0 2-3 2-3 5M12 18h.01M12 22a10 10 0 100-20 10 10 0 000 20z',
  megaphone: 'M4 10v4h4l8 5V5L8 10zM19 9c1 2 1 4 0 6',
  footer: 'M3 4h18v16H3zM3 14h18M7 17h2M12 17h2M17 17h1',
  section: 'M4 5h16v5H4zM4 14h16v5H4z',
  plus: 'M12 5v14M5 12h14',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3',
  desktop: 'M3 4h18v12H3zM8 20h8M12 16v4',
  tablet: 'M6 3h12v18H6zM11 18h2',
  phone: 'M8 3h8v18H8zM11 18h2',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 100-4 2 2 0 000 4zM8 19a2 2 0 100-4 2 2 0 000 4z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M4 4l16 16M9 5.5A10 10 0 0122 12s-1 2-3 4M6 7c-3 2-4 5-4 5s4 7 10 7a9 9 0 004-1',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  panel: 'M3 4h18v16H3zM9 4v16',
  check: 'M5 13l4 4L19 7',
  alignStart: 'M4 6h16M4 11h10M4 16h13',
  alignCenter: 'M4 6h16M7 11h10M6 16h12',
  alignEnd: 'M4 6h16M10 11h10M7 16h13',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = 'size-5' }: { name: IconName | (string & {}); className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name as IconName] ?? PATHS.section} />
    </svg>
  );
}
