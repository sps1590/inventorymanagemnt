import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

/** True when the app has enough configuration to talk to Supabase at all. */
export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/**
 * Request-scoped server client. Reads the session from cookies and writes
 * refreshed tokens back. All queries run as the signed-in user, under RLS.
 *
 * Must be awaited: `cookies()` is async in Next 15.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component render pass, where cookies are
          // read-only. The middleware refreshes the session instead, so this
          // is safe to swallow.
        }
      },
    },
  });
}

/**
 * Service-role client. BYPASSES RLS — never import this into a Client
 * Component, and never hand its results to a user who should not see them.
 *
 * Used only by:
 *   * the Super Admin panel (cross-tenant reads/writes)
 *   * the QA Test Panel (tenant impersonation, RLS probes)
 *   * admin API routes that must act outside a user session
 *
 * Every caller must independently verify the requester is a super_admin —
 * see `requireSuperAdmin()` in lib/auth/session.ts.
 */
export function createAdminClient() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not set. The Super Admin panel and Test ' +
        'Panel need it. Add it to .env.local (server-side only).',
    );
  }

  return createSupabaseClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function hasServiceRole(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_SERVICE_KEY);
}
