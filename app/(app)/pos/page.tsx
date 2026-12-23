import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Customer, VMenuAvailability, VProductStock } from '@/lib/types/database';
import { PosTerminal } from './terminal';

export const metadata = { title: 'Point of Sale' };
export const dynamic = 'force-dynamic';

export default async function PosPage() {
  const session = await requireTenant('/pos');
  const supabase = await createClient();
  const isRestaurant = session.tenant.business_type === 'restaurant';

  const [productsRes, menuRes, customersRes] = await Promise.all([
    supabase
      .from('v_product_stock')
      .select('*')
      .eq('is_active', true)
      .neq('product_kind', 'menu_item')
      .order('name', { ascending: true })
      .limit(500),
    isRestaurant
      ? supabase.from('v_menu_availability').select('*').order('name', { ascending: true })
      : Promise.resolve({ data: [] as VMenuAvailability[] }),
    supabase
      .from('customers')
      .select('*')
      .eq('is_active', true)
      .order('name', { ascending: true })
      .limit(500),
  ]);

  return (
    <PosTerminal
      businessType={session.tenant.business_type}
      products={(productsRes.data as VProductStock[] | null) ?? []}
      menu={(menuRes.data as VMenuAvailability[] | null) ?? []}
      customers={(customersRes.data as Customer[] | null) ?? []}
      settings={{
        fefoStrict: session.settings?.fefo_strict ?? false,
        blockExpired: session.settings?.block_expired_sales ?? true,
        showLocation: session.settings?.show_location_in_pos ?? true,
        bakiEnabled: session.settings?.baki_enabled ?? true,
        receiptWidth: session.settings?.receipt_width ?? '80mm',
        receiptFooterEn: session.settings?.receipt_footer_en ?? '',
        receiptFooterBn: session.settings?.receipt_footer_bn ?? '',
        whatsappNumber: session.settings?.whatsapp_number ?? '',
      }}
      shop={{
        name: session.tenant.name,
        phone: session.tenant.phone,
        address: session.tenant.address,
      }}
    />
  );
}
