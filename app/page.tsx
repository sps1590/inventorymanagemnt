import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Boxes,
  CalendarClock,
  ChefHat,
  CreditCard,
  Languages,
  MapPin,
  Pill,
  ScanLine,
  ShoppingBasket,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '@/lib/i18n';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LanguageSwitcher } from '@/components/app/language-switcher';
import { InlineNotice } from '@/components/app/common';
import type { Addon, Plan } from '@/lib/types/database';
import { numberLocale } from '@/lib/i18n/locales';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const { t, locale } = await getTranslations();
  const configured = isSupabaseConfigured();

  let plans: Plan[] = [];
  let addon: Addon | null = null;

  if (configured) {
    const supabase = await createClient();
    // Anonymous visitors see only public, active plans — hidden paid plans stay
    // invisible until the Super Admin reveals them.
    const [plansRes, addonRes] = await Promise.all([
      supabase
        .from('plans')
        .select('*')
        .eq('is_active', true)
        .eq('is_public', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('addons')
        .select('*')
        .eq('code', 'baki_notifications')
        .maybeSingle(),
    ]);
    plans = (plansRes.data as Plan[] | null) ?? [];
    addon = (addonRes.data as Addon | null) ?? null;
  }

  const nf = new Intl.NumberFormat(numberLocale(locale));

  const features = [
    { icon: ScanLine, title: t.landing.feature1Title, body: t.landing.feature1Body },
    { icon: CreditCard, title: t.landing.feature2Title, body: t.landing.feature2Body },
    { icon: CalendarClock, title: t.landing.feature3Title, body: t.landing.feature3Body },
    { icon: MapPin, title: t.landing.feature4Title, body: t.landing.feature4Body },
    { icon: Boxes, title: t.landing.feature5Title, body: t.landing.feature5Body },
    { icon: Languages, title: t.landing.feature6Title, body: t.landing.feature6Body },
  ];

  const modes = [
    { icon: ShoppingBasket, name: t.onboarding.grocery, body: t.onboarding.groceryDesc },
    { icon: Pill, name: t.onboarding.pharmacy, body: t.onboarding.pharmacyDesc },
    { icon: ChefHat, name: t.onboarding.restaurant, body: t.onboarding.restaurantDesc },
  ];

  return (
    <div className="min-h-dvh bg-background">
      {/* ---------------- Header ---------------- */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
        <div className="container flex h-16 items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Boxes className="size-5" aria-hidden />
            </span>
            <span className="text-lg font-semibold tracking-tight">{t.common.appName}</span>
          </Link>

          <div className="flex items-center gap-2">
            <LanguageSwitcher variant="pill" />
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/login">{t.auth.signIn}</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/register">{t.landing.ctaPrimary}</Link>
            </Button>
          </div>
        </div>
      </header>

      {!configured ? (
        <div className="container pt-5">
          <InlineNotice tone="warn" title={t.errors.notConfigured}>
            {t.errors.notConfiguredBody}
          </InlineNotice>
        </div>
      ) : null}

      {/* ---------------- Hero ---------------- */}
      <section className="container py-14 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="ok" size="lg" className="mb-5">
            <Sparkles className="size-4" />
            {t.landing.heroBadge}
          </Badge>

          <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
            {t.landing.heroTitle}
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base text-muted-foreground sm:text-lg">
            {t.landing.heroSubtitle}
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="xl">
              <Link href="/register">
                {t.landing.ctaPrimary}
                <ArrowRight className="size-5" />
              </Link>
            </Button>
            <Button asChild size="xl" variant="outline">
              <Link href="#pricing">{t.landing.ctaSecondary}</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ---------------- Business modes ---------------- */}
      <section className="border-y border-border bg-slate-50 py-14 dark:bg-slate-900/40">
        <div className="container">
          <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
            {t.landing.modesTitle}
          </h2>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {modes.map(({ icon: Icon, name, body }) => (
              <Card key={name} className="h-full">
                <CardContent className="p-6">
                  <span className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5.5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-semibold">{name}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Features ---------------- */}
      <section className="container py-14 sm:py-20">
        <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
          {t.landing.featuresTitle}
        </h2>

        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, body }) => (
            <div key={title}>
              <span className="flex size-11 items-center justify-center rounded-lg bg-accent text-primary">
                <Icon className="size-5.5" aria-hidden />
              </span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- Pricing ---------------- */}
      <section
        id="pricing"
        className="border-t border-border bg-slate-50 py-14 dark:bg-slate-900/40 sm:py-20"
      >
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {t.landing.pricingTitle}
            </h2>
            <p className="mt-2 text-muted-foreground">{t.landing.pricingSubtitle}</p>
          </div>

          <div className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-2">
            {plans.length === 0 ? (
              <Card className="md:col-span-2">
                <CardContent className="p-6 text-center">
                  <p className="text-2xl font-bold">{t.landing.freeForever}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t.landing.heroBadge}
                  </p>
                  <Button asChild size="lg" className="mt-5">
                    <Link href="/register">{t.landing.ctaPrimary}</Link>
                  </Button>
                </CardContent>
              </Card>
            ) : (
              plans.map((plan) => (
                <Card key={plan.id} className="border-primary/40 ring-1 ring-primary/20">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold">
                        {locale === 'bn' ? plan.name_bn : plan.name_en}
                      </h3>
                      {plan.is_default ? (
                        <Badge variant="ok" size="sm">
                          {t.landing.mostPopular}
                        </Badge>
                      ) : null}
                    </div>

                    <p className="mt-3 text-3xl font-bold tabular">
                      {Number(plan.price_bdt) > 0 ? (
                        <>
                          ৳{nf.format(Number(plan.price_bdt))}
                          <span className="text-base font-medium text-muted-foreground">
                            {t.common.perMonth}
                          </span>
                        </>
                      ) : (
                        t.landing.freeForever
                      )}
                    </p>

                    <p className="mt-2 text-sm text-muted-foreground">
                      {locale === 'bn' ? plan.description_bn : plan.description_en}
                    </p>

                    <Button asChild size="lg" className="mt-5 w-full">
                      <Link href="/register">{t.landing.choosePlan}</Link>
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}

            {/* The paid add-on is stated plainly, not buried. */}
            <Card className="border-warn-border bg-warn-soft/40 md:col-span-2">
              <CardContent className="flex flex-wrap items-center gap-4 p-5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-warn-soft text-warn">
                  <Bell className="size-5.5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-warn-fg">
                    {addon
                      ? locale === 'bn'
                        ? addon.name_bn
                        : addon.name_en
                      : t.onboarding.addonTitle}
                  </p>
                  <p className="mt-0.5 text-sm text-warn-fg/90">
                    {t.landing.addonPricingNote}
                  </p>
                </div>
                <p className="text-xl font-bold tabular text-warn-fg">
                  ৳{nf.format(Number(addon?.price_bdt ?? 300))}
                  <span className="text-sm font-medium">{t.common.perMonth}</span>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* ---------------- Footer ---------------- */}
      <footer className="border-t border-border py-8">
        <div className="container flex flex-col items-center gap-3 text-center">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Boxes className="size-4 text-primary" aria-hidden />
            {t.common.appName}
          </span>
          <p className="text-xs text-muted-foreground">{t.common.tagline}</p>
          <p className="text-xs text-muted-foreground">{t.landing.footerNote}</p>
          <div className="mt-2 flex gap-4 text-xs">
            <Link href="/login" className="text-primary hover:underline">
              {t.auth.signIn}
            </Link>
            <Link href="/register" className="text-primary hover:underline">
              {t.auth.signUp}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
