/** /builder: opens the editor on the site worked on last, or starts a first site. */
import { redirect } from 'next/navigation';
import { getDb } from '../../lib/db/index';
import { requireUser } from '../../lib/session';
import { listSites } from '../../lib/sites';

export default async function BuilderPage() {
  const user = await requireUser();
  const [latest] = await listSites(getDb(), user.id);
  redirect(latest ? `/sites/${latest.id}/edit` : '/onboarding');
}
