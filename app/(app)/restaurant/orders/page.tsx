import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type {
  Customer,
  RestaurantOrder,
  RestaurantOrderItem,
  RestaurantTable,
  VMenuAvailability,
} from '@/lib/types/database';
import { OrdersView } from './view';

export const metadata = { title: 'Orders / KOT' };
export const dynamic = 'force-dynamic';

export default async function RestaurantOrdersPage() {
  await requireTenant('/restaurant/orders');
  const supabase = await createClient();

  const [ordersRes, itemsRes, tablesRes, menuRes, customersRes] = await Promise.all([
    supabase
      .from('restaurant_orders')
      .select('*')
      .not('status', 'in', '("billed","canceled")')
      .order('opened_at', { ascending: false })
      .limit(60),
    supabase.from('restaurant_order_items').select('*').order('created_at', { ascending: true }),
    supabase
      .from('restaurant_tables')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase.from('v_menu_availability').select('*').order('name', { ascending: true }),
    supabase
      .from('customers')
      .select('*')
      .eq('is_active', true)
      .order('name', { ascending: true }),
  ]);

  const orders = (ordersRes.data as RestaurantOrder[] | null) ?? [];
  const openIds = new Set(orders.map((o) => o.id));

  return (
    <OrdersView
      orders={orders}
      items={((itemsRes.data as RestaurantOrderItem[] | null) ?? []).filter((i) =>
        openIds.has(i.order_id),
      )}
      tables={(tablesRes.data as RestaurantTable[] | null) ?? []}
      menu={(menuRes.data as VMenuAvailability[] | null) ?? []}
      customers={(customersRes.data as Customer[] | null) ?? []}
    />
  );
}
