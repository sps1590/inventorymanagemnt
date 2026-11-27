import { requireSuperAdmin } from '@/lib/auth/session';
import { hasServiceRole } from '@/lib/supabase/server';
import { getTranslations } from '@/lib/i18n';
import { InlineNotice } from '@/components/app/common';
import type {
  Addon,
  DemoAccount,
  Plan,
  PlatformMetrics,
  PlatformSetting,
  PlatformTenantRow,
  TenantAddon,
} from '@/lib/types/database';
import { SuperAdminView } from './view';

export const metadata = { title: 'Super Admin' };
export const dynamic = 'force-dynamic';

export default async function SuperAdminPage() {
  const { admin } = await requireSuperAdmin();
  const { t } = await getTranslations();

  if (!hasServiceRole()) {
    return (
      <InlineNotice tone="danger" title={t.superAdmin.notConfigured}>
        {t.superAdmin.notConfiguredHelp}
      </InlineNotice>
    );
  }

  // The service-role client is used only after requireSuperAdmin() has proved
  // the caller's identity from their own session.
  const [metricsRes, tenantsRes, plansRes, addonsRes, demoRes, settingsRes, pendingRes] =
    await Promise.all([
      admin.rpc('platform_metrics'),
      admin.rpc('platform_tenants'),
      admin.from('plans').select('*').order('sort_order', { ascending: true }),
      admin.from('addons').select('*').order('sort_order', { ascending: true }),
      admin.from('demo_accounts').select('*').order('role', { ascending: false }),
      admin.from('platform_settings').select('*').order('key', { ascending: true }),
      admin.from('tenant_addons').select('*').order('requested_at', { ascending: false }),
    ]);

  return (
    <SuperAdminView
      metrics={(metricsRes.data as unknown as PlatformMetrics | null) ?? null}
      tenants={(tenantsRes.data as PlatformTenantRow[] | null) ?? []}
      plans={(plansRes.data as Plan[] | null) ?? []}
      addons={(addonsRes.data as Addon[] | null) ?? []}
      demoAccounts={(demoRes.data as DemoAccount[] | null) ?? []}
      platformSettings={(settingsRes.data as PlatformSetting[] | null) ?? []}
      tenantAddons={(pendingRes.data as TenantAddon[] | null) ?? []}
    />
  );
}
