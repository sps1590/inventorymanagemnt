'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChefHat, Pill, ShoppingBasket, Sparkles, UserPlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/misc';
import { InlineNotice } from '@/components/app/common';
import { cn } from '@/lib/utils';
import type { BusinessType } from '@/lib/types/database';

const BUSINESS_OPTIONS: Array<{
  value: BusinessType;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'grocery', icon: ShoppingBasket },
  { value: 'pharmacy', icon: Pill },
  { value: 'restaurant', icon: ChefHat },
];

export default function RegisterPage() {
  const { t, locale, n } = useI18n();
  const router = useRouter();

  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [shopName, setShopName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [businessType, setBusinessType] = React.useState<BusinessType>('grocery');

  const [wantsAddon, setWantsAddon] = React.useState(false);

  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);


  /** Ticking the box always surfaces the paid notice before it can be set. */

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError(t.auth.passwordTooShort);
      return;
    }
    if (password !== confirm) {
      setError(t.auth.passwordMismatch);
      return;
    }

    setLoading(true);
    const supabase = createClient();

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim(), phone: phone.trim(), locale },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (signUpError) {
      setError(
        signUpError.message.toLowerCase().includes('already')
          ? t.auth.emailInUse
          : signUpError.message,
      );
      setLoading(false);
      return;
    }

    // With email confirmation switched on there is no session yet, so the shop
    // is created after the user confirms and lands on /onboarding.
    if (!data.session) {
      try {
        sessionStorage.setItem(
          'invosmart_pending_shop',
          JSON.stringify({ shopName, businessType, phone, wantsAddon }),
        );
      } catch {
        /* storage may be blocked; onboarding will simply ask again */
      }
      setNotice(t.auth.checkEmail);
      setLoading(false);
      return;
    }

    const res = await fetch('/api/onboarding/provision', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        shopName: shopName.trim(),
        businessType,
        phone: phone.trim(),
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

    router.push('/dashboard');
    router.refresh();
  }

  if (notice) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t.auth.registerTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <InlineNotice tone="ok" icon={Check}>
            {notice}
          </InlineNotice>
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">{t.auth.signInInstead}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="shadow-card-hover">
        <CardHeader>
          <div className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full border border-ok-border bg-ok-soft px-2.5 py-1 text-xs font-medium text-ok-fg">
            <Sparkles className="size-3.5" aria-hidden />
            {t.landing.heroBadge}
          </div>
          <CardTitle className="text-xl">{t.auth.registerTitle}</CardTitle>
          <CardDescription>{t.auth.registerSubtitle}</CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}

            <Field label={t.auth.fullNameLabel} htmlFor="fullName" required>
              <Input
                id="fullName"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </Field>

            <Field label={t.auth.shopNameLabel} htmlFor="shopName" required>
              <Input
                id="shopName"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.auth.emailLabel} htmlFor="email" required>
                <Input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
              <Field label={t.auth.phoneLabel} htmlFor="phone">
                <Input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+8801…"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.auth.passwordLabel} htmlFor="password" required>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <Field label={t.auth.confirmPasswordLabel} htmlFor="confirm" required>
                <Input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </Field>
            </div>

            {/* ---------------- Business type ---------------- */}
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t.auth.businessTypeLabel}</legend>
              <div className="grid gap-2">
                {BUSINESS_OPTIONS.map(({ value, icon: Icon }) => {
                  const selected = businessType === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setBusinessType(value)}
                      aria-pressed={selected}
                      className={cn(
                        'flex items-start gap-3 rounded-lg border p-3 text-start transition-colors',
                        selected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border hover:bg-accent',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-lg',
                          selected
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        <Icon className="size-4.5" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">
                          {t.onboarding[value]}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {t.onboarding[`${value}Desc` as const]}
                        </span>
                      </span>
                      {selected ? (
                        <Check className="ms-auto size-4 shrink-0 text-primary" aria-hidden />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Baki notifications: once a ৳300/month add-on that opened a
                pricing dialog here. Free now, so it is a plain preference. */}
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
                  aria-describedby="addon-help"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{t.onboarding.addonLabel}</span>
                  <span id="addon-help" className="mt-0.5 block text-xs text-muted-foreground">
                    {t.onboarding.addonHelp}
                  </span>
                </span>
              </label>
            </div>

            <Button type="submit" size="lg" className="w-full" loading={loading}>
              {!loading ? <UserPlus className="size-4" /> : null}
              {loading ? t.auth.signingUp : t.auth.signUp}
            </Button>

            <p className="text-center text-xs text-muted-foreground">{t.auth.termsNotice}</p>

            <p className="text-center text-sm text-muted-foreground">
              {t.auth.hasAccount}{' '}
              <Link
                href="/login"
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                {t.auth.signInInstead}
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
