import { getDb } from '../../../../../lib/db/index';
import { loadDash } from '../../../../../lib/dashboard/load';
import { listInvoices, listPackages } from '../../../../../lib/dashboard/store';
import { Packages } from '../../../../components/dashboard/billing';

export default async function PackagesPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  await loadDash(siteId);
  const [packages, invoices] = await Promise.all([listPackages(getDb(), siteId), listInvoices(getDb(), siteId)]);
  return <Packages packages={packages} canSample={!invoices.length} />;
}
