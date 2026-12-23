/**
 * The receipt a customer opens from a WhatsApp message.
 *
 * The only screen in this app written for someone who does not work in the
 * shop and will never sign in. That shapes everything about it: no sidebar, no
 * session, no navigation back into a till they have no business seeing — just
 * the receipt, the same one the shop would have printed, and a print button.
 *
 * The sale id in the URL is the whole of the access control. It is a v4 UUID,
 * so it cannot be guessed, and `public_receipt` (migration 0023) is written to
 * return a receipt and nothing else — no cost price, no customer details, no
 * shelf locations. Anything added to that function is added to a public page.
 */

import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Receipt, type ReceiptData } from '@/components/pos/receipt';
import { PublicReceiptActions } from './actions';
import { getLocale } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

interface PublicReceipt {
  sale: ReceiptData;
  shop: { name: string; phone: string | null; address: string | null };
  receipt: { width: string; footer_en: string; footer_bn: string };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  // The invoice number is deliberately not in the title. A WhatsApp or browser
  // preview of this page can be seen by whoever is looking over the customer's
  // shoulder, and what they bought is their business.
  void params;
  return { title: 'Receipt', robots: { index: false, follow: false } };
}

export default async function PublicReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // A malformed id would make Postgres raise rather than return nothing, so
  // it is turned away here instead of becoming a 500.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('public_receipt', { p_sale: id });

  if (error || !data) notFound();

  const payload = data as unknown as PublicReceipt;
  if (!payload?.sale) notFound();

  const locale = await getLocale();
  const footer =
    locale === 'bn' ? payload.receipt.footer_bn : payload.receipt.footer_en;

  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 p-4 sm:py-10">
      <Receipt
        data={payload.sale}
        shop={payload.shop}
        width={payload.receipt.width}
        footer={footer || undefined}
      />
      <PublicReceiptActions />
    </main>
  );
}
