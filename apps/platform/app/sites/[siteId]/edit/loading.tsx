import { getT } from '../../../../lib/lang';
import { builderT } from '../../../../lib/builder-i18n';
import { CanvasCover } from '../../../components/builder/canvas-cover';

/** The editor's outline, shown at once while the site is read. */
export default async function Loading() {
  const { lang } = await getT();
  const t = builderT(lang);
  const words = { loading: t('canvas.loading'), slow: '', failed: '', retry: '' };
  return (
    <div className="fixed inset-0 z-40 grid grid-rows-[3.25rem_1fr] bg-ink" data-builder-loading>
      <div className="border-b border-line bg-panel" />
      <div className="flex min-h-0 flex-col-reverse lg:flex-row">
        <div className="hidden w-[19.5rem] animate-pulse content-start gap-3 border-e border-line bg-panel p-4 motion-reduce:animate-none lg:grid">
          {Array.from({ length: 8 }, (_, n) => (
            <span key={n} className="h-12 rounded-xl bg-raised" />
          ))}
        </div>
        <div className="relative min-h-0 flex-1 bg-[#0b0d12] p-2 lg:p-3">
          <div className="relative size-full overflow-hidden">
            <CanvasCover words={words} trouble={null} onRetry={undefined} />
          </div>
        </div>
      </div>
    </div>
  );
}
