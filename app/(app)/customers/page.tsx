import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Customer } from '@/lib/types/database';
import { CustomersView } from './view';

export const metadata = { title: 'Customers' };
export const dynamic = 'force-dynamic';

export default async function CustomersPage() {
  const session = await requireTenant('/customers');
  const supabase = await createClient();

  const { data } = await supabase
    .from('customers')
    .select('*')
    .order('name', { ascending: true });

  return (
    <CustomersView
      customers={(data as Customer[] | null) ?? []}
      defaultCreditLimit={Number(session.settings?.baki_default_limit ?? 0)}
    />
  );
}
