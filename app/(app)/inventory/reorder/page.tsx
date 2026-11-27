import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { VDeadStock, VReorderList } from '@/lib/types/database';
import { ReorderView } from './view';

export const metadata = { title: 'To-Buy List' };
export const dynamic = 'force-dynamic';

export default async function ReorderPage() {
  await requireTenant('/inventory/reorder');
  const supabase = await createClient();

  const [reorderRes, deadRes] = await Promise.all([
    supabase.from('v_reorder_list').select('*').order('est_cost', { ascending: false }),
    supabase.from('v_dead_stock').select('*').order('capital_tied', { ascending: false }),
  ]);

  return (
    <ReorderView
      rows={(reorderRes.data as VReorderList[] | null) ?? []}
      deadStock={(deadRes.data as VDeadStock[] | null) ?? []}
    />
  );
}
