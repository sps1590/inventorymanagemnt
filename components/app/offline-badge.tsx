'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, CloudOff, RefreshCw } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { useToast } from '@/components/ui/toast';
import { useOffline } from '@/lib/offline/provider';
import { cn } from '@/lib/utils';

/**
 * What the shop is owed, in the corner of every screen.
 *
 * Silent when there is nothing to say — a badge that is always there is a badge
 * nobody reads. It appears for exactly three things, in order of how much they
 * matter to the shopkeeper:
 *
 *   sales the shop refused   — red. Money they think they have taken.
 *   sales still on the phone — amber. Safe, but not yet in the books.
 *   no connection            — grey. Everything still works; this is why the
 *                              dashboard looks frozen.
 */
export function OfflineBadge() {
  const { t } = useI18n();
  const toast = useToast();
  const { online, pending, rejected, syncing, lastDrain, syncNow } = useOffline();

  /*
   * Announce a finished drain once. Without the ref the same "all sales sent"
   * would re-appear on every render that follows it.
   */
  const announced = React.useRef<unknown>(null);
  React.useEffect(() => {
    if (!lastDrain || announced.current === lastDrain) return;
    announced.current = lastDrain;

    if (lastDrain.sent > 0 && lastDrain.rejected === 0) {
      toast.success(t.offline.synced, `${lastDrain.sent}`);
    } else if (lastDrain.rejected > 0) {
      toast.warn(t.offline.needsReview, t.offline.rejectedHelp);
    }
  }, [lastDrain, toast, t]);

  if (online && pending === 0 && rejected === 0) return null;

  return (
    <div className="flex items-center gap-1.5">
      {rejected > 0 ? (
        <Link
          href="/offline"
          className="inline-flex items-center gap-1 rounded-full border border-danger-border bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-danger-fg"
        >
          <AlertTriangle className="size-3.5" aria-hidden />
          <span className="tabular">{rejected}</span>
          <span className="hidden sm:inline">{t.offline.needsReview}</span>
        </Link>
      ) : null}

      {pending > 0 ? (
        <button
          type="button"
          onClick={() => void syncNow()}
          disabled={syncing || !online}
          title={t.offline.pending}
          className="inline-flex items-center gap-1 rounded-full border border-warn-border bg-warn-soft px-2 py-0.5 text-[11px] font-medium text-warn-fg disabled:opacity-70"
        >
          <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} aria-hidden />
          <span className="tabular">{pending}</span>
          <span className="hidden sm:inline">
            {syncing ? t.offline.syncing : t.offline.pending}
          </span>
        </button>
      ) : null}

      {!online ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          <CloudOff className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">{t.offline.offline}</span>
        </span>
      ) : null}
    </div>
  );
}
