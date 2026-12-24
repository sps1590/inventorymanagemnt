'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { InlineNotice } from '@/components/app/common';

const MIN_LENGTH = 8;

/**
 * "I have forgotten my password" — answered on the spot, with no email.
 *
 * The usual flow mails a one-time link. For these shops that flow does not
 * end in a new password, it ends in a locked-out owner: plenty of them have
 * no email address they read, and some have none at all. So the new password
 * is set here and now.
 *
 * What replaces the emailed link is the registered mobile number. One extra
 * field, one thing the owner knows without being taught — and the difference
 * between "forgot your password?" and "anyone who can read your email address
 * off a receipt owns your shop". The server treats a wrong number and an
 * unknown login the same way, so the form never reveals who has an account.
 */
export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const router = useRouter();

  const [identifier, setIdentifier] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_LENGTH) {
      setError(t.auth.passwordTooShort);
      return;
    }
    if (password !== confirm) {
      setError(t.auth.passwordMismatch);
      return;
    }

    setLoading(true);
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        identifier: identifier.trim(),
        phone: phone.trim(),
        password,
      }),
    });

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(
        body.error === 'too_many_attempts'
          ? t.auth.resetTooManyTries
          : t.auth.resetNoMatch,
      );
      setLoading(false);
      return;
    }

    // Straight to the sign-in form with the login filled in, so the next thing
    // they do is the thing they came here for.
    const body = (await res.json()) as { email?: string | null };
    const next = body.email ? `?email=${encodeURIComponent(body.email)}` : '';
    router.push(`/login${next}`);
  }

  return (
    <Card className="shadow-card-hover">
      <CardHeader>
        <CardTitle className="text-xl">{t.auth.resetTitle}</CardTitle>
        <CardDescription>{t.auth.resetSubtitle}</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}

          <Field label={t.auth.resetIdentifierLabel} htmlFor="identifier" required>
            <Input
              id="identifier"
              autoComplete="username"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com / 01XXXXXXXXX"
            />
          </Field>

          <Field
            label={t.auth.resetPhoneLabel}
            htmlFor="phone"
            help={t.auth.resetPhoneHelp}
            required
          >
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
            />
          </Field>

          <div className="space-y-4 border-t border-border pt-4">
            <Field label={t.auth.newPasswordLabel} htmlFor="password" required>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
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
                placeholder="••••••••"
              />
            </Field>
          </div>

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            {!loading ? <KeyRound className="size-4" /> : null}
            {t.auth.savePassword}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            <Link
              href="/login"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {t.auth.backToSignIn}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
