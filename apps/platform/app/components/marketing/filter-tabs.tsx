import Link from 'next/link';

interface Props {
  label: string;
  base: string;
  current: string;
  tabs: { id: string; label: string; count?: number }[];
}

/** Filters as links (?filter=…): they work without script and each view has its own address. */
export function FilterTabs({ label, base, current, tabs }: Props) {
  return (
    <nav aria-label={label} className="-mx-5 overflow-x-auto px-5">
      <ul className="flex w-max gap-2">
        {tabs.map((tab) => {
          const active = tab.id === current;
          return (
            <li key={tab.id}>
              <Link
                href={tab.id === 'all' ? base : `${base}?filter=${tab.id}`}
                aria-current={active ? 'page' : undefined}
                scroll={false}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
                  active
                    ? 'border-gold bg-gold text-ink font-semibold'
                    : 'border-line text-muted hover:border-gold hover:text-gold-strong'
                }`}
              >
                {tab.label}
                {tab.count !== undefined ? (
                  <span className={`text-xs ${active ? 'text-ink/75' : 'text-muted/80'}`}>{tab.count}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
