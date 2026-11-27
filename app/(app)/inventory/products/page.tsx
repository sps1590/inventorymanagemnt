import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Category, LocationRow, Unit, VProductStock } from '@/lib/types/database';
import { ProductsView } from './view';

export const metadata = { title: 'Products' };
export const dynamic = 'force-dynamic';

export default async function ProductsPage() {
  const session = await requireTenant('/inventory/products');
  const supabase = await createClient();

  const [stockRes, catsRes, locsRes, unitsRes] = await Promise.all([
    supabase.from('v_product_stock').select('*').order('name', { ascending: true }),
    supabase.from('categories').select('*').order('sort_order', { ascending: true }),
    supabase
      .from('locations')
      .select('*')
      .eq('is_active', true)
      .order('full_path', { ascending: true }),
    supabase.from('units').select('*').order('sort_order', { ascending: true }),
  ]);

  return (
    <ProductsView
      businessType={session.tenant.business_type}
      rows={(stockRes.data as VProductStock[] | null) ?? []}
      categories={(catsRes.data as Category[] | null) ?? []}
      locations={(locsRes.data as LocationRow[] | null) ?? []}
      units={(unitsRes.data as Unit[] | null) ?? []}
    />
  );
}
