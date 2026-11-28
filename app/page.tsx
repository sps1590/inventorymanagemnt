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
import { isSupabaseConfigured } from '@/lib/supabase/server';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LanguageSwitcher } from '@/components/app/language-switcher';
import { InlineNotice } from '@/components/app/common';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const { t, locale } = await getTranslations();
  const configured = isSupabaseConfigured();

  // The plan and add-on queries that used to run here are gone with the
  // pricing table. Nothing on this page is priced any more, so the landing
  // page no longer touches the database at all beyond checking configuration.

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
      {/* ---------------- Free ----------------
          This was a pricing table with four tiers and a ৳300/month add-on
          banner. The product is free, so there is nothing to compare and
          nothing to upsell — a price grid of zeroes would only make a reader
          hunt for the catch. */}
      <section
        id="pricing"
        className="border-t border-border bg-slate-50 py-14 dark:bg-slate-900/40 sm:py-20"
      >
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {t.settings.everythingFree}
            </h2>
            <p className="mt-2 text-muted-foreground">
              {t.settings.everythingFreeBody}
            </p>
          </div>

          <Card className="mx-auto mt-10 max-w-2xl">
            <CardContent className="p-8 text-center">
              <p className="text-4xl font-bold text-primary">{t.landing.freeForever}</p>
              <p className="mt-2 text-sm text-muted-foreground">{t.common.tagline}</p>

              <ul className="mx-auto mt-6 grid max-w-md gap-2 text-start text-sm">
                {features.map((f) => (
                  <li key={f.title} className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    <span>{f.title}</span>
                  </li>
                ))}
              </ul>

              <Button asChild size="lg" className="mt-8">
                <Link href="/register">
                  {t.landing.ctaPrimary}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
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
