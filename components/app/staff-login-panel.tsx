'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Trash2, UserPlus } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { InlineNotice } from '@/components/app/common';
import { WhatsappAction } from '@/components/app/whatsapp-action';
import { toWhatsappNumber } from '@/lib/pos/whatsapp';
import type { UserRole } from '@/lib/types/database';

/** What a shop owner types when they are not choosing a password. */
const SUGGESTED_PASSWORD = '123456789';

/**
 * Gives a member of staff a way into the app, and the shop a way to know who
 * sold what.
 *
 * The shape of this is set by who uses it. A grocery owner adding a salesman
 * is not going to invent a password, remember it, and relay it accurately —
 * so the box comes filled in with one, and the WhatsApp button sends the lot
 * to the salesman's own phone in words he can read. The app then asks him to
 * change it the first time he signs in, which is where a password he picked
 * himself actually comes from.
 *
 * It deliberately will not create a login for someone with no mobile number:
 * the number *is* the login, and it is also the only way that person could
 * ever recover the account on their own.
 */
export function StaffLoginPanel({
  employeeId,
  employeeName,
  defaultPhone,
  role,
  hasLogin,
  loginActive,
  isSelf,
  shopName,
}: {
  employeeId: string | null;
  employeeName: string;
  defaultPhone: string;
  role: UserRole;
  hasLogin: boolean;
  loginActive: boolean;
  isSelf: boolean;
  shopName: string;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();

  /*
    Whether this person can sign in, tracked here as well as in the row that
    was passed in.

    The dialog is not closed when a login is made, because the password is
    shown exactly once and closing the dialog would take it away before the
    owner had sent it. So the prop stays as it was loaded, and this is what
    the panel believes about the account it has just created or removed.
  */
  const [linked, setLinked] = React.useState(hasLogin);

  // Three states, not two: no login, a working one, and one that was switched
  // off. The account still exists in the third — it has to, or the sales it
  // rang up would lose the name on them — so the panel offers to let the
  // person back in rather than pretending there is nobody there.
  const [active, setActive] = React.useState(loginActive);

  const [open, setOpen] = React.useState(false);
  const [phone, setPhone] = React.useState(defaultPhone);
  const [password, setPassword] = React.useState(SUGGESTED_PASSWORD);
  const [busy, setBusy] = React.useState(false);
  const [justSet, setJustSet] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) setPhone(defaultPhone);
  }, [defaultPhone, open]);

  // An employee record has to exist before it can be given a login: the login
  // is attached to that row, and the row is what proves the person belongs to
  // this shop.
  if (!employeeId) {
    return <InlineNotice tone="info">{t.employees.saveFirstForLogin}</InlineNotice>;
  }

  if (role === 'owner') {
    return <InlineNotice tone="info">{t.employees.ownerHasOwnLogin}</InlineNotice>;
  }

  /**
   * The message that hands this person their login.
   *
   * Composed here and handed to `WhatsappAction`, which renders it as a real
   * link. It used to be `window.open` behind an onClick, which a pop-up
   * blocker or an embedded browser would refuse — and the refusal was thrown
   * away, so the owner pressed the button and nothing at all happened.
   */
  function loginMessage(toPhone: string, thePassword: string): string {
    const message = [
      `*${shopName}*`,
      t.employees.loginSmsIntro,
      '',
      // The sign-in box is labelled "email or mobile number"; in a message
      // to the person it belongs to, the number is simply their number.
      `${t.common.phone}: ${toPhone}`,
      `${t.auth.passwordLabel}: ${thePassword}`,
      '',
      t.employees.loginSmsChange,
    ].join('\n');

    return message;
  }

  async function createLogin() {
    if (!toWhatsappNumber(phone)) {
      toast.error(t.employees.loginNeedsPhone);
      return;
    }

    setBusy(true);
    const res = await fetch('/api/team/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ employeeId, phone: phone.trim(), role, password }),
    });
    setBusy(false);

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(
        body.error === 'phone_taken' ? t.employees.loginPhoneTaken : t.errors.generic,
      );
      return;
    }

    setJustSet(password);
    setLinked(true);
    setActive(true);
    setOpen(false);
    toast.success(t.employees.loginCreated);
    router.refresh();
  }

  async function resetPassword() {
    setBusy(true);
    const res = await fetch('/api/team/login', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ employeeId, password }),
    });
    setBusy(false);

    if (!res.ok) {
      toast.error(t.errors.generic);
      return;
    }

    setJustSet(password);
    setActive(true);
    setOpen(false);
    toast.success(t.employees.loginPasswordSet);
    router.refresh();
  }

  async function removeLogin() {
    setBusy(true);
    const res = await fetch(`/api/team/login?employeeId=${employeeId}`, { method: 'DELETE' });
    setBusy(false);

    if (!res.ok) {
      toast.error(t.errors.generic);
      return;
    }

    setActive(false);
    setJustSet(null);
    toast.success(t.employees.loginRemoved);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{t.employees.appAccess}</p>
          <p className="text-xs text-muted-foreground">
            {!linked
              ? t.employees.noAppAccess
              : active
                ? t.employees.signsInWith.replace('{phone}', defaultPhone || '—')
                : t.employees.loginOff}
          </p>
        </div>

        {!linked ? (
          <Button size="sm" onClick={() => { setPassword(SUGGESTED_PASSWORD); setOpen(true); }}>
            <UserPlus className="size-4" />
            {t.employees.giveLogin}
          </Button>
        ) : !active ? (
          <Button size="sm" onClick={() => { setPassword(SUGGESTED_PASSWORD); setOpen(true); }}>
            <UserPlus className="size-4" />
            {t.employees.loginTurnBackOn}
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setPassword(SUGGESTED_PASSWORD); setOpen(true); }}
            >
              <KeyRound className="size-4" />
              {t.employees.setPassword}
            </Button>
            {!isSelf ? (
              <Button variant="outline" size="sm" onClick={removeLogin} disabled={busy}>
                <Trash2 className="size-4" />
                {t.employees.removeLogin}
              </Button>
            ) : null}
          </div>
        )}
      </div>

      {open ? (
        <div className="space-y-3 rounded-lg bg-muted/40 p-3">
          {!linked ? (
            <Field label={t.employees.loginPhone} help={t.employees.loginPhoneHelp}>
              <Input
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
              />
            </Field>
          ) : null}

          <Field label={t.auth.passwordLabel} help={t.employees.loginPasswordHelp}>
            <Input
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={linked ? resetPassword : createLogin}
              loading={busy}
              disabled={password.trim().length < 6}
            >
              {linked ? t.employees.setPassword : t.employees.giveLogin}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)} disabled={busy}>
              {t.common.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      {/*
        Shown once, right after the password is set, because this is the only
        moment it can be: it is stored as a hash and cannot be read back.
      */}
      {justSet ? (
        <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-sm">
            {t.employees.tellThem.replace('{name}', employeeName || '')}
          </p>
          <p className="font-mono text-sm" dir="ltr">
            {phone || defaultPhone} · {justSet}
          </p>
          <WhatsappAction
            size="sm"
            number={toWhatsappNumber(phone || defaultPhone) ?? ''}
            message={loginMessage(phone || defaultPhone, justSet)}
          />
        </div>
      ) : null}
    </div>
  );
}
