import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { Employee, Profile } from '@/lib/types/database';
import { EmployeesView } from './view';

export const metadata = { title: 'Employees' };
export const dynamic = 'force-dynamic';

export default async function EmployeesPage() {
  const session = await requireTenant('/employees');
  const supabase = await createClient();

  const [employeesRes, profilesRes] = await Promise.all([
    supabase
      .from('employees')
      .select('*')
      .order('is_active', { ascending: false })
      .order('full_name', { ascending: true }),
    // Logins in this shop, so an employee record can be attached to one.
    supabase.from('profiles').select('*').order('full_name', { ascending: true }),
  ]);

  return (
    <EmployeesView
      employees={(employeesRes.data as Employee[] | null) ?? []}
      profiles={(profilesRes.data as Profile[] | null) ?? []}
      myProfileId={session.profile.id}
      shopName={session.tenant.name}
      myRole={session.profile.role}
      myPermissions={(session.profile.permissions ?? {}) as Record<string, boolean>}
    />
  );
}
