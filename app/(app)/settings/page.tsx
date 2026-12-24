import { redirect } from 'next/navigation';
import { requireTenant } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import type { Permissions } from '@/lib/types/database';
import { createClient } from '@/lib/supabase/server';
import type { Profile } from '@/lib/types/database';
import { SettingsView } from './view';

export const metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const session = await requireTenant('/settings');

  /*
    Hiding the sidebar entry is not enough for this page.

    Everywhere else the rule is that the database refuses what the role may
    not do, and the UI simply does not offer it. That holds here for the
    saving — but the page also lists everyone in the shop with their email
    address, and reading it is the harm. Now that a salesman has a login and
    could type the address in, the page itself has to say no.
  */
  if (!can(session.profile.role, session.profile.permissions as Permissions, 'settings.manage')) {
    redirect('/dashboard');
  }

  const supabase = await createClient();

  const { data: team } = await supabase
    .from('profiles')
    .select('*')
    .eq('tenant_id', session.tenant.id)
    .order('created_at', { ascending: true });

  return (
    <SettingsView
      tenant={session.tenant}
      settings={session.settings}
      profile={session.profile}
      team={(team as Profile[] | null) ?? []}
    />
  );
}
