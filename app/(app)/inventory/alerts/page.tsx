import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Alert, VExpiryWatch } from '@/lib/types/database';
import { AlertsView } from './view';

export const metadata = { title: 'Alerts' };
export const dynamic = 'force-dynamic';

export default async function AlertsPage() {
  await requireTenant('/inventory/alerts');
  const supabase = await createClient();

  const [alertsRes, expiryRes] = await Promise.all([
    supabase
      .from('alerts')
      .select('*')
      .is('resolved_at', null)
      .order('severity', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('v_expiry_watch')
      .select('*')
      .neq('expiry_bucket', 'ok')
      .order('days_left', { ascending: true }),
  ]);

  return (
    <AlertsView
      alerts={(alertsRes.data as Alert[] | null) ?? []}
      expiry={(expiryRes.data as VExpiryWatch[] | null) ?? []}
    />
  );
}
