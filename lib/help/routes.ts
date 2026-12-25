/**
 * Which part of the manual belongs to the screen you are standing on.
 *
 * Kept apart from `en.ts` / `bn.ts` on purpose: a route is not a translatable
 * string, and holding it in both dictionaries would mean two places to forget.
 *
 * Longest prefix wins, so `/inventory/batches` finds the batches entry before
 * the generic inventory one. Order in this list does not matter.
 */
export const HELP_ROUTES: { prefix: string; section: string }[] = [
  { prefix: '/dashboard', section: 'dashboard' },
  { prefix: '/pos', section: 'first-sale' },
  { prefix: '/baki', section: 'baki' },
  { prefix: '/customers', section: 'customers' },
  { prefix: '/stock-in/history', section: 'scan-history' },
  { prefix: '/stock-in', section: 'stock-in' },
  { prefix: '/inventory', section: 'inventory' },
  { prefix: '/vendors', section: 'vendors' },
  { prefix: '/employees', section: 'employees' },
  { prefix: '/expenses', section: 'expenses' },
  { prefix: '/reports', section: 'reports' },
  { prefix: '/restaurant', section: 'restaurant' },
  { prefix: '/settings', section: 'settings' },
  { prefix: '/onboarding', section: 'open-shop' },
];

/** The section for a path, or null on a screen the manual does not cover. */
export function sectionForRoute(pathname: string): string | null {
  let best: { prefix: string; section: string } | null = null;

  for (const entry of HELP_ROUTES) {
    if (pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)) {
      if (!best || entry.prefix.length > best.prefix.length) best = entry;
    }
  }

  return best?.section ?? null;
}
