'use client';

import * as React from 'react';
import Link from 'next/link';
import { KeyRound } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const DISMISS_KEY = 'invosmart_password_prompt_dismissed';

/**
 * Offers a password change to someone still using the one they were handed.
 *
 * The important word is *offers*. The shop that opens this app is often
 * opening it with a customer already at the counter, and a password dialog
 * that will not take no for an answer is a dialog that gets dismissed without
 * being read — or worse, answered with a password as weak as the one it was
 * trying to replace. So: it asks once, "later" genuinely means later, and
 * nothing in the app is withheld either way.
 *
 * "Once" is per browser session, not for ever. The flag in the database stays
 * set until the password is actually changed, so the offer comes back next
 * time they sign in; `sessionStorage` only stops it reappearing on every
 * navigation within the one visit.
 */
export function PasswordPrompt({ active }: { active: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    if (!active) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      /* private mode: just show it */
    }
    setOpen(true);
  }, [active]);

  function dismiss() {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* nothing to do: it will ask again, which is the harmless direction */
    }
    setOpen(false);
  }

  if (!active) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : dismiss())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4 shrink-0" />
            {t.auth.changePasswordTitle}
          </DialogTitle>
          <DialogDescription>{t.auth.changePasswordHelp}</DialogDescription>
        </DialogHeader>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={dismiss}>
            {t.auth.notNow}
          </Button>
          <Button asChild onClick={() => setOpen(false)}>
            <Link href="/reset-password">{t.auth.changePasswordNow}</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
