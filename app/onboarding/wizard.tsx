'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, ChefHat, Pill, Rocket, ShoppingBasket, Users } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Checkbox, Progress } from '@/components/ui/misc';
import { InlineNotice } from '@/components/app/common';
import { LanguageSwitcher } from '@/components/app/language-switcher';
import { cn } from '@/lib/utils';
import type { BusinessType } from '@/lib/types/database';

const OPTIONS: Array<{
  value: BusinessType;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'grocery', icon: ShoppingBasket },
  { value: 'pharmacy', icon: Pill },
  { value: 'restaurant', icon: ChefHat },
];

export function OnboardingWizard({ defaultPhone }: { defaultPhone: string }) {
  const { t, locale, n } = useI18n();
  const router = useRouter();

  const [step, setStep] = React.useState(1);
  const [businessType, setBusinessType] = React.useState<BusinessType | null>(null);
  const [shopName, setShopName] = React.useState('');
  const [phone, setPhone] = React.useState(defaultPhone);
  const [address, setAddress] = React.useState('');
  const [whatsapp, setWhatsapp] = React.useState('');
  const [wantsAddon, setWantsAddon] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  // Recover anything captured on the registration form before email confirmation.
  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem('invosmart_pending_shop');
      if (raw) {
        const saved = JSON.parse(raw) as {
          shopName?: string;
          businessType?: BusinessType;
          phone?: string;
          wantsAddon?: boolean;
        };
        if (saved.shopName) setShopName(saved.shopName);
        if (saved.businessType) setBusinessType(saved.businessType);
        if (saved.phone) setPhone(saved.phone);
        if (saved.wantsAddon) setWantsAddon(true);
      }
    } catch {
      /* ignore unreadable storage */
    }
  }, []);

  async function finish() {
    if (!businessType || shopName.trim().length < 2) {
      setError(t.errors.generic);
      return;
    }

    setError(null);
    setLoading(true);

    const res = await fetch('/api/onboarding/provision', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        shopName: shopName.trim(),
        businessType,
        phone: phone.trim(),
        address: address.trim(),
        whatsapp: whatsapp.trim(),
        locale,
        wantsBakiNotifications: wantsAddon,
      }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: t.errors.generic }));
      setError(body.error ?? t.errors.generic);
      setLoading(false);
      return;
    }

    try {
      sessionStorage.removeItem('invosmart_pending_shop');
    } catch {
      /* ignore */
    }

    // The shop exists now, so the staff step can finally do something: before
    // provisioning there is no tenant to attach an employee to. This is why it
    // comes after the two setup questions rather than between them.
    setLoading(false);
    setStep(3);
    router.refresh();
  }

  return (
    <>
      <Card className="shadow-card-hover">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>
              {t.onboarding.step} {n(step)} {t.onboarding.of} {n(3)}
            </CardTitle>
            <LanguageSwitcher variant="pill" />
          </div>
          <Progress value={step * 33.34} className="mt-2" />
        </CardHeader>

        <CardContent className="space-y-5">
          {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}

          {step === 1 ? (
            <section className="space-y-3">
              <div>
                <h2 className="font-semibold">{t.onboarding.businessTypeTitle}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {t.onboarding.businessTypeHelp}
                </p>
              </div>

              <div className="grid gap-2.5">
                {OPTIONS.map(({ value, icon: Icon }) => {
                  const selected = businessType === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setBusinessType(value)}
                      aria-pressed={selected}
                      className={cn(
                        'flex items-start gap-3 rounded-xl border p-4 text-start transition-all',
                        selected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border hover:border-primary/40 hover:bg-accent',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-11 shrink-0 items-center justify-center rounded-lg',
                          selected
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{t.onboarding[value]}</span>
                        <span className="mt-1 block text-sm text-muted-foreground">
                          {t.onboarding[`${value}Desc` as const]}
                        </span>
                      </span>
                      {selected ? (
                        <Check className="size-5 shrink-0 text-primary" aria-hidden />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <Button
                size="lg"
                className="w-full"
                disabled={!businessType}
                onClick={() => setStep(2)}
              >
                {t.common.next}
                <ArrowRight className="size-4" />
              </Button>
            </section>
          ) : step === 2 ? (
            <section className="space-y-4">
              <div>
                <h2 className="font-semibold">{t.onboarding.shopDetailsTitle}</h2>
              </div>

              <Field label={t.auth.shopNameLabel} htmlFor="shopName" required>
                <Input
                  id="shopName"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                />
              </Field>

              <Field label={t.auth.phoneLabel} htmlFor="phone">
                <Input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="+8801…"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>

              {/*
                Asked for here because a shop that fills it in on day one never
                has to think about it again. Optional: a shop with no WhatsApp
                yet must still be able to finish setting up and start selling.
              */}
              <Field
                label={t.settings.whatsappNumber}
                htmlFor="whatsapp"
                help={t.settings.whatsappNumberHelp}
              >
                <Input
                  id="whatsapp"
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  placeholder="01XXXXXXXXX"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                />
              </Field>

              <Field label={t.common.address} htmlFor="address">
                <Textarea
                  id="address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </Field>

              {/* Baki notifications used to be a ৳300/month add-on gated behind a
                  pricing dialog here. The product is free now, so this is an
                  ordinary preference: tick it or do not. */}
              <div
                className={cn(
                  'rounded-lg border p-3 transition-colors',
                  wantsAddon ? 'border-primary/40 bg-primary/5' : 'border-border',
                )}
              >
                <label className="flex cursor-pointer items-start gap-3">
                  <Checkbox
                    checked={wantsAddon}
                    onCheckedChange={(c) => setWantsAddon(c === true)}
                    className="mt-0.5"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{t.onboarding.addonLabel}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {t.onboarding.addonHelp}
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" size="lg" onClick={() => setStep(1)} disabled={loading}>
                  <ArrowLeft className="size-4" />
                  {t.common.back}
                </Button>
                <Button
                  size="lg"
                  className="flex-1"
                  loading={loading}
                  onClick={finish}
                  disabled={shopName.trim().length < 2}
                >
                  {!loading ? <Rocket className="size-4" /> : null}
                  {loading ? t.onboarding.creatingShop : t.onboarding.finishSetup}
                </Button>
              </div>
            </section>
          ) : (
            /*
              Who else works here.

              A shop with one person at the till does not need this, and is
              told so in a line rather than walked through a form it will
              skip. A shop with three does, and the reason is the one the
              owner already cares about: until each person has their own
              login, every sale is recorded as the owner's, and "who sold
              this" has no answer.

              It deliberately does not duplicate the employees page. Adding
              someone needs a name, a number and a role, and that form
              already exists one tap away — building a second copy of it here
              would mean two places to keep correct and two places to learn.
            */
            <section className="space-y-4">
              <div>
                <h2 className="font-semibold">{t.onboarding.staffTitle}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t.onboarding.staffSubtitle}
                </p>
              </div>

              <ul className="space-y-2 text-sm">
                {[t.onboarding.staffPoint1, t.onboarding.staffPoint2, t.onboarding.staffPoint3].map(
                  (line) => (
                    <li key={line} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{line}</span>
                    </li>
                  ),
                )}
              </ul>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button size="lg" className="flex-1" onClick={() => router.push('/employees')}>
                  <Users className="size-4" />
                  {t.onboarding.staffAddNow}
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="flex-1"
                  onClick={() => router.push('/dashboard')}
                >
                  {t.onboarding.staffAlone}
                </Button>
              </div>
            </section>
          )}
        </CardContent>
      </Card>
    </>
  );
}
