import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient, hasServiceRole } from '@/lib/supabase/server';
import { isStaffLoginEmail } from '@/lib/auth/staff-login';

const Body = z.object({
  identifier: z.string().min(3).max(160),
  phone: z.string().min(6).max(32),
  password: z.string().min(8).max(72),
});

/** Last digits are what people actually know; the rest varies by habit. */
function phoneKey(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * Resets a forgotten password without sending anything.
 *
 * The usual answer — email a one-time link — is the wrong answer here. These
 * are corner shops in Bangladesh: plenty of owners have no email address they
 * read, some have none at all, and an account recovery that depends on an
 * inbox is an account that is simply lost. So the reset happens on the spot.
 *
 * What stands in for the email link is the registered mobile number. It is
 * not a secret, and this is not pretending to be as strong as a one-time
 * link: it is one fact beyond the login ID that the owner knows without being
 * taught and a passer-by does not. Without it, anyone who could read a shop's
 * email address off a receipt could take the shop. The owner types a number
 * they know by heart; the cost to them is one field.
 *
 * Matching is on the last ten digits, so 01711…, +8801711… and 8801711… are
 * all the same number — a shop that wrote it one way at signup and types it
 * another way today is not locked out over a country code.
 *
 * Three guards against guessing a number against a known email:
 *   - the same answer for a wrong identifier and a wrong phone, so the form
 *     never confirms that an account exists;
 *   - a deliberate delay on every failure;
 *   - a per-identifier attempt count, held in memory.
 *
 * In-memory is honest about what it is: this runs on serverless instances
 * that come and go, so the counter is a speed bump, not a lock. It raises the
 * cost of a scripted attack on one shop without ever locking out an owner who
 * has simply forgotten which number they used.
 */
const attempts = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function tooManyAttempts(key: string): boolean {
  const now = Date.now();
  const seen = attempts.get(key);

  if (!seen || now - seen.first > WINDOW_MS) {
    attempts.set(key, { count: 1, first: now });
    return false;
  }

  seen.count += 1;
  return seen.count > MAX_ATTEMPTS;
}

export async function POST(request: Request) {
  if (!hasServiceRole()) {
    return NextResponse.json({ error: 'not_configured' }, { status: 503 });
  }

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  const identifier = parsed.data.identifier.trim().toLowerCase();
  const wanted = phoneKey(parsed.data.phone);

  if (tooManyAttempts(identifier)) {
    return NextResponse.json({ error: 'too_many_attempts' }, { status: 429 });
  }

  const admin = createAdminClient();

  // The login ID is an email for most, but a shop that registered with a
  // mobile number should be able to type that instead. Two plain equality
  // queries rather than one `.or(...)`: that filter is a string PostgREST
  // parses, and a comma or bracket typed into the login box would be parsed
  // as part of it. Nothing user-typed should end up in filter syntax.
  const byEmail = await admin
    .from('profiles')
    .select('id, email, phone')
    .eq('email', identifier)
    .limit(2);

  const byPhone = await admin
    .from('profiles')
    .select('id, email, phone')
    .eq('phone', parsed.data.identifier.trim())
    .limit(2);

  const candidates = [...(byEmail.data ?? []), ...(byPhone.data ?? [])];

  // The registered number has to match whichever way they identified
  // themselves — including when the login they typed *was* a phone number,
  // where it simply has to be the same one.
  const profile = candidates.find((c) => c.phone && phoneKey(c.phone) === wanted);

  if (!profile) {
    // Same shape, same timing, whichever half was wrong.
    await new Promise((r) => setTimeout(r, 700));
    return NextResponse.json({ error: 'no_match' }, { status: 404 });
  }

  const { error } = await admin.auth.admin.updateUserById(profile.id, {
    password: parsed.data.password,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // They chose this one themselves, so the "you are still on the password you
  // were handed" prompt has nothing left to say.
  await admin
    .from('profiles')
    .update({ must_change_password: false } as never)
    .eq('id', profile.id);

  attempts.delete(identifier);

  /*
    What to put back in the sign-in box — the thing this person actually
    types, not the address the account is stored under.

    A shopkeeper registered with an email and signs in with it. A salesman
    was given a login by his owner and signs in with his mobile number; the
    address behind it is synthetic and nothing is ever sent there, so handing
    it back would be handing him a string he has never seen and cannot use.
  */
  const typed = isStaffLoginEmail(profile.email) ? (profile.phone ?? '') : (profile.email ?? '');
  return NextResponse.json({ ok: true, email: typed });
}
