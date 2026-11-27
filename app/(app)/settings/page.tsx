import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Profile } from '@/lib/types/database';
import { SettingsView } from './view';

export const metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const session = await requireTenant('/settings');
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
