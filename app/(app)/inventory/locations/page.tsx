import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { LocationRow } from '@/lib/types/database';
import { LocationsView } from './view';

export const metadata = { title: 'Storage locations' };
export const dynamic = 'force-dynamic';

export default async function LocationsPage() {
  await requireTenant('/inventory/locations');
  const supabase = await createClient();

  const [locsRes, batchRes] = await Promise.all([
    supabase.from('locations').select('*').order('full_path', { ascending: true }),
    supabase
      .from('stock_batches')
      .select('location_id, qty_available, cost_price')
      .eq('is_active', true)
      .gt('qty_available', 0),
  ]);

  // Roll stock value up per location so the tree shows what is actually stored
  // where, not just the shelf names.
  const stockByLocation = new Map<string, { qty: number; value: number; batches: number }>();
  for (const b of (batchRes.data as Array<{
    location_id: string | null;
    qty_available: number;
    cost_price: number;
  }> | null) ?? []) {
    if (!b.location_id) continue;
    const prev = stockByLocation.get(b.location_id) ?? { qty: 0, value: 0, batches: 0 };
    stockByLocation.set(b.location_id, {
      qty: prev.qty + Number(b.qty_available),
      value: prev.value + Number(b.qty_available) * Number(b.cost_price),
      batches: prev.batches + 1,
    });
  }

  return (
    <LocationsView
      locations={(locsRes.data as LocationRow[] | null) ?? []}
      stock={Object.fromEntries(stockByLocation)}
    />
  );
}
