import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Employee, Expense, ExpenseCategory } from '@/lib/types/database';
import { ExpensesView } from './view';

export const metadata = { title: 'Expenses' };
export const dynamic = 'force-dynamic';

export default async function ExpensesPage() {
  const session = await requireTenant('/expenses');
  const supabase = await createClient();

  // Twelve months is enough to answer "what did I spend on electricity last
  // year?" without pulling a ledger that grows forever into one page.
  const since = new Date();
  since.setMonth(since.getMonth() - 12);

  const [expensesRes, categoriesRes, employeesRes] = await Promise.all([
    supabase
      .from('expenses')
      .select('*')
      .gte('spent_at', since.toISOString().slice(0, 10))
      .order('spent_at', { ascending: false })
      .limit(500),
    supabase
      .from('expense_categories')
      .select('*')
      .order('sort_order', { ascending: true }),
    supabase
      .from('employees')
      .select('*')
      .eq('is_active', true)
      .order('full_name', { ascending: true }),
  ]);

  return (
    <ExpensesView
      expenses={(expensesRes.data as Expense[] | null) ?? []}
      categories={(categoriesRes.data as ExpenseCategory[] | null) ?? []}
      employees={(employeesRes.data as Employee[] | null) ?? []}
      myRole={session.profile.role}
      myPermissions={(session.profile.permissions ?? {}) as Record<string, boolean>}
    />
  );
}
