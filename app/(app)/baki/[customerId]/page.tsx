import { notFound } from 'next/navigation';
import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type {
  BakiReminder,
  BakiTransaction,
  Customer,
  Sale,
} from '@/lib/types/database';
import { CustomerLedger } from './ledger';

export const dynamic = 'force-dynamic';

export default async function BakiCustomerPage({
  params,
}: {
  params: Promise<{ customerId: string }>;
}) {
  const { customerId } = await params;
  const session = await requireTenant('/baki');
  const supabase = await createClient();

  const { data: customer } = await supabase
    .from('customers')
    .select('*')
    .eq('id', customerId)
    .maybeSingle();

  if (!customer) notFound();

  const [txnRes, salesRes, remindersRes] = await Promise.all([
    supabase
      .from('baki_transactions')
      .select('*')
      .eq('customer_id', customerId)
      .order('occurred_at', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('sales')
      .select('*')
      .eq('customer_id', customerId)
      .order('sold_at', { ascending: false })
      .limit(50),
    supabase
      .from('baki_reminders')
      .select('*')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  return (
    <CustomerLedger
      customer={customer as Customer}
      transactions={(txnRes.data as BakiTransaction[] | null) ?? []}
      sales={(salesRes.data as Sale[] | null) ?? []}
      reminders={(remindersRes.data as BakiReminder[] | null) ?? []}
      notificationsEnabled={Boolean(session.features.baki_notifications)}
      shop={{
        name: session.tenant.name,
        phone: session.tenant.phone,
        address: session.tenant.address,
      }}
    />
  );
}
