import Link from 'next/link';
import { requireSuperAdmin } from '@/lib/auth/session';
import { hasServiceRole } from '@/lib/supabase/server';
import { getTranslations } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { InlineNotice } from '@/components/app/common';
import { LanguageSwitcher } from '@/components/app/language-switcher';
import { FlaskConical, ShieldCheck } from 'lucide-react';
import type { DemoAccount, PlatformTenantRow } from '@/lib/types/database';
import { TestPanelView } from './view';

export const metadata = { title: 'QA Test Panel' };
export const dynamic = 'force-dynamic';

export default async function TestPanelPage() {
  const { admin, session } = await requireSuperAdmin();
  const { t } = await getTranslations();

  const enabled = process.env.NEXT_PUBLIC_ENABLE_TEST_PANEL === 'true';

  const shell = (children: React.ReactNode) => (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4">
          <Link href="/test-panel" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500 text-white">
              <FlaskConical className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-semibold leading-tight">
                {t.testPanel.title}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {session.email}
              </span>
            </span>
          </Link>
          <div className="ms-auto flex items-center gap-1.5">
            <LanguageSwitcher variant="pill" />
            <Button asChild variant="outline" size="sm">
              <Link href="/super-admin">
                <ShieldCheck className="size-4" />
                <span className="hidden sm:inline">{t.nav.superAdmin}</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="p-3 sm:p-5">{children}</main>
    </div>
  );

  if (!enabled) {
    return shell(
      <InlineNotice tone="warn" title={t.testPanel.disabled}>
        {t.testPanel.disabledHelp}
      </InlineNotice>,
    );
  }

  if (!hasServiceRole()) {
    return shell(
      <InlineNotice tone="danger" title={t.superAdmin.notConfigured}>
        {t.superAdmin.notConfiguredHelp}
      </InlineNotice>,
    );
  }

  const [tenantsRes, demoRes] = await Promise.all([
    admin.rpc('platform_tenants'),
    admin.from('demo_accounts').select('*').order('role', { ascending: false }),
  ]);

  return shell(
    <TestPanelView
      tenants={(tenantsRes.data as PlatformTenantRow[] | null) ?? []}
      demoAccounts={(demoRes.data as DemoAccount[] | null) ?? []}
    />,
  );
}
