'use client';

/**
 * The device's own small database.
 *
 * Two jobs, deliberately kept in one place so there is a single answer to
 * "what does this shop still have locally?":
 *
 *   cache    — what the POS needs to keep selling with no connection: products
 *              with their stock and prices, customers, shop settings.
 *   outbox   — sales made while offline, waiting to be sent.
 *   regulars — customers the shopkeeper ticked as regular while offline, with
 *              the name they gave, waiting to be written to the shop's book.
 *
 * Raw IndexedDB rather than a wrapper library. This has to work on cheap
 * Android phones in shops, and the whole point of the offline work is that it
 * costs nothing — adding a dependency to save thirty lines is a poor trade when
 * the API surface we need is this small.
 */

import type { PosData } from '@/lib/pos/types';

const DB_NAME = 'invosmart-offline';
const DB_VERSION = 2;

const CACHE = 'cache';
const OUTBOX = 'outbox';
const REGULARS = 'regulars';

export interface OutboxSale {
  /** The client_ref sent to create_sale. Stable across every retry. */
  id: string;
  tenantId: string;
  /** Exactly the payload create_sale expects, including client_ref. */
  payload: Record<string, unknown>;
  /** What the shopkeeper saw on screen, so the queue can be shown as sales. */
  summary: { total: number; itemCount: number; customerName: string | null };
  createdAt: string;
  attempts: number;
  /** pending = will be retried; rejected = the shop refused it, needs a human. */
  status: 'pending' | 'rejected';
  error?: string | null;
}

/**
 * A customer the shopkeeper ticked as regular while the line was down.
 *
 * Keyed by shop and number, so ticking the same number twice before the line
 * comes back replaces the entry instead of making two. The number is also what
 * the shop's book treats as unique, which is what makes that safe.
 */
export interface PendingRegular {
  /** `${tenantId}|${phone}` — unique for the same reason the shop's book is. */
  id: string;
  tenantId: string;
  phone: string;
  name: string;
  createdAt: string;
  attempts: number;
}

/**
 * The whole till, as it stood the last time this device had a connection.
 *
 * `PosData` rather than a hand-picked subset: the offline screen renders the
 * same component the server renders, so anything the server passes it has to be
 * here too. A cache that holds products but forgets, say, "block expired
 * sales" would sell expired medicine the moment the line drops.
 */
export interface CachedCatalogue extends PosData {
  tenantId: string;
  savedAt: string;
}

/**
 * IndexedDB is unavailable in private windows on some browsers and can throw
 * rather than return null. Everything here resolves to a safe empty value
 * instead of rejecting, because losing the cache must degrade the app, never
 * break it.
 */
function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);

    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      return resolve(null);
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CACHE)) {
        db.createObjectStore(CACHE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(OUTBOX)) {
        const store = db.createObjectStore(OUTBOX, { keyPath: 'id' });
        store.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains(REGULARS)) {
        db.createObjectStore(REGULARS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

function run<T>(
  store: string,
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest,
  fallback: T,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve) => {
        if (!db) return resolve(fallback);
        try {
          const tx = db.transaction(store, mode);
          const request = work(tx.objectStore(store));
          request.onsuccess = () => resolve((request.result as T) ?? fallback);
          request.onerror = () => resolve(fallback);
          tx.onabort = () => resolve(fallback);
        } catch {
          resolve(fallback);
        }
      }),
  );
}

/* ----------------------------------------------------------------- cache */

/**
 * Refreshed every time the POS loads with a connection. Stored whole rather
 * than row by row: the POS reads all of it at once, and a partial catalogue is
 * more dangerous than a slightly stale one — a missing product looks like a
 * product the shop does not sell.
 */
export async function saveCatalogue(data: CachedCatalogue): Promise<void> {
  await run(CACHE, 'readwrite', (s) => s.put({ key: 'catalogue', ...data }), undefined);
}

export async function loadCatalogue(tenantId: string): Promise<CachedCatalogue | null> {
  const row = await run<(CachedCatalogue & { key: string }) | null>(
    CACHE,
    'readonly',
    (s) => s.get('catalogue'),
    null,
  );
  // Belt and braces: never hand one shop another shop's catalogue if a device
  // is shared or an account is switched.
  if (!row || row.tenantId !== tenantId) return null;

  // A copy written by an older version of the app may be missing fields the
  // till now needs. Half a till is worse than none: it would render, look
  // normal, and sell on rules the shop has since changed.
  if (!row.settings || !row.shop || !Array.isArray(row.products)) return null;

  return row;
}

/**
 * The cached till without knowing whose it is.
 *
 * The offline screen has no session to ask — that is the whole point of it — so
 * it reads whatever this device last held and takes the shop's identity from
 * the copy itself. Safe because the copy never leaves the device and is wiped
 * on sign-out; the tenant-scoped read above is still what every signed-in
 * screen uses.
 */
export async function loadLastCatalogue(): Promise<CachedCatalogue | null> {
  const row = await run<(CachedCatalogue & { key: string }) | null>(
    CACHE,
    'readonly',
    (s) => s.get('catalogue'),
    null,
  );
  if (!row || !row.tenantId || !row.settings || !row.shop || !Array.isArray(row.products)) {
    return null;
  }
  return row;
}

export async function clearCatalogue(): Promise<void> {
  await run(CACHE, 'readwrite', (s) => s.delete('catalogue'), undefined);
}

/* ---------------------------------------------------------------- outbox */

export async function queueSale(sale: OutboxSale): Promise<void> {
  await run(OUTBOX, 'readwrite', (s) => s.put(sale), undefined);
}

export async function allQueued(): Promise<OutboxSale[]> {
  const rows = await run<OutboxSale[]>(OUTBOX, 'readonly', (s) => s.getAll(), []);
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function pendingSales(tenantId: string): Promise<OutboxSale[]> {
  return (await allQueued()).filter(
    (s) => s.tenantId === tenantId && s.status === 'pending',
  );
}

export async function rejectedSales(tenantId: string): Promise<OutboxSale[]> {
  return (await allQueued()).filter(
    (s) => s.tenantId === tenantId && s.status === 'rejected',
  );
}

export async function removeQueued(id: string): Promise<void> {
  await run(OUTBOX, 'readwrite', (s) => s.delete(id), undefined);
}

export async function markRejected(
  id: string,
  error: string,
  attempts: number,
): Promise<void> {
  const existing = await run<OutboxSale | null>(OUTBOX, 'readonly', (s) => s.get(id), null);
  if (!existing) return;
  await queueSale({ ...existing, status: 'rejected', error, attempts });
}

export async function markAttempted(id: string, attempts: number): Promise<void> {
  const existing = await run<OutboxSale | null>(OUTBOX, 'readonly', (s) => s.get(id), null);
  if (!existing) return;
  await queueSale({ ...existing, attempts });
}

/** Moves a rejected sale back into the queue, for the "try again" button. */
export async function requeue(id: string): Promise<void> {
  const existing = await run<OutboxSale | null>(OUTBOX, 'readonly', (s) => s.get(id), null);
  if (!existing) return;
  await queueSale({ ...existing, status: 'pending', error: null, attempts: 0 });
}

/* -------------------------------------------------------------- regulars */

export function regularKey(tenantId: string, phone: string): string {
  return `${tenantId}|${phone}`;
}

export async function queueRegular(regular: PendingRegular): Promise<void> {
  await run(REGULARS, 'readwrite', (s) => s.put(regular), undefined);
}

export async function pendingRegulars(tenantId: string): Promise<PendingRegular[]> {
  const rows = await run<PendingRegular[]>(REGULARS, 'readonly', (s) => s.getAll(), []);
  return rows
    .filter((r) => r.tenantId === tenantId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeRegular(id: string): Promise<void> {
  await run(REGULARS, 'readwrite', (s) => s.delete(id), undefined);
}
