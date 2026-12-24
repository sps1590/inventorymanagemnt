import { redirect } from 'next/navigation';
import { createClient, createAdminClient, isSupabaseConfigured } from '@/lib/supabase/server';
import type {
  Profile,
  Tenant,
  TenantSettings,
  Plan,
  UserRole,
} from '@/lib/types/database';
import type { FeatureMap } from '@/lib/features/flags';

export interface SessionContext {
  userId: string;
  email: string | null;
  profile: Profile;
  tenant: Tenant | null;
  settings: TenantSettings | null;
  plan: Plan | null;
  features: FeatureMap;
  isSuperAdmin: boolean;
  trialDaysLeft: number | null;
}

/** Emails that always get platform-admin access, from the environment. */
function envSuperAdmins(): string[] {
  return (process.env.SUPER_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Loads the signed-in user with their tenant, plan and effective features.
 * Returns null when there is no session — callers decide whether to redirect.
 */
export async function getSession(): Promise<SessionContext | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  // A profile is created by the handle_new_user trigger. If it is genuinely
  // missing (seed edge case), synthesise one so the app can still route the
  // user into onboarding rather than crashing.
  const resolvedProfile: Profile =
    profile ??
    ({
      id: user.id,
      tenant_id: null,
      email: user.email ?? null,
      full_name: (user.user_metadata?.full_name as string) ?? null,
      phone: (user.user_metadata?.phone as string) ?? null,
      role: 'owner',
      locale: 'bn',
      // Empty means "fall back to the role defaults", which is what
      // app.default_permissions() does server-side for a real row.
      permissions: {},
      avatar_url: null,
      is_demo: false,
      is_active: true,
      last_login_at: null,
      // A synthesised profile belongs to someone mid-signup, who chose their
      // own password a moment ago. Nothing to prompt them about.
      must_change_password: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } satisfies Profile);

  const emailIsSuperAdmin = Boolean(
    user.email && envSuperAdmins().includes(user.email.toLowerCase()),
  );
  const isSuperAdmin = resolvedProfile.role === 'super_admin' || emailIsSuperAdmin;

  let tenant: Tenant | null = null;
  let settings: TenantSettings | null = null;
  let plan: Plan | null = null;
  let features: FeatureMap = {};

  if (resolvedProfile.tenant_id) {
    const [tenantRes, settingsRes, featuresRes] = await Promise.all([
      supabase.from('tenants').select('*').eq('id', resolvedProfile.tenant_id).maybeSingle(),
      supabase
        .from('tenant_settings')
        .select('*')
        .eq('tenant_id', resolvedProfile.tenant_id)
        .maybeSingle(),
      supabase.rpc('tenant_features', { p_tenant: resolvedProfile.tenant_id }),
    ]);

    tenant = tenantRes.data ?? null;
    settings = settingsRes.data ?? null;
    features = (featuresRes.data as FeatureMap) ?? {};

    if (tenant?.plan_id) {
      const { data } = await supabase.from('plans').select('*').eq('id', tenant.plan_id).maybeSingle();
      plan = data ?? null;
    }
  }

  const trialDaysLeft =
    tenant && tenant.subscription_status === 'trialing'
      ? Math.max(
          0,
          Math.ceil((new Date(tenant.trial_ends_at).getTime() - Date.now()) / 86_400_000),
        )
      : null;

  return {
    userId: user.id,
    email: user.email ?? null,
    profile: resolvedProfile,
    tenant,
    settings,
    plan,
    features,
    isSuperAdmin,
    trialDaysLeft,
  };
}

/** Requires a session. Redirects to /login otherwise. */
export async function requireSession(nextPath = '/dashboard'): Promise<SessionContext> {
  const session = await getSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}

/**
 * Requires a session attached to a tenant. A signed-in user without a tenant
 * has not finished onboarding, so send them there.
 */
export async function requireTenant(nextPath = '/dashboard'): Promise<
  SessionContext & { tenant: Tenant }
> {
  const session = await requireSession(nextPath);

  if (session.isSuperAdmin && !session.tenant) {
    // The platform owner has no shop of their own.
    redirect('/super-admin');
  }

  if (!session.tenant) {
    redirect('/onboarding');
  }

  return session as SessionContext & { tenant: Tenant };
}

/**
 * Requires platform-admin rights and hands back a service-role client.
 *
 * This is the ONLY approved way to obtain an RLS-bypassing client in a route:
 * the identity check happens first, against the user's own session, so a
 * service key can never be reached by a tenant user.
 */
export async function requireSuperAdmin() {
  const session = await getSession();

  if (!session) {
    redirect('/login?next=%2Fsuper-admin');
  }
  if (!session.isSuperAdmin) {
    redirect('/dashboard');
  }

  return { session, admin: createAdminClient() };
}

/** Non-redirecting variant for API routes, which must answer with a status. */
export async function checkSuperAdmin(): Promise<SessionContext | null> {
  const session = await getSession();
  return session?.isSuperAdmin ? session : null;
}

export function roleAtLeast(role: UserRole, minimum: UserRole): boolean {
  const rank: Record<UserRole, number> = {
    staff: 1,
    cashier: 2,
    manager: 3,
    owner: 4,
    super_admin: 5,
  };
  return rank[role] >= rank[minimum];
}

/** Writes an audit row. Never throws: auditing must not break the action. */
export async function audit(input: {
  tenantId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  meta?: Record<string, unknown>;
}) {
  try {
    const supabase = await createClient();
    await supabase.from('audit_logs').insert({
      tenant_id: input.tenantId ?? null,
      actor_id: input.actorId ?? null,
      actor_email: input.actorEmail ?? null,
      action: input.action,
      entity: input.entity ?? null,
      entity_id: input.entityId ?? null,
      meta: (input.meta ?? {}) as never,
    });
  } catch {
    // Swallow: an audit failure should never surface to the user.
  }
}
