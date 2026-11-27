'use client';

import { BadgeDollarSign, Mail, MessageCircle, Smartphone } from 'lucide-react';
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

/**
 * The pricing gate the spec requires: the moment a shop owner opts into
 * automated Baki notifications — at registration or later in Billing — this
 * states plainly that it is a paid add-on, what it costs, and that the charge
 * is set by the platform administrator. They can then proceed with the add-on
 * pending activation, or stay on the free core tier.
 */
export function AddonPricingDialog({
  open,
  price,
  onOpenChange,
  onProceedWithAddon,
  onProceedFree,
  freeLabel,
}: {
  open: boolean;
  price: number;
  onOpenChange: (open: boolean) => void;
  onProceedWithAddon: () => void;
  onProceedFree: () => void;
  freeLabel?: string;
}) {
  const { t, n } = useI18n();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="default">
        <DialogHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-lg bg-warn-soft text-warn">
            <BadgeDollarSign className="size-6" aria-hidden />
          </div>
          <DialogTitle>{t.addon.paidNoticeTitle}</DialogTitle>
          <DialogDescription>{t.addon.paidNoticeBody}</DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-warn-border bg-warn-soft p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-warn-fg/80">
            {t.addon.chargeLabel}
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular text-warn-fg">
            ৳{n(price)}
            <span className="text-base font-medium">{t.common.perMonth}</span>
          </p>
          <p className="mt-1.5 text-xs text-warn-fg/90">{t.addon.chargeNote}</p>
        </div>

        <ul className="grid gap-2 text-sm">
          {[
            { icon: Smartphone, label: t.notify.sms },
            { icon: MessageCircle, label: t.notify.whatsapp },
            { icon: Mail, label: t.notify.email },
          ].map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-2.5 text-muted-foreground">
              <span className="flex size-7 items-center justify-center rounded-md bg-muted">
                <Icon className="size-3.5" aria-hidden />
              </span>
              {label}
            </li>
          ))}
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={onProceedFree}>
            {freeLabel ?? t.addon.proceedFree}
          </Button>
          <Button variant="warn" onClick={onProceedWithAddon}>
            {t.addon.proceedWithAddon}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
