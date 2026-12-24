import { requireTenant } from '@/lib/auth/session';
import { effectivePermissions } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';
import type {
  Permissions,
  DashboardSummary,
  VBakiAging,
  VSalesDaily,
  VTopProducts,
  Alert,
} from '@/lib/types/database';
import { DashboardView } from './view';

export const metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await requireTenant();
  const supabase = await createClient();

  const since = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);

  const [summaryRes, salesRes, topRes, agingRes, alertsRes] = await Promise.all([
    supabase.rpc('dashboard_summary', { p_tenant: session.tenant.id }),
    supabase
      .from('v_sales_daily')
      .select('*')
      .gte('sale_date', since)
      .order('sale_date', { ascending: true }),
    supabase
      .from('v_top_products')
      .select('*')
      .order('revenue', { ascending: false })
      .limit(6),
    supabase.from('v_baki_aging').select('*').order('total_due', { ascending: false }).limit(8),
    supabase
      .from('alerts')
      .select('*')
      .is('resolved_at', null)
      .order('severity', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  return (
    <DashboardView
      summary={(summaryRes.data as DashboardSummary | null) ?? null}
      sales={(salesRes.data as VSalesDaily[] | null) ?? []}
      topProducts={(topRes.data as VTopProducts[] | null) ?? []}
      aging={(agingRes.data as VBakiAging[] | null) ?? []}
      alerts={(alertsRes.data as Alert[] | null) ?? []}
      permissions={effectivePermissions(session.profile.role, session.profile.permissions as Permissions)}
    />
  );
}
