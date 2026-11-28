import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type {
  LocationRow,
  OcrDocument,
  Product,
  PurchaseInvoice,
  Vendor,
} from '@/lib/types/database';
import { ScanHistoryView } from './view';

export const metadata = { title: 'Scan History' };
export const dynamic = 'force-dynamic';

export default async function ScanHistoryPage() {
  await requireTenant('/stock-in/history');
  const supabase = await createClient();

  const [docsRes, invoicesRes, vendorsRes, locationsRes, productsRes] = await Promise.all([
    supabase
      .from('ocr_documents')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    // The draft or posted invoice each scan produced. Joining in the client
    // keeps the query simple and the row count here is small.
    supabase
      .from('purchase_invoices')
      .select('*')
      .not('ocr_document_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200),
    // `vendors` has company_name, not name. Ordering by a column that does
    // not exist fails the whole request, which showed up as every vendor
    // reading "—" rather than as an error.
    supabase.from('vendors').select('*').order('company_name', { ascending: true }),
    supabase.from('locations').select('*').order('name', { ascending: true }),
    supabase.from('products').select('*').order('name', { ascending: true }).limit(2000),
  ]);

  return (
    <ScanHistoryView
      documents={(docsRes.data as OcrDocument[] | null) ?? []}
      invoices={(invoicesRes.data as PurchaseInvoice[] | null) ?? []}
      vendors={(vendorsRes.data as Vendor[] | null) ?? []}
      locations={(locationsRes.data as LocationRow[] | null) ?? []}
      products={(productsRes.data as Product[] | null) ?? []}
    />
  );
}
