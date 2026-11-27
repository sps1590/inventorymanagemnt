import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { getTranslations } from '@/lib/i18n';
import { OnboardingWizard } from './wizard';

export const metadata = { title: 'Set up your shop' };

export default async function OnboardingPage() {
  const session = await getSession();

  if (!session) redirect('/login?next=%2Fonboarding');
  if (session.isSuperAdmin) redirect('/super-admin');
  if (session.tenant) redirect('/dashboard');

  const { t } = await getTranslations();

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-8 dark:bg-slate-950">
      <div className="w-full max-w-2xl">
        <header className="mb-6 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{t.onboarding.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.onboarding.subtitle}</p>
        </header>
        <OnboardingWizard defaultPhone={session.profile.phone ?? ''} />
      </div>
    </div>
  );
}
