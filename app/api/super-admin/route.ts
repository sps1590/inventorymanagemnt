import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkSuperAdmin } from '@/lib/auth/session';
import { createAdminClient, hasServiceRole } from '@/lib/supabase/server';

/**
 * Platform administration mutations.
 *
 * Every request is gated by `checkSuperAdmin()`, which validates the caller's
 * own session against the database BEFORE a service-role client is created.
 * The service key never reaches the browser and is never used on an unverified
 * request — that ordering is the whole security property of this file.
 */

const Body = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('plan.upsert'),
    id: z.string().uuid().optional(),
    code: z.string().min(2).max(40),
    name_en: z.string().min(1),
    name_bn: z.string().min(1),
    description_en: z.string().optional().nullable(),
    description_bn: z.string().optional().nullable(),
    price_bdt: z.number().min(0),
    trial_days: z.number().int().min(0).max(365).optional(),
    features: z.array(z.string()).optional(),
    is_active: z.boolean().optional(),
    is_public: z.boolean().optional(),
    sort_order: z.number().int().optional(),
  }),
  z.object({
    action: z.literal('plan.toggle'),
    id: z.string().uuid(),
    field: z.enum(['is_active', 'is_public']),
    value: z.boolean(),
  }),
  z.object({
    action: z.literal('addon.price'),
    id: z.string().uuid(),
    price_bdt: z.number().min(0),
    is_active: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('tenant_addon.set_status'),
    tenantId: z.string().uuid(),
    addonId: z.string().uuid(),
    status: z.enum(['pending', 'active', 'disabled', 'expired']),
    months: z.number().int().min(1).max(36).optional(),
  }),
  z.object({
    action: z.literal('tenant.set_active'),
    tenantId: z.string().uuid(),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal('tenant.extend_trial'),
    tenantId: z.string().uuid(),
    days: z.number().int().min(1).max(365),
  }),
  z.object({
    action: z.literal('tenant.assign_plan'),
    tenantId: z.string().uuid(),
    planId: z.string().uuid(),
    status: z.enum(['trialing', 'free', 'active', 'past_due', 'canceled', 'suspended']),
  }),
  z.object({
    action: z.literal('flag.set'),
    tenantId: z.string().uuid(),
    flagKey: z.string().min(2).max(60),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal('flag.clear'),
    tenantId: z.string().uuid(),
    flagKey: z.string().min(2).max(60),
  }),
  z.object({
    action: z.literal('setting.save'),
    key: z.string().min(2).max(60),
    value: z.record(z.string(), z.unknown()),
  }),
]);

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
    return NextResponse.json(
      { error: 'Invalid request', detail: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const admin = createAdminClient();

  async function audit(action: string, entity: string, entityId: string, meta: unknown) {
    await admin.from('audit_logs').insert({
      tenant_id: null,
      actor_id: session!.userId,
      actor_email: session!.email,
      action,
      entity,
      entity_id: entityId,
      meta: meta as never,
    } as never);
  }

  switch (input.action) {
    case 'plan.upsert': {
      const row = {
        code: input.code,
        name_en: input.name_en,
        name_bn: input.name_bn,
        description_en: input.description_en ?? null,
        description_bn: input.description_bn ?? null,
        price_bdt: input.price_bdt,
        trial_days: input.trial_days ?? 0,
        features: (input.features ?? []) as never,
        is_active: input.is_active ?? true,
        is_public: input.is_public ?? false,
        sort_order: input.sort_order ?? 0,
      };

      const { data, error } = input.id
        ? await admin.from('plans').update(row as never).eq('id', input.id).select('id').single()
        : await admin.from('plans').insert(row as never).select('id').single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await audit('plan.upsert', 'plans', data!.id, row);
      return NextResponse.json({ ok: true, id: data!.id });
    }

    case 'plan.toggle': {
      const { error } = await admin
        .from('plans')
        .update({ [input.field]: input.value } as never)
        .eq('id', input.id);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await audit('plan.toggle', 'plans', input.id, { [input.field]: input.value });
      return NextResponse.json({ ok: true });
    }

    case 'addon.price': {
      const { error } = await admin
        .from('addons')
        .update({
          price_bdt: input.price_bdt,
          ...(input.is_active === undefined ? {} : { is_active: input.is_active }),
        } as never)
        .eq('id', input.id);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await audit('addon.price', 'addons', input.id, { price_bdt: input.price_bdt });
      return NextResponse.json({ ok: true });
    }

    case 'tenant_addon.set_status': {
      // Activation is the billing gate: it is what actually unlocks the paid
      // notification feature for a tenant.
      const expires =
        input.status === 'active'
          ? new Date(Date.now() + (input.months ?? 1) * 30 * 86_400_000).toISOString()
          : null;

      const { error } = await admin.from('tenant_addons').upsert(
        {
          tenant_id: input.tenantId,
          addon_id: input.addonId,
          status: input.status,
          activated_at: input.status === 'active' ? new Date().toISOString() : null,
          expires_at: expires,
          activated_by: session.userId,
        } as never,
        { onConflict: 'tenant_id,addon_id' },
      );

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await audit('tenant_addon.set_status', 'tenant_addons', input.tenantId, {
        addon: input.addonId,
        status: input.status,
      });
      return NextResponse.json({ ok: true });
    }

    case 'tenant.set_active': {
      const { error } = await admin
        .from('tenants')
        .update({
          is_active: input.isActive,
          subscription_status: input.isActive ? 'trialing' : 'suspended',
        } as never)
        .eq('id', input.tenantId);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await audit('tenant.set_active', 'tenants', input.tenantId, { active: input.isActive });
      return NextResponse.json({ ok: true });
    }

    case 'tenant.extend_trial': {
      const { data: tenant } = await admin
        .from('tenants')
        .select('trial_ends_at')
        .eq('id', input.tenantId)
        .maybeSingle();

      // Extend from today when the trial has already lapsed, otherwise from
      // its current end — so an extension always adds the full window.
      const base = tenant?.trial_ends_at ? new Date(tenant.trial_ends_at) : new Date();
      const from = base.getTime() > Date.now() ? base : new Date();
      const next = new Date(from.getTime() + input.days * 86_400_000).toISOString();

      const { error } = await admin
        .from('tenants')
        .update({ trial_ends_at: next, subscription_status: 'trialing' } as never)
        .eq('id', input.tenantId);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await audit('tenant.extend_trial', 'tenants', input.tenantId, { days: input.days });
      return NextResponse.json({ ok: true, trialEndsAt: next });
    }

    case 'tenant.assign_plan': {
      const { error } = await admin
        .from('tenants')
        .update({ plan_id: input.planId, subscription_status: input.status } as never)
        .eq('id', input.tenantId);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await audit('tenant.assign_plan', 'tenants', input.tenantId, {
        plan: input.planId,
        status: input.status,
      });
      return NextResponse.json({ ok: true });
    }

    case 'flag.set': {
      const { error } = await admin.from('tenant_feature_flags').upsert(
        {
          tenant_id: input.tenantId,
          flag_key: input.flagKey,
          enabled: input.enabled,
          updated_by: session.userId,
        } as never,
        { onConflict: 'tenant_id,flag_key' },
      );

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await audit('flag.set', 'tenant_feature_flags', input.tenantId, {
        key: input.flagKey,
        enabled: input.enabled,
      });
      return NextResponse.json({ ok: true });
    }

    case 'flag.clear': {
      const { error } = await admin
        .from('tenant_feature_flags')
        .delete()
        .eq('tenant_id', input.tenantId)
        .eq('flag_key', input.flagKey);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    case 'setting.save': {
      const { error } = await admin
        .from('platform_settings')
        .update({ value: input.value as never, updated_by: session.userId } as never)
        .eq('key', input.key);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      // Never log the secret values themselves — only which key changed.
      await audit('setting.save', 'platform_settings', input.key, {
        fields: Object.keys(input.value),
      });
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}
