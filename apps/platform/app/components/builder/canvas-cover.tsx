/** What is seen in place of the page while it opens: its outline, and after a while a way to open it again. */

export interface CoverWords {
  loading: string;
  slow: string;
  failed: string;
  retry: string;
}

const bar = 'rounded bg-black/10';

export function PageSkeleton() {
  return (
    <div aria-hidden className="grid size-full content-start gap-6 overflow-hidden rounded-lg bg-white p-6">
      <div className="flex items-center justify-between">
        <span className={`${bar} h-6 w-28`} />
        <span className={`${bar} hidden h-4 w-72 sm:block`} />
        <span className={`${bar} h-8 w-24`} />
      </div>
      <div className={`${bar} grid h-72 content-end gap-3 p-8`}>
        <span className={`${bar} h-8 w-2/3`} />
        <span className={`${bar} h-4 w-1/2`} />
      </div>
      <div className="grid grid-cols-3 gap-5">
        {[0, 1, 2].map((n) => (
          <div key={n} className="grid gap-3">
            <span className={`${bar} h-36`} />
            <span className={`${bar} h-4 w-3/4`} />
            <span className={`${bar} h-3 w-1/2`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CanvasCover({
  words,
  trouble,
  onRetry,
}: {
  words: CoverWords;
  trouble: 'slow' | 'failed' | null;
  onRetry: (() => void) | undefined;
}) {
  return (
    <div data-canvas-cover={trouble ?? 'loading'} className="absolute inset-0">
      <div className={trouble ? 'size-full' : 'size-full animate-pulse motion-reduce:animate-none'}>
        <PageSkeleton />
      </div>
      <div className="absolute inset-0 grid place-items-center p-4">
        <div className="grid justify-items-center gap-3 rounded-xl border border-line bg-panel px-5 py-3 text-center text-sm text-fg shadow-2xl">
          <p role={trouble === 'failed' ? 'alert' : 'status'}>{trouble ? words[trouble] : words.loading}</p>
          {trouble ? (
            <button type="button" className="btn !py-1.5 text-sm" data-canvas-retry onClick={onRetry}>
              {words.retry}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
