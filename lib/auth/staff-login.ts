import { toWhatsappNumber } from '@/lib/pos/whatsapp';

/**
 * The domain staff logins are parked under.
 *
 * Supabase needs an email address to make an account. A salesman in a Mirpur
 * grocery very often has no email at all, and asking for one would be asking
 * him to open a Gmail account before he can ring up a sale. So he signs in
 * with the thing he does have — his mobile number — and this is the address
 * the number is stored as behind the scenes. Nothing is ever sent to it.
 *
 * It must be stable, because it IS the login: derived from the number alone,
 * never from the shop, so one person's address does not change when their
 * role or employer does.
 */
const STAFF_DOMAIN = 'staff.invosmart.app';

/** The address a mobile number signs in as. Null if it is not a number. */
export function staffLoginEmail(phone: string): string | null {
  const normalised = toWhatsappNumber(phone);
  return normalised ? `${normalised}@${STAFF_DOMAIN}` : null;
}

export function isStaffLoginEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.endsWith(`@${STAFF_DOMAIN}`));
}

/**
 * What the sign-in box was given: an email as typed, or a mobile number that
 * has to be turned into one first.
 *
 * The rule is the simplest one a person can hold in their head — owners
 * registered with an email and type that; staff were given a number and type
 * that — and it is decided by a single `@`, so a number written any of the
 * usual ways still works.
 */
export function signInEmailFor(identifier: string): string | null {
  const typed = identifier.trim();
  if (!typed) return null;
  if (typed.includes('@')) return typed.toLowerCase();
  return staffLoginEmail(typed);
}
