'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { signInEmailFor } from '@/lib/auth/staff-login';
import { useI18n } from '@/lib/i18n/provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { InlineNotice } from '@/components/app/common';

function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') ?? '/dashboard';
  const prefillEmail = params.get('email') ?? '';

  const [email, setEmail] = React.useState(prefillEmail);
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    // Owners registered with an email and type that. Staff were given a
    // mobile number and type that — it is the login they have, and behind it
    // sits an address nothing is ever sent to. One `@` tells the two apart.
    const signInEmail = signInEmailFor(email);
    if (!signInEmail) {
      setError(t.auth.invalidCredentials);
      setLoading(false);
      return;
    }

    const supabase = createClient();
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: signInEmail,
      password,
    });

    if (authError) {
      setError(
        authError.message.toLowerCase().includes('invalid')
          ? t.auth.invalidCredentials
          : authError.message,
      );
      setLoading(false);
      return;
    }

    // Record the sign-in and mirror the saved language preference into the
    // cookie so the very next server render is already in the right language.
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await supabase
        .from('profiles')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', data.user.id);

      const { data: profile } = await supabase
        .from('profiles')
        .select('locale')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profile?.locale) {
        document.cookie = `invosmart_locale=${profile.locale}; path=/; max-age=31536000; samesite=lax`;
      }
    }

    router.push(next);
    router.refresh();
  }

  return (
    <Card className="shadow-card-hover">
      <CardHeader>
        <CardTitle className="text-xl">{t.auth.loginTitle}</CardTitle>
        <CardDescription>{t.auth.loginSubtitle}</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}

          <Field label={t.auth.loginLabel} htmlFor="email" required>
            <Input
              id="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com / 01XXXXXXXXX"
            />
          </Field>

          <Field label={t.auth.passwordLabel} htmlFor="password" required>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </Field>

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary underline-offset-2 hover:underline"
            >
              {t.auth.forgotPassword}
            </Link>
          </div>

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            {!loading ? <LogIn className="size-4" /> : null}
            {loading ? t.auth.signingIn : t.auth.signIn}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            {t.auth.noAccount}{' '}
            <Link
              href="/register"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {t.auth.createOne}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={null}>
      <LoginForm />
    </React.Suspense>
  );
}
