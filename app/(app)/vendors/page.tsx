import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { PurchaseInvoice, Vendor } from '@/lib/types/database';
import { VendorsView } from './view';

export const metadata = { title: 'Vendors' };
export const dynamic = 'force-dynamic';

export default async function VendorsPage() {
  await requireTenant('/vendors');
  const supabase = await createClient();

  const [vendorsRes, invoicesRes] = await Promise.all([
    supabase.from('vendors').select('*').order('company_name', { ascending: true }),
    supabase
      .from('purchase_invoices')
      .select('*')
      .eq('status', 'posted')
      .order('invoice_date', { ascending: false })
      .limit(100),
  ]);

  return (
    <VendorsView
      vendors={(vendorsRes.data as Vendor[] | null) ?? []}
      invoices={(invoicesRes.data as PurchaseInvoice[] | null) ?? []}
    />
  );
}
