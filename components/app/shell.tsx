'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  ChefHat,
  ClipboardList,
  Clock,
  CreditCard,
  FlaskConical,
  HelpCircle,
  History,
  IdCard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  ScanLine,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { can } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/client';
import { cn, initials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { HelpButton } from '@/components/app/help-button';
import { LanguageSwitcher } from '@/components/app/language-switcher';
import { OfflineBadge } from '@/components/app/offline-badge';
import { clearCatalogue } from '@/lib/offline/store';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type {
  BusinessType,
  Locale,
  PermissionKey,
  Permissions,
  UserRole,
} from '@/lib/types/database';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { numberLocale } from '@/lib/i18n/locales';

export interface ShellUser {
  name: string;
  email: string;
  role: UserRole;
  isSuperAdmin: boolean;
  /** Overrides on top of the role; empty means "use the role defaults". */
  permissions?: Permissions;
}

export interface ShellTenant {
  name: string;
  businessType: BusinessType;
  planName: string | null;
  trialDaysLeft: number | null;
}

type NavKey = keyof Dictionary['nav'];

interface NavItem {
  href: string;
  key: NavKey;
  icon: React.ComponentType<{ className?: string }>;
  /**
   * Capability needed to use the destination. RLS is what actually protects
   * the data; this only stops the sidebar offering a cashier a page that will
   * refuse them, which reads as a broken app rather than a boundary.
   */
  requires?: PermissionKey;
  /** Business types this item applies to; omitted = all. */
  only?: BusinessType[];
  badgeCount?: number;
}

interface NavSection {
  group: NavKey | null;
  items: NavItem[];
}

function buildNav(
  businessType: BusinessType,
  alertCount: number,
  role: UserRole,
  permissions: Permissions,
): NavSection[] {
  const sections: NavSection[] = [
    {
      group: null,
      items: [
        { href: '/dashboard', key: 'dashboard', icon: LayoutDashboard },
        { href: '/pos', key: 'pos', icon: ShoppingCart },
        { href: '/baki', key: 'baki', icon: CreditCard, requires: 'baki.view' },
      ],
    },
    {
      group: 'inventory',
      items: [
        { href: '/inventory/products', key: 'products', icon: Package },
        { href: '/inventory/batches', key: 'batches', icon: Boxes },
        { href: '/inventory/locations', key: 'locations', icon: MapPin },
        {
          href: '/inventory/alerts',
          key: 'alerts',
          icon: AlertTriangle,
          badgeCount: alertCount,
        },
        { href: '/inventory/reorder', key: 'reorder', icon: ClipboardList },
      ],
    },
    {
      group: 'stockIn',
      items: [
        { href: '/stock-in', key: 'scanInvoice', icon: ScanLine, requires: 'purchase.scan' },
        { href: '/stock-in/history', key: 'scanHistory', icon: History, requires: 'purchase.scan' },
        { href: '/vendors', key: 'vendors', icon: Truck, requires: 'vendors.manage' },
        { href: '/vendors/orders', key: 'vendorOrders', icon: ClipboardList },
      ],
    },
    {
      group: 'restaurant',
      items: [
        { href: '/restaurant/menu', key: 'menu', icon: ChefHat, only: ['restaurant'] },
        { href: '/restaurant/orders', key: 'orders', icon: Clock, only: ['restaurant'] },
        { href: '/restaurant/recipes', key: 'recipes', icon: ChefHat, only: ['restaurant'] },
      ],
    },
    {
      group: null,
      items: [
        { href: '/customers', key: 'customers', icon: Users },
        { href: '/expenses', key: 'expenses', icon: Wallet, requires: 'expenses.view' },
        { href: '/employees', key: 'employees', icon: IdCard, requires: 'employees.manage' },
        { href: '/reports', key: 'reports', icon: BarChart3, requires: 'reports.view' },
        // The shop's own settings — its name, receipt and WhatsApp number.
        // A salesman has no business in here and, until staff could sign in
        // at all, nobody but the owner ever saw this entry.
        { href: '/settings', key: 'settings', icon: Settings, requires: 'settings.manage' },
        // No `requires`: the manual is the one page everyone should reach,
        // including a cashier who cannot open anything else on this list.
        { href: '/help', key: 'help', icon: HelpCircle },
      ],
    },
  ];

  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (i) =>
          (!i.only || i.only.includes(businessType)) &&
          (!i.requires || can(role, permissions, i.requires)),
      ),
    }))
    .filter((section) => section.items.length > 0);
}

function NavLinks({
  businessType,
  alertCount,
  role,
  permissions,
  onNavigate,
}: {
  businessType: BusinessType;
  alertCount: number;
  role: UserRole;
  permissions: Permissions;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const sections = React.useMemo(
    () => buildNav(businessType, alertCount, role, permissions),
    [businessType, alertCount, role, permissions],
  );

  return (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {sections.map((section, i) => (
        <div key={i} className="space-y-0.5">
          {section.group ? (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t.nav[section.group]}
            </p>
          ) : null}
          {section.items.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn('nav-link', active && 'nav-link-active')}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="flex-1 truncate">{t.nav[item.key]}</span>
                {item.badgeCount ? (
                  <Badge variant="danger" size="sm">
                    {item.badgeCount}
                  </Badge>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({
  user,
  tenant,
  alertCount,
  children,
}: {
  user: ShellUser;
  tenant: ShellTenant;
  alertCount: number;
  children: React.ReactNode;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const signOut = async () => {
    setSigningOut(true);

    /*
     * Drop this shop's catalogue off the device.
     *
     * These phones get shared — between a shopkeeper and their nephew, between
     * two shops in a family. Prices, stock and the customer list have no
     * business surviving a sign-out.
     *
     * The outbox is deliberately NOT cleared. Those are sales this shop made
     * and has not been paid for in its own books yet; deleting them because
     * somebody signed out would destroy real takings. They sit until someone
     * from the same shop signs in again, and only that shop's session can send
     * them.
     */
    await clearCatalogue();

    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const businessLabel: Record<BusinessType, string> = {
    grocery: t.onboarding.grocery,
    pharmacy: t.onboarding.pharmacy,
    restaurant: t.onboarding.restaurant,
  };

  return (
    <div className="flex min-h-dvh bg-slate-50 dark:bg-slate-950">
      {/* ---------------- Desktop sidebar ---------------- */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-border bg-background lg:flex">
        <BrandHeader tenant={tenant} businessLabel={businessLabel[tenant.businessType]} />
        <NavLinks
          businessType={tenant.businessType}
          alertCount={alertCount}
          role={user.role}
          permissions={user.permissions ?? {}}
        />
        <TrialFooter tenant={tenant} locale={locale} t={t} />
      </aside>

      {/* ---------------- Mobile drawer ---------------- */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <aside className="absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col bg-background shadow-pop animate-in slide-in-from-left">
            <div className="flex items-center justify-between border-b border-border p-3">
              <BrandHeader
                tenant={tenant}
                businessLabel={businessLabel[tenant.businessType]}
                compact
              />
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
                aria-label={t.common.close}
              >
                <X />
              </Button>
            </div>
            <NavLinks
              businessType={tenant.businessType}
              role={user.role}
              permissions={user.permissions ?? {}}
              alertCount={alertCount}
              onNavigate={() => setMobileOpen(false)}
            />
            <TrialFooter tenant={tenant} locale={locale} t={t} />
          </aside>
        </div>
      ) : null}

      {/* ---------------- Main column ---------------- */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur sm:px-4">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu />
          </Button>

          <Link href="/dashboard" className="flex items-center gap-2 lg:hidden">
            <span className="font-semibold tracking-tight">{t.common.appName}</span>
          </Link>

          <div className="ms-auto flex items-center gap-1.5">
            <OfflineBadge />

            <Button asChild variant="default" size="sm" className="hidden sm:inline-flex">
              <Link href="/pos">
                <ShoppingCart className="size-4" />
                {t.dashboard.newSale}
              </Link>
            </Button>

            {/*
              Help sits beside the language pill, left of the avatar: the top
              corner, where someone stuck looks first, and on every screen
              rather than only the ones we guessed they would need it on.
            */}
            <HelpButton />

            <LanguageSwitcher variant="pill" />

            {user.isSuperAdmin ? (
              <Button asChild variant="outline" size="icon-sm" title={t.nav.superAdmin}>
                <Link href="/super-admin">
                  <ShieldCheck className="size-4" />
                </Link>
              </Button>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                  aria-label={t.nav.profile}
                >
                  {initials(user.name)}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>
                  <span className="block truncate text-sm font-semibold text-foreground">
                    {user.name}
                  </span>
                  <span className="block truncate text-xs font-normal text-muted-foreground">
                    {user.email}
                  </span>
                  <Badge variant="muted" size="sm" className="mt-1.5">
                    {t.settings.roles[user.role]}
                  </Badge>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <Settings className="size-4" />
                    {t.nav.settings}
                  </Link>
                </DropdownMenuItem>
                {user.isSuperAdmin ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/super-admin">
                        <ShieldCheck className="size-4" />
                        {t.nav.superAdmin}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/test-panel">
                        <FlaskConical className="size-4" />
                        {t.nav.testPanel}
                      </Link>
                    </DropdownMenuItem>
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={signOut} disabled={signingOut}>
                  <LogOut className="size-4" />
                  {t.nav.logout}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-3 sm:p-5">{children}</main>
      </div>
    </div>
  );
}

function BrandHeader({
  tenant,
  businessLabel,
  compact,
}: {
  tenant: ShellTenant;
  businessLabel: string;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', compact ? 'p-0' : 'border-b border-border p-4')}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Boxes className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold leading-tight">{tenant.name}</p>
        <p className="truncate text-xs text-muted-foreground">{businessLabel}</p>
      </div>
    </div>
  );
}

function TrialFooter({
  tenant,
  locale,
  t,
}: {
  tenant: ShellTenant;
  locale: Locale;
  t: Dictionary;
}) {
  // There is no plan to compare and no trial to run out. This used to count
  // down the days and link to an upgrade page; both were removed when the
  // product became free, and a countdown to nothing is worse than no banner.
  return (
    <div className="border-t border-border p-3">
      <div className="rounded-lg border border-ok-border bg-ok-soft p-3">
        <p className="text-xs font-semibold text-ok-fg">
          {t.settings.everythingFree}
        </p>
        <p className="mt-0.5 text-xs text-ok-fg/80">
          {t.settings.everythingFreeBody}
        </p>
      </div>
    </div>
  );
}
