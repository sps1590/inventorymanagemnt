'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Check,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Plug,
  Save,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/misc';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, InlineNotice, PageHeader, StatTile } from '@/components/app/common';
import { cn } from '@/lib/utils';
import type {
  Addon,
  DemoAccount,
  Plan,
  PlatformMetrics,
  PlatformSetting,
  PlatformTenantRow,
  TenantAddon,
} from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

async function callAdmin(body: unknown): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/super-admin', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok ? { ok: true } : { ok: false, error: data.error ?? 'Request failed' };
}

export function SuperAdminView({
  metrics,
  tenants,
  plans,
  addons,
  demoAccounts,
  platformSettings,
  tenantAddons,
}: {
  metrics: PlatformMetrics | null;
  tenants: PlatformTenantRow[];
  plans: Plan[];
  addons: Addon[];
  demoAccounts: DemoAccount[];
  platformSettings: PlatformSetting[];
  tenantAddons: TenantAddon[];
}) {
  const { t, locale, n, money } = useI18n();

  const pendingAddons = tenantAddons.filter((a) => a.status === 'pending');

  return (
    <div className="space-y-5">
      <PageHeader title={t.superAdmin.title} description={t.superAdmin.subtitle} />

      {/* The plan and add-on controls below still work, and the tables behind
          them are intact, but nothing is charged. Left visible rather than
          removed so charging again stays a decision instead of a rebuild —
          and labelled, because a console full of ৳0 plans otherwise reads as
          a bug. */}
      <InlineNotice tone="info">{t.settings.billingDormant}</InlineNotice>

      {/* ---------------- Overview ---------------- */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.superAdmin.totalTenants}
          value={n(metrics?.tenants.total ?? 0)}
          hint={`${n(metrics?.tenants.trialing ?? 0)} ${t.superAdmin.trialingTenants}`}
          icon={Building2}
        />
        <StatTile
          label={t.superAdmin.totalUsers}
          value={n(metrics?.users.total ?? 0)}
          hint={`${n(metrics?.users.active_7d ?? 0)} ${t.superAdmin.activeUsers7d}`}
          icon={Users}
        />
        <StatTile
          label={t.superAdmin.totalGmv}
          value={money(Number(metrics?.gmv.all_time ?? 0))}
          hint={`${t.superAdmin.gmvThisMonth}: ${money(Number(metrics?.gmv.this_month ?? 0))}`}
          icon={TrendingUp}
          tone="ok"
        />
        <StatTile
          label={t.superAdmin.bakiOutstanding}
          value={money(Number(metrics?.baki.outstanding ?? 0))}
          hint={`${n(metrics?.baki.customers_with_due ?? 0)} ${t.dashboard.bakiCustomers}`}
          icon={Wallet}
          tone="warn"
        />
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.superAdmin.creditIssued}
          value={money(Number(metrics?.baki_volume.credit_issued ?? 0))}
        />
        <StatTile
          label={t.superAdmin.creditCollected}
          value={money(Number(metrics?.baki_volume.collected ?? 0))}
          tone="ok"
        />
        <StatTile
          label={t.superAdmin.addonMrr}
          value={money(
            (metrics?.addons ?? []).reduce((s, a) => s + Number(a.mrr_bdt ?? 0), 0),
          )}
          icon={CreditCard}
        />
        <StatTile
          label={t.superAdmin.trialExpiring}
          value={n(metrics?.tenants.trial_expiring_7d ?? 0)}
          tone={(metrics?.tenants.trial_expiring_7d ?? 0) > 0 ? 'warn' : 'default'}
        />
      </section>

      {pendingAddons.length > 0 ? (
        <InlineNotice tone="warn" title={t.superAdmin.addonRequests}>
          {n(pendingAddons.length)} — {t.superAdmin.approveAddon}
        </InlineNotice>
      ) : null}

      <Tabs defaultValue="tenants">
        <TabsList>
          <TabsTrigger value="tenants">{t.superAdmin.tenants}</TabsTrigger>
          <TabsTrigger value="plans">{t.superAdmin.plansAndPricing}</TabsTrigger>
          <TabsTrigger value="addons">{t.superAdmin.addonPricing}</TabsTrigger>
          <TabsTrigger value="gateways">{t.superAdmin.gateways}</TabsTrigger>
          <TabsTrigger value="demo">{t.superAdmin.demoAccounts}</TabsTrigger>
        </TabsList>

        <TabsContent value="tenants">
          <TenantsTab tenants={tenants} plans={plans} addons={addons} tenantAddons={tenantAddons} />
        </TabsContent>

        <TabsContent value="plans">
          <PlansTab plans={plans} metrics={metrics} />
        </TabsContent>

        <TabsContent value="addons">
          <AddonsTab
            addons={addons}
            tenantAddons={tenantAddons}
            tenants={tenants}
            metrics={metrics}
          />
        </TabsContent>

        <TabsContent value="gateways">
          <GatewaysTab settings={platformSettings} />
        </TabsContent>

        <TabsContent value="demo">
          <DemoTab accounts={demoAccounts} />
        </TabsContent>
      </Tabs>

      <p className="text-center text-xs text-muted-foreground">
        {t.settings.roles.super_admin} ·{' '}
        {n(tenants.length)} {t.superAdmin.tenants}
      </p>
    </div>
  );
}

/* ============================== Tenants ============================== */

function TenantsTab({
  tenants,
  plans,
  addons,
  tenantAddons,
}: {
  tenants: PlatformTenantRow[];
  plans: Plan[];
  addons: Addon[];
  tenantAddons: TenantAddon[];
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = React.useState<string | null>(null);

  const notifyAddon = addons.find((a) => a.code === 'baki_notifications');

  async function run(body: unknown, id: string, successMsg: string) {
    setBusy(id);
    const res = await callAdmin(body);
    setBusy(null);

    if (!res.ok) {
      toast.error(t.errors.generic, res.error);
      return;
    }
    toast.success(successMsg);
    router.refresh();
  }

  return (
    <Card>
      <CardContent className="px-0 py-0">
        {tenants.length === 0 ? (
          <div className="p-5">
            <EmptyState title={t.common.noData} icon={Building2} />
          </div>
        ) : (
          <Table wrapperClassName="max-h-[70vh]">
            <TableHeader>
              <TableRow>
                <TableHead>{t.superAdmin.tenantName}</TableHead>
                <TableHead className="hidden lg:table-cell">{t.superAdmin.owner}</TableHead>
                <TableHead>{t.superAdmin.plan}</TableHead>
                <TableHead className="hidden text-end md:table-cell">
                  {t.superAdmin.salesTotal}
                </TableHead>
                <TableHead className="hidden text-end md:table-cell">
                  {t.superAdmin.bakiOutstanding}
                </TableHead>
                <TableHead>{t.superAdmin.addonState}</TableHead>
                <TableHead className="text-end">{t.common.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tenants.map((tn) => {
                const link = tenantAddons.find(
                  (a) => a.tenant_id === tn.id && a.addon_id === notifyAddon?.id,
                );
                const trialDays = Math.ceil(
                  (new Date(tn.trial_ends_at).getTime() - Date.now()) / 86_400_000,
                );

                return (
                  <TableRow key={tn.id} className={cn(!tn.is_active && 'opacity-60')}>
                    <TableCell>
                      <span className="flex items-center gap-1.5 font-medium">
                        {tn.name}
                        {tn.is_demo ? (
                          <Badge variant="info" size="sm">
                            {t.superAdmin.demoTenants}
                          </Badge>
                        ) : null}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {t.onboarding[tn.business_type]} ·{' '}
                        {n(Number(tn.user_count))} {t.superAdmin.users} ·{' '}
                        {n(Number(tn.product_count))} {t.superAdmin.productsCount}
                      </span>
                    </TableCell>

                    <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                      {tn.owner_email ?? '—'}
                    </TableCell>

                    <TableCell>
                      <Badge
                        variant={
                          tn.subscription_status === 'active'
                            ? 'ok'
                            : tn.subscription_status === 'trialing'
                              ? 'info'
                              : 'muted'
                        }
                        size="sm"
                      >
                        {tn.plan_name ?? '—'}
                      </Badge>
                      <span
                        className={cn(
                          'mt-0.5 block text-xs',
                          trialDays <= 0
                            ? 'text-danger'
                            : trialDays < 7
                              ? 'text-warn-fg'
                              : 'text-muted-foreground',
                        )}
                      >
                        {trialDays > 0
                          ? `${n(trialDays)} ${t.settings.trialDaysLeft}`
                          : t.settings.trialExpired}
                      </span>
                    </TableCell>

                    <TableCell className="hidden text-end tabular md:table-cell">
                      {money(Number(tn.sales_total))}
                      <span className="block text-xs text-muted-foreground">
                        {n(Number(tn.sales_count))}
                      </span>
                    </TableCell>

                    <TableCell className="hidden text-end tabular md:table-cell">
                      {money(Number(tn.baki_outstanding))}
                    </TableCell>

                    <TableCell>
                      {notifyAddon ? (
                        <Select
                          value={link?.status ?? 'none'}
                          onValueChange={(v) =>
                            v === 'none'
                              ? undefined
                              : run(
                                  {
                                    action: 'tenant_addon.set_status',
                                    tenantId: tn.id,
                                    addonId: notifyAddon.id,
                                    status: v,
                                    months: 1,
                                  },
                                  tn.id,
                                  v === 'active'
                                    ? t.superAdmin.addonActivated
                                    : t.superAdmin.addonDisabled,
                                )
                          }
                        >
                          <SelectTrigger className="h-8 w-32 text-xs">
                            <SelectValue placeholder={t.common.none} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" disabled>
                              {t.common.none}
                            </SelectItem>
                            <SelectItem value="pending">{t.addon.pendingBadge}</SelectItem>
                            <SelectItem value="active">{t.addon.activeBadge}</SelectItem>
                            <SelectItem value="disabled">{t.addon.disabledBadge}</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : null}
                    </TableCell>

                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Select
                          value={tn.plan_code ?? ''}
                          onValueChange={(code) => {
                            const plan = plans.find((p) => p.code === code);
                            if (!plan) return;
                            run(
                              {
                                action: 'tenant.assign_plan',
                                tenantId: tn.id,
                                planId: plan.id,
                                status: Number(plan.price_bdt) > 0 ? 'active' : 'trialing',
                              },
                              tn.id,
                              t.superAdmin.assignPlan,
                            );
                          }}
                        >
                          <SelectTrigger className="h-8 w-28 text-xs">
                            <SelectValue placeholder={t.superAdmin.assignPlan} />
                          </SelectTrigger>
                          <SelectContent>
                            {plans.map((p) => (
                              <SelectItem key={p.id} value={p.code}>
                                {locale === 'bn' ? p.name_bn : p.name_en}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Button
                          variant="outline"
                          size="sm"
                          loading={busy === tn.id}
                          onClick={() =>
                            run(
                              { action: 'tenant.extend_trial', tenantId: tn.id, days: 30 },
                              tn.id,
                              t.superAdmin.extendTrial,
                            )
                          }
                        >
                          +30d
                        </Button>

                        <Button
                          variant={tn.is_active ? 'ghost' : 'success'}
                          size="sm"
                          loading={busy === tn.id}
                          onClick={() =>
                            run(
                              {
                                action: 'tenant.set_active',
                                tenantId: tn.id,
                                isActive: !tn.is_active,
                              },
                              tn.id,
                              tn.is_active
                                ? t.superAdmin.suspendTenant
                                : t.superAdmin.activateTenant,
                            )
                          }
                        >
                          {tn.is_active ? t.superAdmin.suspendTenant : t.superAdmin.activateTenant}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/* =============================== Plans =============================== */

function PlansTab({ plans, metrics }: { plans: Plan[]; metrics: PlatformMetrics | null }) {
  const { t, locale, n } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [prices, setPrices] = React.useState<Record<string, string>>(
    Object.fromEntries(plans.map((p) => [p.id, String(p.price_bdt)])),
  );

  async function toggle(plan: Plan, field: 'is_active' | 'is_public', value: boolean) {
    setBusy(plan.id);
    const res = await callAdmin({ action: 'plan.toggle', id: plan.id, field, value });
    setBusy(null);

    if (!res.ok) {
      toast.error(t.errors.generic, res.error);
      return;
    }
    toast.success(t.settings.saved);
    router.refresh();
  }

  async function savePrice(plan: Plan) {
    setBusy(plan.id);
    const res = await callAdmin({
      action: 'plan.upsert',
      id: plan.id,
      code: plan.code,
      name_en: plan.name_en,
      name_bn: plan.name_bn,
      description_en: plan.description_en,
      description_bn: plan.description_bn,
      price_bdt: Number(prices[plan.id]) || 0,
      trial_days: plan.trial_days,
      features: plan.features as unknown as string[],
      is_active: plan.is_active,
      is_public: plan.is_public,
      sort_order: plan.sort_order,
    });
    setBusy(null);

    if (!res.ok) {
      toast.error(t.errors.generic, res.error);
      return;
    }
    toast.success(t.settings.saved);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <InlineNotice tone="info">{t.superAdmin.isPublicHelp}</InlineNotice>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => {
          const count =
            metrics?.plans.find((p) => p.code === plan.code)?.tenant_count ?? 0;
          const featureList = (plan.features ?? []) as unknown as string[];

          return (
            <Card
              key={plan.id}
              className={cn(plan.is_public ? 'border-primary/40' : 'border-border')}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="truncate">
                      {locale === 'bn' ? plan.name_bn : plan.name_en}
                    </CardTitle>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {plan.code}
                    </p>
                  </div>
                  <Badge variant={plan.is_public ? 'ok' : 'muted'} size="sm">
                    {plan.is_public ? t.superAdmin.isPublic : t.common.locked}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                <Field label={t.superAdmin.planPrice}>
                  <div className="flex gap-1.5">
                    <Input
                      type="number"
                      inputMode="decimal"
                      value={prices[plan.id] ?? ''}
                      onChange={(e) =>
                        setPrices((p) => ({ ...p, [plan.id]: e.target.value }))
                      }
                      className="h-9 text-end tabular"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      loading={busy === plan.id}
                      onClick={() => savePrice(plan)}
                    >
                      <Save className="size-4" />
                    </Button>
                  </div>
                </Field>

                <dl className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{t.superAdmin.tenantCount}</dt>
                    <dd className="font-medium tabular">{n(count)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{t.superAdmin.planFeatures}</dt>
                    <dd className="font-medium tabular">{n(featureList.length)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{t.superAdmin.planTrialDays}</dt>
                    <dd className="font-medium tabular">{n(plan.trial_days)}</dd>
                  </div>
                </dl>

                <div className="space-y-2 border-t border-border pt-3">
                  <label className="flex items-center justify-between text-sm">
                    <span>{t.superAdmin.isPublic}</span>
                    <Switch
                      checked={plan.is_public}
                      disabled={busy === plan.id}
                      onCheckedChange={(v) => toggle(plan, 'is_public', v)}
                    />
                  </label>
                  <label className="flex items-center justify-between text-sm">
                    <span>{t.superAdmin.isActive}</span>
                    <Switch
                      checked={plan.is_active}
                      disabled={busy === plan.id}
                      onCheckedChange={(v) => toggle(plan, 'is_active', v)}
                    />
                  </label>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* =============================== Add-ons ============================== */

function AddonsTab({
  addons,
  tenantAddons,
  tenants,
  metrics,
}: {
  addons: Addon[];
  tenantAddons: TenantAddon[];
  tenants: PlatformTenantRow[];
  metrics: PlatformMetrics | null;
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [prices, setPrices] = React.useState<Record<string, string>>(
    Object.fromEntries(addons.map((a) => [a.id, String(a.price_bdt)])),
  );

  async function savePrice(addon: Addon) {
    setBusy(addon.id);
    const res = await callAdmin({
      action: 'addon.price',
      id: addon.id,
      price_bdt: Number(prices[addon.id]) || 0,
    });
    setBusy(null);

    if (!res.ok) {
      toast.error(t.errors.generic, res.error);
      return;
    }
    toast.success(t.settings.saved);
    router.refresh();
  }

  async function setStatus(link: TenantAddon, status: string) {
    setBusy(link.id);
    const res = await callAdmin({
      action: 'tenant_addon.set_status',
      tenantId: link.tenant_id,
      addonId: link.addon_id,
      status,
      months: 1,
    });
    setBusy(null);

    if (!res.ok) {
      toast.error(t.errors.generic, res.error);
      return;
    }
    toast.success(
      status === 'active' ? t.superAdmin.addonActivated : t.superAdmin.addonDisabled,
    );
    router.refresh();
  }

  const pending = tenantAddons.filter((a) => a.status === 'pending');

  return (
    <div className="space-y-4">
      {addons.map((addon) => {
        const stats = metrics?.addons.find((a) => a.code === addon.code);
        return (
          <Card key={addon.id}>
            <CardHeader className="pb-3">
              <CardTitle>{locale === 'bn' ? addon.name_bn : addon.name_en}</CardTitle>
              <p className="max-w-3xl text-sm text-muted-foreground">
                {locale === 'bn' ? addon.description_bn : addon.description_en}
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label={t.superAdmin.addonPrice}>
                  <div className="flex gap-1.5">
                    <Input
                      type="number"
                      inputMode="decimal"
                      value={prices[addon.id] ?? ''}
                      onChange={(e) =>
                        setPrices((p) => ({ ...p, [addon.id]: e.target.value }))
                      }
                      className="h-9 text-end tabular"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      loading={busy === addon.id}
                      onClick={() => savePrice(addon)}
                    >
                      <Save className="size-4" />
                    </Button>
                  </div>
                </Field>
                <StatTile label={t.addon.activeBadge} value={n(stats?.active ?? 0)} />
                <StatTile label={t.addon.pendingBadge} value={n(stats?.pending ?? 0)} />
                <StatTile
                  label={t.superAdmin.addonMrr}
                  value={money(Number(stats?.mrr_bdt ?? 0))}
                  tone="ok"
                />
              </div>
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t.superAdmin.addonRequests}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {pending.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t.superAdmin.noRequests} icon={Check} />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.superAdmin.tenantName}</TableHead>
                  <TableHead>{t.common.date}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t.common.note}</TableHead>
                  <TableHead className="text-end">{t.common.actions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pending.map((link) => (
                  <TableRow key={link.id}>
                    <TableCell className="font-medium">
                      {tenants.find((x) => x.id === link.tenant_id)?.name ?? link.tenant_id}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs tabular">
                      {new Date(link.requested_at).toLocaleDateString(
                        dateLocale(locale),
                        { day: '2-digit', month: 'short', year: 'numeric' },
                      )}
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                      {link.note}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={busy === link.id}
                          onClick={() => setStatus(link, 'disabled')}
                        >
                          {t.superAdmin.disableAddon}
                        </Button>
                        <Button
                          variant="success"
                          size="sm"
                          loading={busy === link.id}
                          onClick={() => setStatus(link, 'active')}
                        >
                          <Check className="size-4" />
                          {t.superAdmin.approveAddon}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================== Gateways ============================== */

const SECRET_FIELDS = ['api_key', 'password', 'secret', 'token'];

function GatewaysTab({ settings }: { settings: PlatformSetting[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [drafts, setDrafts] = React.useState<Record<string, Record<string, unknown>>>(() =>
    Object.fromEntries(
      settings.map((s) => [s.key, { ...(s.value as Record<string, unknown>) }]),
    ),
  );
  const [reveal, setReveal] = React.useState<Record<string, boolean>>({});

  async function save(key: string) {
    setBusy(key);
    const res = await callAdmin({ action: 'setting.save', key, value: drafts[key] ?? {} });
    setBusy(null);

    if (!res.ok) {
      toast.error(t.errors.generic, res.error);
      return;
    }
    toast.success(t.settings.saved);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <InlineNotice tone="warn" icon={KeyRound} title={t.superAdmin.gateways}>
        {t.superAdmin.gatewaysHelp}
      </InlineNotice>

      {settings.map((setting) => {
        const draft = drafts[setting.key] ?? {};
        const fields = Object.keys(draft);

        return (
          <Card key={setting.key}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle>
                  {(locale === 'bn' ? setting.label_bn : setting.label_en) ?? setting.key}
                </CardTitle>
                {setting.is_secret ? (
                  <Badge variant="warn" size="sm">
                    <KeyRound className="size-3" />
                    {t.superAdmin.secretSet}
                  </Badge>
                ) : null}
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {fields
                  .filter((f) => f !== 'enabled')
                  .map((field) => {
                    const isSecret = SECRET_FIELDS.some((s) => field.includes(s));
                    const shown = reveal[`${setting.key}.${field}`];
                    const value = draft[field];

                    return (
                      <Field key={field} label={field.replace(/_/g, ' ')}>
                        <div className="flex gap-1.5">
                          <Input
                            type={isSecret && !shown ? 'password' : 'text'}
                            value={typeof value === 'number' ? value : String(value ?? '')}
                            onChange={(e) =>
                              setDrafts((p) => ({
                                ...p,
                                [setting.key]: { ...p[setting.key], [field]: e.target.value },
                              }))
                            }
                            placeholder={isSecret ? t.superAdmin.secretNotSet : ''}
                          />
                          {isSecret ? (
                            <Button
                              variant="outline"
                              size="icon"
                              onClick={() =>
                                setReveal((p) => ({
                                  ...p,
                                  [`${setting.key}.${field}`]: !shown,
                                }))
                              }
                              aria-label={
                                shown ? t.superAdmin.hidePassword : t.superAdmin.showPassword
                              }
                            >
                              {shown ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </Button>
                          ) : null}
                        </div>
                      </Field>
                    );
                  })}
              </div>

              <div className="flex items-center justify-between border-t border-border pt-3">
                {'enabled' in draft ? (
                  <label className="flex items-center gap-2.5 text-sm">
                    <Switch
                      checked={Boolean(draft.enabled)}
                      onCheckedChange={(v) =>
                        setDrafts((p) => ({
                          ...p,
                          [setting.key]: { ...p[setting.key], enabled: v },
                        }))
                      }
                    />
                    {t.superAdmin.enabled}
                  </label>
                ) : (
                  <span />
                )}

                <Button size="sm" loading={busy === setting.key} onClick={() => save(setting.key)}>
                  <Save className="size-4" />
                  {t.common.save}
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

/* ============================ Demo accounts ============================ */

function DemoTab({ accounts }: { accounts: DemoAccount[] }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [shown, setShown] = React.useState<Record<string, boolean>>({});
  const [busy, setBusy] = React.useState<string | null>(null);

  /** Signs the browser straight into a demo shop. */
  async function loginAs(account: DemoAccount) {
    setBusy(account.id);

    const res = await fetch('/api/super-admin/demo-login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: account.email }),
    });

    if (!res.ok) {
      setBusy(null);
      const data = await res.json().catch(() => ({}));
      toast.error(t.errors.generic, data.error);
      return;
    }

    const { email, password } = (await res.json()) as { email: string; password: string };

    const supabase = createClient();
    await supabase.auth.signOut();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    setBusy(null);

    if (error) {
      toast.error(t.auth.invalidCredentials, error.message);
      return;
    }

    window.location.href = account.role === 'super_admin' ? '/super-admin' : '/dashboard';
  }

  return (
    <div className="space-y-4">
      <InlineNotice tone="info" icon={ShieldCheck} title={t.superAdmin.demoAccountsTitle}>
        {t.superAdmin.demoAccountsHelp}
      </InlineNotice>

      {accounts.length === 0 ? (
        <Card>
          <CardContent className="p-5">
            <EmptyState title={t.common.noData} />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {accounts.map((acc) => {
            const visible = shown[acc.id];
            return (
              <Card key={acc.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {locale === 'bn' ? acc.label_bn : acc.label_en}
                      </p>
                      {acc.business_type ? (
                        <Badge variant="muted" size="sm" className="mt-1">
                          {t.onboarding[acc.business_type]}
                        </Badge>
                      ) : (
                        <Badge variant="danger" size="sm" className="mt-1">
                          {t.settings.roles.super_admin}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <dl className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="shrink-0 text-xs text-muted-foreground">
                        {t.superAdmin.accountLabel}
                      </dt>
                      <dd className="flex min-w-0 items-center gap-1">
                        <span className="truncate font-mono text-xs">{acc.email}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(acc.email);
                            toast.success(t.superAdmin.copied);
                          }}
                          className="shrink-0 text-muted-foreground hover:text-foreground"
                          aria-label={t.superAdmin.copyCredentials}
                        >
                          <Copy className="size-3.5" />
                        </button>
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <dt className="shrink-0 text-xs text-muted-foreground">
                        {t.superAdmin.accountPassword}
                      </dt>
                      <dd className="flex min-w-0 items-center gap-1">
                        <span className="truncate font-mono text-xs">
                          {visible ? acc.password_plain : '••••••••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShown((p) => ({ ...p, [acc.id]: !visible }))}
                          className="shrink-0 text-muted-foreground hover:text-foreground"
                          aria-label={
                            visible ? t.superAdmin.hidePassword : t.superAdmin.showPassword
                          }
                        >
                          {visible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(acc.password_plain);
                            toast.success(t.superAdmin.copied);
                          }}
                          className="shrink-0 text-muted-foreground hover:text-foreground"
                          aria-label={t.superAdmin.copyCredentials}
                        >
                          <Copy className="size-3.5" />
                        </button>
                      </dd>
                    </div>
                  </dl>

                  {acc.note ? (
                    <p className="text-xs text-muted-foreground">{acc.note}</p>
                  ) : null}

                  <Button
                    size="sm"
                    className="w-full"
                    loading={busy === acc.id}
                    onClick={() => loginAs(acc)}
                  >
                    <LogIn className="size-4" />
                    {t.superAdmin.loginAs}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="border-dashed">
        <CardContent className="flex items-start gap-2.5 p-4 text-xs text-muted-foreground">
          <Plug className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Signing in as a demo account replaces your current session. Return here by signing
            back in as the platform administrator.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
