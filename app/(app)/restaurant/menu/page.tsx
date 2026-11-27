import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import type { VMenuAvailability } from '@/lib/types/database';
import { MenuView } from './view';

export const metadata = { title: 'Menu' };
export const dynamic = 'force-dynamic';

export default async function MenuPage() {
  await requireTenant('/restaurant/menu');
  const supabase = await createClient();

  const { data } = await supabase
    .from('v_menu_availability')
    .select('*')
    .order('name', { ascending: true });

  return <MenuView items={(data as VMenuAvailability[] | null) ?? []} />;
}
