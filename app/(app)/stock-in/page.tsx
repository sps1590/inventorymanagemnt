import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { activeOcrProvider } from '@/lib/ocr';
import type {
  LocationRow,
  Product,
  PurchaseInvoice,
  Vendor,
} from '@/lib/types/database';
import { StockInView } from './view';

export const metadata = { title: 'Stock In' };
export const dynamic = 'force-dynamic';

export default async function StockInPage() {
  await requireTenant('/stock-in');
  const supabase = await createClient();

  const [draftsRes, vendorsRes, locationsRes, productsRes] = await Promise.all([
    supabase
      .from('purchase_invoices')
      .select('*')
      .eq('status', 'draft')
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('vendors')
      .select('*')
      .eq('is_active', true)
      .order('company_name', { ascending: true }),
    supabase
      .from('locations')
      .select('*')
      .eq('is_active', true)
      .order('full_path', { ascending: true }),
    supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('name', { ascending: true })
      .limit(2000),
  ]);

  return (
    <StockInView
      provider={activeOcrProvider()}
      drafts={(draftsRes.data as PurchaseInvoice[] | null) ?? []}
      vendors={(vendorsRes.data as Vendor[] | null) ?? []}
      locations={(locationsRes.data as LocationRow[] | null) ?? []}
      products={(productsRes.data as Product[] | null) ?? []}
    />
  );
}
