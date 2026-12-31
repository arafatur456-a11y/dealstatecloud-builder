import { builderT, type BuilderKey } from '../../../../../lib/builder-i18n';
import { loadDash } from '../../../../../lib/dashboard/load';
import { Transfer } from '../../../../components/dashboard/transfer';

export default async function TransferPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { config, lang } = await loadDash(siteId);
  const t = builderT(lang);
  return (
    <Transfer
      pages={Object.keys(config.pages).map((page) => ({ value: page, label: t(`page.${page}` as BuilderKey) }))}
    />
  );
}
