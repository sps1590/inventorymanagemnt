'use client';

/**
 * The till with no server behind it.
 *
 * Every other screen in this app is rendered by the server from one shop's
 * data. This one is rendered by the device from the copy it kept, which is why
 * it lives outside the signed-in layout and asks nothing of the network. The
 * service worker serves it whenever a page cannot be reached, so a shopkeeper
 * who opens the app on a dead line gets a working till instead of the browser's
 * dinosaur.
 *
 * It renders the same <PosTerminal> the server renders. Not a simplified
 * version of it: a "lite" offline till would quietly drop the rules that stop
 * expired medicine being sold, and nobody would notice until it mattered.
 */

import * as React from 'react';
import Link from 'next/link';
import { CloudOff, Home } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { dateLocale } from '@/lib/i18n/locales';
import { Button } from '@/components/ui/button';
import { InlineNotice } from '@/components/app/common';
import { OfflineProvider } from '@/lib/offline/provider';
import { OfflineQueue } from '@/components/app/offline-queue';
import { loadLastCatalogue, type CachedCatalogue } from '@/lib/offline/store';
import { PosTerminal } from '@/app/(app)/pos/terminal';

export default function OfflinePage() {
  const { t, locale } = useI18n();

  const [state, setState] = React.useState<'loading' | 'ready' | 'empty'>('loading');
  const [cache, setCache] = React.useState<CachedCatalogue | null>(null);

  React.useEffect(() => {
    void loadLastCatalogue().then((row) => {
      setCache(row);
      setState(row ? 'ready' : 'empty');
    });
  }, []);

  if (state === 'loading') {
    return <main className="p-6 text-sm text-muted-foreground">{t.common.loading}</main>;
  }

  if (state === 'empty' || !cache) {
    return (
      <main className="mx-auto max-w-lg space-y-4 p-6">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <CloudOff className="size-5" aria-hidden />
          {t.offline.offline}
        </h1>
        <InlineNotice tone="warn">{t.offline.noCache}</InlineNotice>
        <Button asChild variant="outline">
          <Link href="/dashboard">
            <Home className="size-4" />
            {t.nav.dashboard}
          </Link>
        </Button>
      </main>
    );
  }

  const savedAt = new Date(cache.savedAt).toLocaleString(dateLocale(locale), {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <OfflineProvider tenantId={cache.tenantId}>
      <main className="mx-auto max-w-6xl space-y-4 p-3 sm:p-5">
        <header className="space-y-2">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <CloudOff className="size-5" aria-hidden />
            {t.offline.title}
          </h1>
          <InlineNotice tone="info">
            {t.offline.sellingWorks}
            <span className="mt-1 block text-xs opacity-80">
              {t.offline.cachedAt}: {savedAt} · {t.offline.whatNeedsLine}
            </span>
          </InlineNotice>
        </header>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{t.offline.queuedSales}</h2>
          <OfflineQueue />
        </section>

        <PosTerminal
          businessType={cache.businessType}
          products={cache.products}
          menu={cache.menu}
          customers={cache.customers}
          settings={cache.settings}
          shop={cache.shop}
        />
      </main>
    </OfflineProvider>
  );
}
