'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { BadgeCheck, CalendarClock, Check, Clock, Lock, Sparkles } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineNotice, PageHeader, StatTile } from '@/components/app/common';
import { AddonPricingDialog } from '@/components/app/addon-pricing-dialog';
import { cn } from '@/lib/utils';
import { FEATURES, type FeatureKey, type FeatureMap } from '@/lib/features/flags';
import type { Addon, Plan, Tenant, TenantAddon } from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

export function BillingView({
  tenant,
  currentPlan,
  trialDaysLeft,
  features,
  plans,
  addons,
  tenantAddons,
}: {
  tenant: Tenant;
  currentPlan: Plan | null;
  trialDaysLeft: number | null;
  features: FeatureMap;
  plans: Plan[];
  addons: Addon[];
  tenantAddons: TenantAddon[];
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const [dialogAddon, setDialogAddon] = React.useState<Addon | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const activeFeatures = (Object.keys(FEATURES) as FeatureKey[]).filter((k) => features[k]);

  async function requestAddon(addon: Addon) {
    setBusy(addon.id);

    // RLS permits a tenant to insert only with status 'pending'. Activation —
    // and therefore billing — is the Super Admin's decision, not the shop's.
    const { error } = await createClient()
      .from('tenant_addons')
      .insert({
        tenant_id: tenant.id,
        addon_id: addon.id,
        status: 'pending',
        note: 'Requested from Billing settings.',
      } as never);

    setBusy(null);
    setDialogAddon(null);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    toast.success(t.addon.requested, t.addon.pendingExplain);
    router.refresh();
  }

  const trialExpired = trialDaysLeft !== null && trialDaysLeft <= 0;

  return (
    <div className="space-y-5">
      <PageHeader title={t.settings.billing} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.settings.currentPlan}
          value={
            currentPlan
              ? locale === 'bn'
                ? currentPlan.name_bn
                : currentPlan.name_en
              : '—'
          }
          icon={BadgeCheck}
          tone="ok"
        />
        <StatTile
          label={t.common.price}
          value={
            currentPlan && Number(currentPlan.price_bdt) > 0
              ? `${money(Number(currentPlan.price_bdt))}${t.common.perMonth}`
              : t.landing.freeForever
          }
        />
        <StatTile
          label={t.settings.trialEnds}
          value={new Date(tenant.trial_ends_at).toLocaleDateString(
            dateLocale(locale),
            { day: '2-digit', month: 'short', year: 'numeric' },
          )}
          hint={
            trialDaysLeft !== null
              ? `${n(trialDaysLeft)} ${t.settings.trialDaysLeft}`
              : undefined
          }
          icon={CalendarClock}
          tone={trialExpired ? 'danger' : trialDaysLeft !== null && trialDaysLeft < 7 ? 'warn' : 'default'}
        />
        <StatTile
          label={t.settings.addons}
          value={n(tenantAddons.filter((a) => a.status === 'active').length)}
        />
      </section>

      {trialExpired ? (
        <InlineNotice tone="danger" title={t.settings.trialExpired} />
      ) : trialDaysLeft !== null ? (
        <InlineNotice tone="ok" icon={Sparkles}>
          {n(trialDaysLeft)} {t.settings.trialDaysLeft}
        </InlineNotice>
      ) : null}

      {/* ------------------- Paid add-ons ------------------- */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t.settings.addons}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {addons.map((addon) => {
            const link = tenantAddons.find((x) => x.addon_id === addon.id);
            const status = link?.status;
            const price = Number(link?.price_override_bdt ?? addon.price_bdt);

            return (
              <div
                key={addon.id}
                className={cn(
                  'rounded-xl border p-4',
                  status === 'active'
                    ? 'border-ok-border bg-ok-soft/40'
                    : status === 'pending'
                      ? 'border-warn-border bg-warn-soft/40'
                      : 'border-border',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {locale === 'bn' ? addon.name_bn : addon.name_en}
                      {status === 'active' ? (
                        <Badge variant="ok" size="sm">
                          <Check className="size-3" />
                          {t.addon.activeBadge}
                        </Badge>
                      ) : status === 'pending' ? (
                        <Badge variant="warn" size="sm">
                          <Clock className="size-3" />
                          {t.addon.pendingBadge}
                        </Badge>
                      ) : status === 'disabled' ? (
                        <Badge variant="muted" size="sm">
                          {t.addon.disabledBadge}
                        </Badge>
                      ) : null}
                    </p>
                    <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                      {locale === 'bn' ? addon.description_bn : addon.description_en}
                    </p>
                    {status === 'pending' ? (
                      <p className="mt-2 text-xs font-medium text-warn-fg">
                        {t.addon.pendingExplain}
                      </p>
                    ) : null}
                  </div>

                  <div className="text-end">
                    <p className="text-lg font-bold tabular">
                      ৳{n(price)}
                      <span className="text-sm font-medium">{t.common.perMonth}</span>
                    </p>
                    {!status ? (
                      <Button
                        size="sm"
                        variant="warn"
                        className="mt-2"
                        loading={busy === addon.id}
                        onClick={() => setDialogAddon(addon)}
                      >
                        <Lock className="size-4" />
                        {t.addon.requestAddon}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* ------------------- Plans ------------------- */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t.landing.pricingTitle}</CardTitle>
          <p className="text-sm text-muted-foreground">{t.landing.addonPricingNote}</p>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = plan.id === tenant.plan_id;
            const planFeatures = (plan.features ?? []) as unknown as string[];

            return (
              <div
                key={plan.id}
                className={cn(
                  'flex flex-col rounded-xl border p-4',
                  isCurrent ? 'border-primary ring-1 ring-primary' : 'border-border',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">
                    {locale === 'bn' ? plan.name_bn : plan.name_en}
                  </p>
                  {isCurrent ? (
                    <Badge variant="default" size="sm">
                      {t.landing.currentPlanBadge}
                    </Badge>
                  ) : null}
                </div>

                <p className="mt-2 text-2xl font-bold tabular">
                  {Number(plan.price_bdt) > 0 ? (
                    <>
                      ৳{n(Number(plan.price_bdt))}
                      <span className="text-sm font-medium text-muted-foreground">
                        {t.common.perMonth}
                      </span>
                    </>
                  ) : (
                    t.landing.freeForever
                  )}
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  {locale === 'bn' ? plan.description_bn : plan.description_en}
                </p>

                <ul className="mt-3 flex-1 space-y-1">
                  {planFeatures.slice(0, 8).map((key) => {
                    const meta = FEATURES[key as FeatureKey];
                    if (!meta) return null;
                    return (
                      <li key={key} className="flex items-start gap-1.5 text-xs">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-ok" aria-hidden />
                        {locale === 'bn' ? meta.labelBn : meta.labelEn}
                      </li>
                    );
                  })}
                  {planFeatures.length > 8 ? (
                    <li className="text-xs text-muted-foreground">
                      +{n(planFeatures.length - 8)}
                    </li>
                  ) : null}
                </ul>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* ------------------- Active features ------------------- */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t.superAdmin.featureFlags}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5">
          {activeFeatures.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.common.noData}</p>
          ) : (
            activeFeatures.map((key) => (
              <Badge
                key={key}
                variant={FEATURES[key].isPaidAddon ? 'warn' : 'ok'}
                size="sm"
                dot
              >
                {locale === 'bn' ? FEATURES[key].labelBn : FEATURES[key].labelEn}
              </Badge>
            ))
          )}
        </CardContent>
      </Card>

      <AddonPricingDialog
        open={dialogAddon !== null}
        price={Number(dialogAddon?.price_bdt ?? 300)}
        onOpenChange={(o) => !o && setDialogAddon(null)}
        onProceedWithAddon={() => dialogAddon && requestAddon(dialogAddon)}
        onProceedFree={() => setDialogAddon(null)}
        freeLabel={t.common.cancel}
      />
    </div>
  );
}
