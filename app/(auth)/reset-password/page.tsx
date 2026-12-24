'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { InlineNotice } from '@/components/app/common';

const MIN_LENGTH = 8;

/**
 * Changing a password you still know, from inside the app.
 *
 * Its counterpart is /forgot-password, which is for someone who cannot get
 * in at all and proves who they are with their registered mobile number.
 * Here the session is the proof, so there is nothing to ask beyond the new
 * password itself.
 *
 * A signed-out visitor is sent to that other page rather than shown a form
 * that would fail on submit for reasons they cannot see.
 */
export default function ResetPasswordPage() {
  const { t } = useI18n();
  const router = useRouter();

  const [checking, setChecking] = React.useState(true);
  const [hasSession, setHasSession] = React.useState(false);
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (cancelled) return;
        setHasSession(Boolean(data.user));
        setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
    const supabase = createClient();
    const { error: authError } = await supabase.auth.updateUser({ password });

    if (authError) {
      setError(authError.message);
      setLoading(false);
      return;
    }

    // The password is now one they chose, so stop asking. Best effort: a
    // failure here would only mean one more prompt, and the password change
    // itself has already succeeded — reporting it as an error would be a lie.
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await supabase
        .from('profiles')
        .update({ must_change_password: false } as never)
        .eq('id', data.user.id);
    }

    router.push('/dashboard');
    router.refresh();
  }

  if (checking) return null;

  if (!hasSession) {
    return (
      <Card className="shadow-card-hover">
        <CardHeader>
          <CardTitle className="text-xl">{t.auth.newPasswordTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <InlineNotice tone="warn">{t.auth.signedOutHere}</InlineNotice>
          <Button asChild size="lg" className="w-full">
            <Link href="/forgot-password">{t.auth.resetTitle}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-card-hover">
      <CardHeader>
        <CardTitle className="text-xl">{t.auth.newPasswordTitle}</CardTitle>
        <CardDescription>{t.auth.newPasswordSubtitle}</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <InlineNotice tone="danger">{error}</InlineNotice> : null}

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

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            {!loading ? <KeyRound className="size-4" /> : null}
            {t.auth.savePassword}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
