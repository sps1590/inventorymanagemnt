'use client';

/**
 * The device's own small database.
 *
 * Two jobs, deliberately kept in one place so there is a single answer to
 * "what does this shop still have locally?":
 *
 *   cache   — what the POS needs to keep selling with no connection: products
 *             with their stock and prices, customers, shop settings.
 *   outbox  — sales made while offline, waiting to be sent.
 *
 * Raw IndexedDB rather than a wrapper library. This has to work on cheap
 * Android phones in shops, and the whole point of the offline work is that it
 * costs nothing — adding a dependency to save thirty lines is a poor trade when
 * the API surface we need is this small.
 */

import type { Customer, VProductStock } from '@/lib/types/database';

const DB_NAME = 'invosmart-offline';
const DB_VERSION = 1;

const CACHE = 'cache';
const OUTBOX = 'outbox';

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

export interface CachedCatalogue {
  tenantId: string;
  savedAt: string;
  products: VProductStock[];
  customers: Customer[];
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
