'use client';

import * as React from 'react';
import { AlertTriangle, CloudOff, RefreshCw, Trash2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { dateLocale } from '@/lib/i18n/locales';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { InlineNotice } from '@/components/app/common';
import { useOffline } from '@/lib/offline/provider';
import {
  allQueued,
  removeQueued,
  requeue,
  type OutboxSale,
} from '@/lib/offline/store';
import { mapDbError } from '@/lib/utils';

/**
 * The sales this device is still carrying.
 *
 * Written to be read by someone who is not a bookkeeper. Two states, each with
 * one sentence saying what it means for their money:
 *
 *   waiting  — the sale happened, the shop has not heard about it yet.
 *   refused  — the shop would not take it. Nothing was recorded. Their stock
 *              count is right and their takings are not.
 *
 * A refused sale is never deleted on its own. Someone has to look at it and
 * decide, because the only honest options are "sell it again" and "it did not
 * happen", and software cannot pick between those.
 */
export function OfflineQueue() {
  const { t, locale, n, money } = useI18n();
  const { tenantId, online, pending, rejected, syncing, syncNow, refresh } = useOffline();

  const [items, setItems] = React.useState<OutboxSale[]>([]);

  const reload = React.useCallback(async () => {
    const rows = await allQueued();
    setItems(rows.filter((r) => r.tenantId === tenantId));
  }, [tenantId]);

  // Re-read whenever the counts move: a drain finishing, a sale queued, a
  // rejection retried.
  React.useEffect(() => {
    void reload();
  }, [reload, pending, rejected, syncing]);

  const waiting = items.filter((i) => i.status === 'pending');
  const refused = items.filter((i) => i.status === 'rejected');

  async function onRetry(id: string) {
    await requeue(id);
    await reload();
    await refresh();
    if (online) await syncNow();
  }

  /*
   * The app's own dialog, not window.confirm. Every other confirmation here is
   * a sheet on a phone; a native browser alert would be the one place the app
   * suddenly looks like a browser, and on Android it lands at the top of the
   * screen where a thumb is not.
   */
  const [discarding, setDiscarding] = React.useState<string | null>(null);

  async function confirmDiscard() {
    if (!discarding) return;
    await removeQueued(discarding);
    setDiscarding(null);
    await reload();
    await refresh();
  }

  function when(iso: string) {
    return new Date(iso).toLocaleString(dateLocale(locale), {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function Row({ sale }: { sale: OutboxSale }) {
    const reasonKey = mapDbError(sale.error) as keyof typeof t.errors;
    const reason = sale.status === 'rejected' ? (t.errors[reasonKey] ?? t.errors.generic) : null;

    return (
      <Card>
        <CardContent className="flex flex-wrap items-start justify-between gap-3 p-3">
          <div className="min-w-0">
            <p className="font-semibold tabular">{money(Number(sale.summary.total))}</p>
            <p className="text-xs text-muted-foreground">
              {/* "items: 1" rather than "1 items": the count reads as a label
                  in every one of the six languages, with no plural rule. */}
              {t.pos.itemsCount}: {n(sale.summary.itemCount)} · {when(sale.createdAt)}
              {sale.summary.customerName ? ` · ${sale.summary.customerName}` : ''}
            </p>
            {reason ? (
              <p className="mt-1 text-xs font-medium text-danger-fg">{reason}</p>
            ) : null}
          </div>

          {sale.status === 'rejected' ? (
            <div className="flex shrink-0 gap-1.5">
              <Button size="sm" variant="outline" onClick={() => void onRetry(sale.id)}>
                <RefreshCw className="size-4" />
                {t.offline.retry}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDiscarding(sale.id)}>
                <Trash2 className="size-4" />
                {t.offline.discard}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  const discardDialog = (
    <Dialog open={discarding !== null} onOpenChange={(o) => !o && setDiscarding(null)}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t.offline.discard}</DialogTitle>
          <DialogDescription>{t.offline.discardConfirm}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDiscarding(null)}>
            {t.common.cancel}
          </Button>
          <Button variant="destructive" onClick={() => void confirmDiscard()}>
            <Trash2 className="size-4" />
            {t.offline.discard}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (items.length === 0) {
    return (
      <InlineNotice tone="ok" icon={RefreshCw}>
        {t.offline.nothingQueued}
      </InlineNotice>
    );
  }

  return (
    <div className="space-y-4">
      {discardDialog}

      {refused.length > 0 ? (
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-danger-fg">
            <AlertTriangle className="size-4" aria-hidden />
            {t.offline.needsReview} ({n(refused.length)})
          </h2>
          <InlineNotice tone="danger">{t.offline.rejectedHelp}</InlineNotice>
          {refused.map((sale) => (
            <Row key={sale.id} sale={sale} />
          ))}
        </section>
      ) : null}

      {waiting.length > 0 ? (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CloudOff className="size-4" aria-hidden />
              {t.offline.pending} ({n(waiting.length)})
            </h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void syncNow()}
              disabled={!online || syncing}
            >
              <RefreshCw className={syncing ? 'size-4 animate-spin' : 'size-4'} />
              {syncing ? t.offline.syncing : t.offline.sendNow}
            </Button>
          </div>
          {waiting.map((sale) => (
            <Row key={sale.id} sale={sale} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
