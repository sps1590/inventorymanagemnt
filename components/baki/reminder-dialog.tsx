'use client';

import * as React from 'react';
import Link from 'next/link';
import { Copy, Lock, Mail, MessageCircle, Send, Smartphone } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/misc';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { InlineNotice } from '@/components/app/common';
import { cn } from '@/lib/utils';
import type { Customer, NotifyChannel } from '@/lib/types/database';

interface RenderResult {
  channel: NotifyChannel;
  status: string;
  recipient: string | null;
  subject: string | null;
  body: string;
  error: string | null;
}

const CHANNEL_ICONS: Record<NotifyChannel, React.ComponentType<{ className?: string }>> = {
  sms: Smartphone,
  whatsapp: MessageCircle,
  email: Mail,
};

export function ReminderDialog({
  open,
  onOpenChange,
  customer,
  enabled,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer;
  enabled: boolean;
  onSent?: () => void;
}) {
  const { t, money } = useI18n();
  const toast = useToast();

  const [channels, setChannels] = React.useState<NotifyChannel[]>(['sms']);
  const [results, setResults] = React.useState<RenderResult[]>([]);
  const [loading, setLoading] = React.useState(false);

  const toggle = (c: NotifyChannel) =>
    setChannels((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));

  const run = React.useCallback(
    async (send: boolean) => {
      if (channels.length === 0) return;
      setLoading(true);

      const res = await fetch('/api/notifications/baki', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ customerId: customer.id, channels, send }),
      });

      setLoading(false);

      if (!res.ok) {
        toast.error(t.errors.generic);
        return;
      }

      const data = (await res.json()) as {
        featureActive: boolean;
        sent: boolean;
        results: RenderResult[];
      };

      setResults(data.results);

      if (send) {
        if (data.sent) {
          toast.success(t.notify.queued);
          onSent?.();
        } else {
          // The server knows precisely why (no gateway, no phone number on
          // file, a provider error) and says so. Echoing its reason beats a
          // generic warning that leaves the shopkeeper guessing.
          const reason = data.results.find((r) => r.error)?.error;
          toast.warn(t.notify.failed, reason ?? t.notify.noGateway);
        }
      }
    },
    [channels, customer.id, onSent, t, toast],
  );

  // Render a preview as soon as the dialog opens: the owner should see the
  // message before deciding anything.
  React.useEffect(() => {
    if (open && results.length === 0) void run(false);
    if (!open) setResults([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {enabled ? <Send className="size-5" /> : <Lock className="size-5 text-warn" />}
            {enabled ? t.baki.sendReminder : t.baki.previewReminder}
          </DialogTitle>
          <DialogDescription>
            {customer.name} · {t.baki.totalDue}: {money(Number(customer.baki_balance))}
          </DialogDescription>
        </DialogHeader>

        {/* This used to be a paywall: "not active", with a ৳300/month upgrade
            link. Nothing is paid now, so the only thing that can stop a
            reminder is the absence of a gateway — which is the platform
            administrator's job, not something the shopkeeper can buy. */}
        {!enabled ? (
          <InlineNotice tone="warn" title={t.notify.blockedUnpaid} icon={Lock}>
            <p>{t.notify.noGateway}</p>
          </InlineNotice>
        ) : null}

        <div className="flex flex-wrap gap-3">
          {(['sms', 'whatsapp', 'email'] as NotifyChannel[]).map((c) => {
            const Icon = CHANNEL_ICONS[c];
            const unavailable = c === 'email' ? !customer.email : !customer.phone;
            return (
              <label
                key={c}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                  channels.includes(c) ? 'border-primary bg-primary/5' : 'border-border',
                  unavailable && 'opacity-50',
                )}
              >
                <Checkbox
                  checked={channels.includes(c)}
                  onCheckedChange={() => toggle(c)}
                  disabled={unavailable}
                />
                <Icon className="size-4" aria-hidden />
                {t.notify[c]}
              </label>
            );
          })}
        </div>

        {!customer.phone ? (
          <p className="text-xs text-muted-foreground">{t.notify.noPhone}</p>
        ) : null}
        {!customer.email ? (
          <p className="text-xs text-muted-foreground">{t.notify.noEmail}</p>
        ) : null}

        <div className="space-y-3">
          {results.map((r) => (
            <div key={r.channel} className="rounded-lg border border-border">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
                <span className="flex items-center gap-2 text-sm font-medium">
                  {React.createElement(CHANNEL_ICONS[r.channel], { className: 'size-4' })}
                  {t.notify[r.channel]}
                  <span className="text-xs font-normal text-muted-foreground">
                    {r.recipient ?? '—'}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <Badge
                    variant={
                      r.status === 'queued' || r.status === 'sent'
                        ? 'ok'
                        : r.status === 'blocked_unpaid'
                          ? 'warn'
                          : r.status === 'failed'
                            ? 'danger'
                            : 'muted'
                    }
                    size="sm"
                  >
                    {r.status === 'queued'
                      ? t.notify.queued
                      : r.status === 'sent'
                        ? t.notify.sent
                        : r.status === 'blocked_unpaid'
                          ? t.notify.blockedUnpaid
                          : r.status === 'failed'
                            ? t.notify.failed
                            : t.notify.preview}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(r.body);
                      toast.success(t.superAdmin.copied);
                    }}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                    aria-label={t.common.share}
                  >
                    <Copy className="size-3.5" />
                  </button>
                </div>
              </div>
              <div className="p-3">
                {r.subject ? (
                  <p className="mb-1 text-xs font-semibold">{r.subject}</p>
                ) : null}
                <pre className="whitespace-pre-wrap break-words font-sans text-xs text-muted-foreground">
                  {r.body}
                </pre>
                {r.error ? (
                  <p className="mt-2 text-xs font-medium text-danger">{r.error}</p>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {results.length > 0 && !enabled ? (
          <p className="text-xs text-muted-foreground">{t.notify.previewNotice}</p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t.common.close}
          </Button>
          <Button variant="outline" onClick={() => run(false)} loading={loading}>
            {t.notify.preview}
          </Button>
          <Button
            onClick={() => run(true)}
            loading={loading}
            disabled={!enabled || channels.length === 0}
            title={!enabled ? t.addon.blockedBody : undefined}
          >
            <Send className="size-4" />
            {t.notify.sendNow}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
