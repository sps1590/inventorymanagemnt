import Link from 'next/link';
import { requireSuperAdmin } from '@/lib/auth/session';
import { getTranslations } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LanguageSwitcher } from '@/components/app/language-switcher';
import { ShieldCheck, FlaskConical, LayoutDashboard } from 'lucide-react';

export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Redirects a non-admin before any data is fetched. Every nested page
  // re-checks independently — this layout is convenience, not the control.
  const { session } = await requireSuperAdmin();
  const { t } = await getTranslations();

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4">
          <Link href="/super-admin" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">
                {t.superAdmin.title}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {session.email}
              </span>
            </span>
          </Link>

          <Badge variant="danger" size="sm" className="hidden sm:inline-flex">
            {t.settings.roles.super_admin}
          </Badge>

          <div className="ms-auto flex items-center gap-1.5">
            <LanguageSwitcher variant="pill" />
            <Button asChild variant="outline" size="sm">
              <Link href="/test-panel">
                <FlaskConical className="size-4" />
                <span className="hidden sm:inline">{t.nav.testPanel}</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard">
                <LayoutDashboard className="size-4" />
                <span className="hidden sm:inline">{t.nav.dashboard}</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="p-3 sm:p-5">{children}</main>
    </div>
  );
}
