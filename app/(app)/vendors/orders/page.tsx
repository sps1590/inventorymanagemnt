import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Product, Vendor, VendorOrder, VendorOrderItem } from '@/lib/types/database';
import { VendorOrdersView } from './view';

export const metadata = { title: 'MR/SR Orders' };
export const dynamic = 'force-dynamic';

export default async function VendorOrdersPage() {
  await requireTenant('/vendors/orders');
  const supabase = await createClient();

  const [ordersRes, itemsRes, vendorsRes, productsRes] = await Promise.all([
    supabase
      .from('vendor_orders')
      .select('*')
      .order('ordered_at', { ascending: false })
      .limit(100),
    supabase.from('vendor_order_items').select('*'),
    supabase
      .from('vendors')
      .select('*')
      .eq('is_active', true)
      .order('company_name', { ascending: true }),
    supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('name', { ascending: true })
      .limit(2000),
  ]);

  return (
    <VendorOrdersView
      orders={(ordersRes.data as VendorOrder[] | null) ?? []}
      items={(itemsRes.data as VendorOrderItem[] | null) ?? []}
      vendors={(vendorsRes.data as Vendor[] | null) ?? []}
      products={(productsRes.data as Product[] | null) ?? []}
    />
  );
}
