import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkSuperAdmin } from '@/lib/auth/session';
import { createAdminClient, hasServiceRole } from '@/lib/supabase/server';

const Body = z.object({ email: z.string().email() });

/**
 * Returns the credentials of a seeded demo account so the Super Admin UI can
 * sign straight into it ("one-click auto-login", as the spec asks for).
 *
 * This is safe only because of three constraints, all checked here:
 *   1. the caller must already be a verified super_admin;
 *   2. the email must exist in `demo_accounts`, a table that holds nothing but
 *      throwaway seeded shops;
 *   3. the row must still be active.
 *
 * It can never return a real user's password — no real user has a row here,
 * and real passwords are only ever stored as bcrypt hashes in auth.users.
 */
export async function POST(request: Request) {
  const session = await checkSuperAdmin();
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (!hasServiceRole()) {
    return NextResponse.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' },
      { status: 500 },
    );
  }

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const admin = createAdminClient();

  const { data: demo } = await admin
    .from('demo_accounts')
    .select('email, password_plain, is_active, label_en')
    .eq('email', parsed.data.email)
    .maybeSingle();

  if (!demo || !demo.is_active) {
    return NextResponse.json(
      { error: 'That is not an active demo account' },
      { status: 404 },
    );
  }

  await admin.from('audit_logs').insert({
    tenant_id: null,
    actor_id: session.userId,
    actor_email: session.email,
    action: 'demo.login',
    entity: 'demo_accounts',
    entity_id: demo.email,
    meta: { label: demo.label_en } as never,
  } as never);

  return NextResponse.json({ email: demo.email, password: demo.password_plain });
}
