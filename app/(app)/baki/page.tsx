import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type {
  Customer,
  VBakiAging,
  VBakiCollectionDaily,
} from '@/lib/types/database';
import { BakiOverview } from './overview';

export const metadata = { title: 'Baki Tally Khata' };
export const dynamic = 'force-dynamic';

export default async function BakiPage() {
  const session = await requireTenant('/baki');
  const supabase = await createClient();

  const since = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);

  const [agingRes, collectionRes, customersRes] = await Promise.all([
    supabase.from('v_baki_aging').select('*').order('total_due', { ascending: false }),
    supabase
      .from('v_baki_collection_daily')
      .select('*')
      .gte('collection_date', since)
      .order('collection_date', { ascending: true }),
    supabase
      .from('customers')
      .select('*')
      .eq('is_active', true)
      .order('name', { ascending: true }),
  ]);

  return (
    <BakiOverview
      aging={(agingRes.data as VBakiAging[] | null) ?? []}
      collections={(collectionRes.data as VBakiCollectionDaily[] | null) ?? []}
      customers={(customersRes.data as Customer[] | null) ?? []}
      notificationsEnabled={Boolean(session.features.baki_notifications)}
    />
  );
}
