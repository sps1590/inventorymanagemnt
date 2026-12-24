import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient, createAdminClient, hasServiceRole } from '@/lib/supabase/server';
import { getSession } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import { staffLoginEmail } from '@/lib/auth/staff-login';
import type { Permissions, UserRole } from '@/lib/types/database';

const STAFF_ROLES = ['manager', 'cashier', 'staff'] as const;

const CreateBody = z.object({
  employeeId: z.string().uuid(),
  phone: z.string().min(6).max(32),
  role: z.enum(STAFF_ROLES),
  password: z.string().min(6).max(72),
});

const PasswordBody = z.object({
  employeeId: z.string().uuid(),
  password: z.string().min(6).max(72),
});

/**
 * Gives a member of staff a way to sign in — and takes it back.
 *
 * Until now a shop owner could not do this at all. The employees page could
 * only attach an employment record to a login that already existed, and the
 * only way a login came into existence was someone registering on the public
 * form, which creates them a shop of their own. So in practice a salesman
 * either used the owner's password or did not use the app, and the shop lost
 * the one thing it most wanted: knowing who sold what.
 *
 * Three things make this safe enough to hand to a shop owner:
 *
 *   - The service role never acts on the caller's say-so about who they are.
 *     The session is read first, the tenant comes from the session, and the
 *     employee must already belong to it.
 *   - Only manager, cashier and staff can be created. An owner cannot mint a
 *     second owner, and super_admin is not reachable from here at all.
 *   - The new account starts on `must_change_password`, so the password the
 *     owner typed and read out is one the employee is asked to replace.
 */
async function authorise(employeeId: string) {
  if (!hasServiceRole()) {
    return { error: NextResponse.json({ error: 'not_configured' }, { status: 503 }) };
  }

  const session = await getSession();
  if (!session?.tenant) {
    return { error: NextResponse.json({ error: 'unauthorised' }, { status: 401 }) };
  }

  if (!can(session.profile.role, session.profile.permissions as Permissions, 'employees.manage')) {
    return { error: NextResponse.json({ error: 'forbidden' }, { status: 403 }) };
  }

  // Read the employee through the CALLER's client, not the admin one: RLS is
  // then the thing deciding whether this row is theirs to touch, rather than
  // a tenant check written out by hand here and kept correct by hope.
  const supabase = await createClient();
  const { data: employee } = await supabase
    .from('employees')
    .select('id, tenant_id, full_name, profile_id')
    .eq('id', employeeId)
    .maybeSingle();

  if (!employee || employee.tenant_id !== session.tenant.id) {
    return { error: NextResponse.json({ error: 'not_found' }, { status: 404 }) };
  }

  // Narrowed for callers: `authorise` has already refused a session without
  // one, but the type cannot carry that across the return.
  return { session, tenant: session.tenant, employee };
}

/** Create the login. */
export async function POST(request: Request) {
  const parsed = CreateBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  const gate = await authorise(parsed.data.employeeId);
  if (gate.error) return gate.error;
  const { session, tenant, employee } = gate;

  if (employee.profile_id) {
    return NextResponse.json({ error: 'already_has_login' }, { status: 409 });
  }

  const email = staffLoginEmail(parsed.data.phone);
  if (!email) {
    return NextResponse.json({ error: 'bad_phone' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: parsed.data.password,
    // Nothing is ever sent to this address, so there is nothing to confirm.
    // Leaving it unconfirmed would block the sign-in for no reason at all.
    email_confirm: true,
    user_metadata: {
      full_name: employee.full_name,
      phone: parsed.data.phone,
      locale: session.profile.locale ?? 'bn',
    },
  });

  if (createError || !created?.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? '');
    return NextResponse.json(
      { error: taken ? 'phone_taken' : (createError?.message ?? 'create_failed') },
      { status: taken ? 409 : 400 },
    );
  }

  // Link the employment record to the new account FIRST, before the profile
  // joins the shop.
  //
  // `trg_profile_employee_record` fires when a profile gains a tenant and
  // inserts a staff row, so that an owner who signs up is not faced with an
  // Employees screen that does not list them. It skips the insert when the
  // shop already has a row for that profile, and setting the link here is
  // what makes that true — otherwise the person the owner just typed in
  // keeps their empty row and a second, duplicate one appears beside it.
  await admin
    .from('employees')
    .update({ profile_id: created.user.id, role: parsed.data.role } as never)
    .eq('id', employee.id);

  // handle_new_user has made a profile with no tenant. Put it in this shop.
  const { error: profileError } = await admin
    .from('profiles')
    .update({
      tenant_id: tenant.id,
      role: parsed.data.role as UserRole,
      full_name: employee.full_name,
      phone: parsed.data.phone,
      must_change_password: true,
    } as never)
    .eq('id', created.user.id);

  if (profileError) {
    // Half a login is worse than none: it would occupy the number without
    // belonging to any shop, and the owner could not try again. Deleting
    // the account clears the link too, since `employees.profile_id` is
    // ON DELETE SET NULL.
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }


  return NextResponse.json({ ok: true, login: parsed.data.phone });
}

/**
 * Set a new password — for someone who has forgotten theirs, or to let
 * someone back in whose login was switched off.
 *
 * Both are the same act from the owner's side: they are handing a person a
 * password and telling them to use it. Lifting the ban here means there is
 * one button to press rather than two to get in the right order.
 */
export async function PATCH(request: Request) {
  const parsed = PasswordBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  const gate = await authorise(parsed.data.employeeId);
  if (gate.error) return gate.error;
  const { session, tenant, employee } = gate;

  if (!employee.profile_id) {
    return NextResponse.json({ error: 'no_login' }, { status: 409 });
  }

  // An owner may reset their staff, not themselves and not each other's
  // owners: the target has to be someone whose account this shop created.
  const admin = createAdminClient();
  const { data: target } = await admin
    .from('profiles')
    .select('id, tenant_id, role, phone')
    .eq('id', employee.profile_id)
    .maybeSingle();

  if (!target || target.tenant_id !== tenant.id) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (target.role === 'owner' || target.role === 'super_admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { error } = await admin.auth.admin.updateUserById(target.id, {
    password: parsed.data.password,
    // 'none' lifts a ban set by the DELETE below; harmless when there is none.
    ban_duration: 'none',
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await admin
    .from('profiles')
    .update({ must_change_password: true, is_active: true } as never)
    .eq('id', target.id);

  return NextResponse.json({ ok: true, login: target.phone });
}

/**
 * Switch the login off.
 *
 * It would be simpler to delete the account, and that was the first thing
 * this did. It is wrong: `sales.sold_by` references `auth.users` with
 * ON DELETE SET NULL, so deleting the salesman's account quietly erased his
 * name from every sale he had ever rung up. The shop would lose the exact
 * record it got staff logins for, at the moment a person leaves — which is
 * precisely when it most wants to look back.
 *
 * So the account is banned instead. The person cannot sign in, which is all
 * the owner asked for, and every sale keeps the name on it.
 */
export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const employeeId = searchParams.get('employeeId') ?? '';

  const parsed = z.string().uuid().safeParse(employeeId);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  const gate = await authorise(employeeId);
  if (gate.error) return gate.error;
  const { session, tenant, employee } = gate;

  if (!employee.profile_id) {
    return NextResponse.json({ error: 'no_login' }, { status: 409 });
  }
  if (employee.profile_id === session.profile.id) {
    return NextResponse.json({ error: 'not_yourself' }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: target } = await admin
    .from('profiles')
    .select('id, tenant_id, role')
    .eq('id', employee.profile_id)
    .maybeSingle();

  if (!target || target.tenant_id !== tenant.id) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (target.role === 'owner' || target.role === 'super_admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  // A hundred years. Supabase has no "forever", and a ban that expires is
  // not what the owner pressed the button for.
  const { error } = await admin.auth.admin.updateUserById(target.id, {
    ban_duration: '876000h',
  });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // What the Employees screen reads to show the login as switched off, so it
  // does not have to ask the auth service about every row.
  await admin.from('profiles').update({ is_active: false } as never).eq('id', target.id);

  return NextResponse.json({ ok: true });
}
