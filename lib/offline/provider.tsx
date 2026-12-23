'use client';

/**
 * One place that knows whether this device is connected and what it still owes
 * the shop.
 *
 * The POS, the header badge and the review screen all need the same two
 * numbers, and they must never disagree: a header saying "all sent" while three
 * sales sit in the outbox is worse than no badge at all, because the shopkeeper
 * stops checking.
 *
 * `navigator.onLine` is trusted for "offline" and distrusted for "online". The
 * browser only knows whether the device has *a* network, not whether anything
 * is reachable through it — a phone on a shop's wifi with the broadband down
 * reports online all day. So the queue is drained on every plausible signal and
 * the result of the attempt, not the flag, is what moves sales out of it.
 */

import * as React from 'react';
import { drainOutbox, type DrainResult } from './sync';
import { pendingSales, rejectedSales } from './store';

interface OfflineState {
  /** Whose device this is. Scopes both the cache and the outbox. */
  tenantId: string;
  /** What the browser claims. False is reliable; true is a hope. */
  online: boolean;
  /** Sales held on this device, waiting to be sent. */
  pending: number;
  /** Sales the shop refused. These need the shopkeeper. */
  rejected: number;
  /** A drain is in flight. */
  syncing: boolean;
  /** The last finished drain, for whoever wants to announce it. */
  lastDrain: DrainResult | null;
  /** Send now, by hand. */
  syncNow: () => Promise<void>;
  /** Re-read the counts, after queueing or discarding a sale. */
  refresh: () => Promise<void>;
}

const OfflineContext = React.createContext<OfflineState>({
  tenantId: '',
  online: true,
  pending: 0,
  rejected: 0,
  syncing: false,
  lastDrain: null,
  syncNow: async () => {},
  refresh: async () => {},
});

export function useOffline(): OfflineState {
  return React.useContext(OfflineContext);
}

/** How often to try again while something is still queued and the app is open. */
const RETRY_INTERVAL_MS = 60_000;

export function OfflineProvider({
  tenantId,
  children,
}: {
  tenantId: string;
  children: React.ReactNode;
}) {
  /*
   * Starts true on purpose. The server renders this, and a first paint that
   * says "Offline" before the browser has told us anything would flash a
   * warning at every shopkeeper who is perfectly well connected.
   */
  const [online, setOnline] = React.useState(true);
  const [pending, setPending] = React.useState(0);
  const [rejected, setRejected] = React.useState(0);
  const [syncing, setSyncing] = React.useState(false);
  const [lastDrain, setLastDrain] = React.useState<DrainResult | null>(null);

  const refresh = React.useCallback(async () => {
    const [p, r] = await Promise.all([pendingSales(tenantId), rejectedSales(tenantId)]);
    setPending(p.length);
    setRejected(r.length);
  }, [tenantId]);

  const syncNow = React.useCallback(async () => {
    setSyncing(true);
    try {
      const result = await drainOutbox(tenantId);
      if (!result.skipped) setLastDrain(result);
    } finally {
      setSyncing(false);
      await refresh();
    }
  }, [tenantId, refresh]);

  /*
   * Kept in a ref so the listeners below can be registered once. Re-binding
   * them whenever a count changes would detach and reattach on every sale.
   */
  const syncRef = React.useRef(syncNow);
  React.useEffect(() => {
    syncRef.current = syncNow;
  }, [syncNow]);

  React.useEffect(() => {
    setOnline(navigator.onLine);

    /*
     * Drain on mount, not just on the events below.
     *
     * The ordinary case is a shopkeeper who sold with no line, closed the app,
     * and opens it again where there is one. No `online` event fires then —
     * the device was already connected when the page loaded — so without this
     * the sales would sit there until the slow heartbeat noticed them, and the
     * shopkeeper would watch a "waiting to send" badge for a minute with a
     * perfectly good connection.
     *
     * Costs one IndexedDB read when the queue is empty, which it almost always
     * is.
     */
    void refresh().then(() => {
      if (navigator.onLine) void syncRef.current();
    });

    function goOnline() {
      setOnline(true);
      void syncRef.current();
    }
    function goOffline() {
      setOnline(false);
    }
    function onVisible() {
      if (document.visibilityState !== 'visible') return;
      setOnline(navigator.onLine);
      if (navigator.onLine) void syncRef.current();
    }

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);

    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [refresh]);

  /*
   * A slow heartbeat while anything is queued. The `online` event is the main
   * signal, but it does not fire for the failure these shops actually have —
   * the wifi stays up and the broadband behind it dies. Without this, a sale
   * can sit on the device until someone thinks to reload the page.
   */
  React.useEffect(() => {
    if (pending === 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncRef.current();
      }
    }, RETRY_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [pending]);

  const value = React.useMemo<OfflineState>(
    () => ({ tenantId, online, pending, rejected, syncing, lastDrain, syncNow, refresh }),
    [tenantId, online, pending, rejected, syncing, lastDrain, syncNow, refresh],
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}
