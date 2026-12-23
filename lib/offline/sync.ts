'use client';

/**
 * Sending the sales a device made while it had no line.
 *
 * The hard part of offline selling is not storing the sale — it is deciding,
 * later, what a failure means. Two failures look identical from the outside and
 * must be handled in opposite ways:
 *
 *   the message never arrived  → send it again, unchanged, for as long as it
 *                                takes. The sale is real; only the wire failed.
 *   the shop refused it        → stop. Someone has to look at it. Usually the
 *                                stock went while the device was offline, so
 *                                re-sending would never succeed and retrying
 *                                forever would hide a sale the shopkeeper
 *                                believes is done.
 *
 * Getting that wrong in the first direction loses a day's takings; in the
 * second it sells stock the shop does not have. So the rule here is narrow and
 * explicit: a sale is only abandoned when the database itself answered, and
 * answered with something we recognise as a refusal. Everything else is
 * retried, and a sale is never deleted without either a receipt or a human.
 */

import { createClient } from '@/lib/supabase/client';
import { mapDbError } from '@/lib/utils';
import {
  markAttempted,
  markRejected,
  pendingRegulars,
  pendingSales,
  queueRegular,
  removeQueued,
  removeRegular,
  type OutboxSale,
} from './store';

/**
 * How many times an unrecognised failure is retried before the sale is put in
 * front of a human. A recognised refusal stops on the first answer; this cap is
 * only for errors we cannot classify, so that an unknown permanent fault
 * surfaces instead of looping on every page load until the phone is replaced.
 */
const MAX_ATTEMPTS = 6;

export interface DrainResult {
  /** Accepted by the shop and removed from the device. */
  sent: number;
  /** Refused; now waiting for the shopkeeper. */
  rejected: number;
  /** True when the line went down again and the rest of the queue was left. */
  interrupted: boolean;
  /** True when a drain was already running and this call did nothing. */
  skipped: boolean;
}

type Verdict = 'sent' | 'rejected' | 'retry';

/**
 * What kind of failure this was.
 *
 *   transport — the request never arrived.
 *   session   — it arrived and was turned away at the door: expired token,
 *               signed out. The sale is untouched and fine.
 *   refused   — the shop's own rules answered: no stock, expired batch, over
 *               the credit limit. Re-sending will get the same answer.
 *   server    — Supabase itself fell over. Worth trying again.
 *   unknown   — none of the above. Treated as temporary for a while, then
 *               shown to a human rather than retried forever.
 */
type Failure = 'transport' | 'session' | 'refused' | 'server' | 'unknown';

/** Browser and platform wording for "the request never left the device". */
const TRANSPORT_HINTS = [
  'failed to fetch',
  'fetch failed',
  'load failed',
  'networkerror',
  'network request failed',
  'network error',
  'err_internet_disconnected',
  'err_network',
  'err_connection',
  'timeout',
  'timed out',
  'aborted',
  'the operation was aborted',
];

/** Wording that means "your session, not your sale, is the problem". */
const SESSION_HINTS = ['jwt', 'unauthorized', 'not authenticated', 'invalid claim'];

function looksLike(message: string, hints: string[]): boolean {
  const m = message.toLowerCase();
  return hints.some((h) => m.includes(h));
}

/**
 * Decides what to do about one failed attempt.
 *
 * `error.code` is the Postgres SQLSTATE for anything the database actually ran,
 * and an HTTP status (as a string) or empty for anything that fell over before
 * that. The sentinels (`INSUFFICIENT_STOCK`, `EXPIRED_STOCK`, …) are raised by
 * our own triggers, so recognising one is proof the database saw the sale and
 * said no.
 */
function classify(error: { message?: string | null; code?: string | null }): Failure {
  const message = error.message ?? '';
  const code = String(error.code ?? '');

  // The device knows it is offline: nothing to interpret.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'transport';

  if (looksLike(message, TRANSPORT_HINTS)) return 'transport';

  // Signed out or an expired token. The sale is fine and will go through once
  // someone from this shop is signed in again — refusing it here would throw
  // away a real sale over a login.
  if (code === '401' || code === '403' || looksLike(message, SESSION_HINTS)) return 'session';

  // The shop's own rules answered. This will not pass on a retry.
  if (mapDbError(message) !== 'generic') return 'refused';
  if (message.includes('EMPTY_CART')) return 'refused';
  if (message.includes('not attached to a shop')) return 'refused';

  if (/^5\d\d$/.test(code)) return 'server';

  return 'unknown';
}

function verdictFor(
  error: { message?: string | null; code?: string | null } | null,
  attempts: number,
): Verdict {
  if (!error) return 'sent';

  switch (classify(error)) {
    case 'transport':
    case 'session':
    case 'server':
      return 'retry';
    case 'refused':
      return 'rejected';
    default:
      // Something we do not recognise. Retry a few times, then let it be seen
      // rather than disappear into a loop.
      return attempts + 1 >= MAX_ATTEMPTS ? 'rejected' : 'retry';
  }
}

/**
 * Should the till hold on to this sale instead of showing an error?
 *
 * Used at the counter, where the question is different from the one the queue
 * asks. Here the shopkeeper is standing in front of a customer: if the request
 * never arrived, holding the sale is right and saying "failed" is wrong. But an
 * error we cannot explain is NOT quietly swallowed — it is put on screen, the
 * cart is left as it is, and the same `client_ref` is reused if they try again,
 * so a second press cannot become a second sale.
 */
export function isUnreachable(
  error: { message?: string | null; code?: string | null } | null,
): boolean {
  if (!error) return false;
  const kind = classify(error);
  return kind === 'transport' || kind === 'session' || kind === 'server';
}

/**
 * An offline sale carries the moment it happened, not the moment it was sent —
 * a day's takings must land on the right day. The clamp is for a device whose
 * clock is wrong: a sale cannot have happened after it was sent, and a future
 * timestamp would quietly park takings in next week's report.
 */
function soldAtFor(sale: OutboxSale): string {
  const stamped = Date.parse(String(sale.payload.sold_at ?? sale.createdAt));
  const now = Date.now();
  if (!Number.isFinite(stamped) || stamped > now) return new Date(now).toISOString();
  return new Date(stamped).toISOString();
}

async function sendOne(sale: OutboxSale): Promise<Verdict> {
  const payload = { ...sale.payload, sold_at: soldAtFor(sale) };

  let error: { message?: string | null; code?: string | null } | null = null;
  try {
    const result = await createClient().rpc('create_sale', { p_payload: payload });
    error = result.error;
  } catch (thrown) {
    // supabase-js normally returns transport failures, but a browser that tears
    // the request down (page hidden, radio off) can still throw.
    error = { message: thrown instanceof Error ? thrown.message : String(thrown) };
  }

  const verdict = verdictFor(error, sale.attempts);

  if (verdict === 'sent') {
    // Includes the replay case: create_sale returns the original receipt with
    // "replayed": true, which is a success — the sale is in the books once.
    await removeQueued(sale.id);
  } else if (verdict === 'rejected') {
    await markRejected(sale.id, error?.message ?? 'Unknown error', sale.attempts + 1);
  } else {
    await markAttempted(sale.id, sale.attempts + 1);
  }

  return verdict;
}

/**
 * Only one drain at a time. Three things can start one at once — the `online`
 * event, the window regaining focus, and a sale finishing — and two drains
 * racing would send the same sale twice. `client_ref` makes that harmless at
 * the database, but it still doubles the traffic on the worst connection the
 * shop has.
 */
let draining = false;

/**
 * Names given for the "regular customer" tick while the line was down.
 *
 * Deliberately quieter than the sales queue, and deliberately after it. A name
 * is an address-book entry, not money: nobody is owed anything if it arrives a
 * minute late, so it never interrupts the drain, never shows a badge, and never
 * puts anything in front of the shopkeeper.
 *
 * A number the shop already has is treated as done rather than as an error —
 * the point of the tick was to have that number in the book, and it is.
 */
async function drainRegulars(tenantId: string): Promise<number> {
  let saved = 0;

  for (const regular of await pendingRegulars(tenantId)) {
    let error: { message?: string | null; code?: string | null } | null = null;
    try {
      const result = await createClient()
        .from('customers')
        .insert({ name: regular.name, phone: regular.phone } as never);
      error = result.error;
    } catch (thrown) {
      error = { message: thrown instanceof Error ? thrown.message : String(thrown) };
    }

    const duplicate =
      error?.code === '23505' || (error?.message ?? '').includes('duplicate key');

    if (!error || duplicate) {
      await removeRegular(regular.id);
      if (!error) saved += 1;
      continue;
    }

    if (isUnreachable(error)) break; // Still no line. Everything else waits too.

    // The shop answered and refused it, or something we cannot read. Count it,
    // and stop after a few tries rather than retrying on every page load for
    // the life of the phone — this queue has no screen to surface itself on.
    const attempts = regular.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) await removeRegular(regular.id);
    else await queueRegular({ ...regular, attempts });
  }

  return saved;
}

export async function drainOutbox(tenantId: string): Promise<DrainResult> {
  if (draining) return { sent: 0, rejected: 0, interrupted: false, skipped: true };
  draining = true;

  const result: DrainResult = { sent: 0, rejected: 0, interrupted: false, skipped: false };

  try {
    const queue = await pendingSales(tenantId);

    for (const sale of queue) {
      const verdict = await sendOne(sale);

      if (verdict === 'sent') result.sent += 1;
      else if (verdict === 'rejected') result.rejected += 1;
      else {
        // The line is down again. Stop: the rest of the queue would fail the
        // same way, and sales must reach the shop in the order they were made
        // so stock comes off in that order too.
        result.interrupted = true;
        break;
      }
    }

    // Only once the money is in. A name is worth nothing to the shop if the
    // sale it came from is still sitting on the phone.
    if (!result.interrupted) await drainRegulars(tenantId);
  } finally {
    draining = false;
  }

  return result;
}
