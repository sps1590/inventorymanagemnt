import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type {
  VBakiCollectionDaily,
  VPnlMonthly,
  VProductStock,
  VPurchaseSummary,
  VSalesDaily,
  VTopProducts,
} from '@/lib/types/database';
import { ReportsView } from './view';

export const metadata = { title: 'Reports' };
export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const session = await requireTenant('/reports');
  const supabase = await createClient();

  const since = new Date(Date.now() - 89 * 86_400_000).toISOString().slice(0, 10);

  const [salesRes, pnlRes, topRes, purchaseRes, collectionRes, stockRes] = await Promise.all([
    supabase
      .from('v_sales_daily')
      .select('*')
      .gte('sale_date', since)
      .order('sale_date', { ascending: true }),
    supabase.from('v_pnl_monthly').select('*').order('period', { ascending: true }),
    supabase
      .from('v_top_products')
      .select('*')
      .order('revenue', { ascending: false })
      .limit(20),
    supabase.from('v_purchase_summary').select('*').order('period', { ascending: false }),
    supabase
      .from('v_baki_collection_daily')
      .select('*')
      .gte('collection_date', since)
      .order('collection_date', { ascending: true }),
    supabase.from('v_product_stock').select('*').eq('is_active', true),
  ]);

  return (
    <ReportsView
      myRole={session.profile.role}
      myPermissions={(session.profile.permissions ?? {}) as Record<string, boolean>}
      sales={(salesRes.data as VSalesDaily[] | null) ?? []}
      pnl={(pnlRes.data as VPnlMonthly[] | null) ?? []}
      topProducts={(topRes.data as VTopProducts[] | null) ?? []}
      purchases={(purchaseRes.data as VPurchaseSummary[] | null) ?? []}
      collections={(collectionRes.data as VBakiCollectionDaily[] | null) ?? []}
      stock={(stockRes.data as VProductStock[] | null) ?? []}
    />
  );
}
