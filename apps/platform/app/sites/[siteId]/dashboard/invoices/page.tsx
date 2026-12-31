import { getDb } from '../../../../../lib/db/index';
import { loadDash } from '../../../../../lib/dashboard/load';
import { listInvoices, listPackages } from '../../../../../lib/dashboard/store';
import { Invoices } from '../../../../components/dashboard/billing';

export default async function InvoicesPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  await loadDash(siteId);
  const [packages, invoices] = await Promise.all([listPackages(getDb(), siteId), listInvoices(getDb(), siteId)]);
  // The day in Riyadh, where the invoices are due.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
  return <Invoices invoices={invoices} packages={packages} today={today} canSample={!packages.length} />;
}
