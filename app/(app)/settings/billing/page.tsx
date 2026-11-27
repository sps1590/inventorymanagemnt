import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Addon, Plan, TenantAddon } from '@/lib/types/database';
import { BillingView } from './view';

export const metadata = { title: 'Billing & Plan' };
export const dynamic = 'force-dynamic';

export default async function BillingPage() {
  const session = await requireTenant('/settings/billing');
  const supabase = await createClient();

  const [plansRes, addonsRes, tenantAddonsRes] = await Promise.all([
    // RLS shows a tenant only the public plans; hidden paid plans stay hidden
    // until the Super Admin reveals them.
    supabase
      .from('plans')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase.from('addons').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('tenant_addons').select('*').eq('tenant_id', session.tenant.id),
  ]);

  return (
    <BillingView
      tenant={session.tenant}
      currentPlan={session.plan}
      trialDaysLeft={session.trialDaysLeft}
      features={session.features}
      plans={(plansRes.data as Plan[] | null) ?? []}
      addons={(addonsRes.data as Addon[] | null) ?? []}
      tenantAddons={(tenantAddonsRes.data as TenantAddon[] | null) ?? []}
    />
  );
}
