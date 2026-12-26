import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { dictionary } from '../../lib/i18n';
import { getT } from '../../lib/lang';
import { knownTemplate } from '../../lib/marketing';
import { currentUser } from '../../lib/session';
import { signIn } from '../actions';
import { AuthForm } from '../components/auth-form';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('auth.signIn.title') };
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const template = knownTemplate((await searchParams).template);
  if (await currentUser()) redirect(template ? `/onboarding?template=${template}` : '/dashboard');
  const { lang, t } = await getT();
  return (
    <section className="mx-auto max-w-md py-8">
      <div className="card">
        <h1 className="mb-6 text-2xl font-semibold">{t('auth.signIn.title')}</h1>
        <AuthForm mode="sign-in" action={signIn} t={dictionary(lang)} template={template} />
      </div>
    </section>
  );
}
