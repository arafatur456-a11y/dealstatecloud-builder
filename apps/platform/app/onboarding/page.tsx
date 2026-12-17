import type { Metadata } from 'next';
import { dictionary } from '../../lib/i18n';
import { getT } from '../../lib/lang';
import { requireUser } from '../../lib/session';
import { listTemplates } from '../../lib/templates';
import { createSiteAction } from '../actions';
import { Wizard } from '../components/wizard';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('onboarding.title') };
}

export default async function OnboardingPage() {
  const user = await requireUser();
  const { lang } = await getT();
  return (
    <Wizard t={dictionary(lang)} lang={lang} email={user.email} templates={listTemplates()} action={createSiteAction} />
  );
}
