import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/app/shell';
import { PasswordPrompt } from '@/components/app/password-prompt';
import { OfflineProvider } from '@/lib/offline/provider';
import type { Permissions } from '@/lib/types/database';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireTenant();
  const supabase = await createClient();

  const { count: alertCount } = await supabase
    .from('alerts')
    .select('id', { count: 'exact', head: true })
    .is('resolved_at', null)
    .in('severity', ['critical', 'warning']);

  return (
    <OfflineProvider tenantId={session.tenant.id}>
      <AppShell
        user={{
          name: session.profile.full_name ?? session.email ?? 'User',
          email: session.email ?? '',
          role: session.profile.role,
          isSuperAdmin: session.isSuperAdmin,
          // Drives which nav entries appear. RLS still decides what the pages
          // return; this only avoids offering a link that would be refused.
          permissions: (session.profile.permissions ?? {}) as Permissions,
        }}
        tenant={{
          name: session.tenant.name,
          businessType: session.tenant.business_type,
          planName: session.plan?.name_en ?? null,
          trialDaysLeft: session.trialDaysLeft,
        }}
        alertCount={alertCount ?? 0}
      >
        {/*
          Shown once per visit while the account is still on the password it
          was handed. It never blocks anything — see the component.
        */}
        <PasswordPrompt active={session.profile.must_change_password === true} />
        {children}
      </AppShell>
    </OfflineProvider>
  );
}
