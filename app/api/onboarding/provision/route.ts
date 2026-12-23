import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { slugify } from '@/lib/utils';
import type { BusinessType } from '@/lib/types/database';

const Body = z.object({
  shopName: z.string().min(2).max(120),
  businessType: z.enum(['grocery', 'pharmacy', 'restaurant']),
  phone: z.string().max(32).optional().default(''),
  address: z.string().max(400).optional().default(''),
  whatsapp: z.string().max(32).optional().default(''),
  locale: z.enum(['en', 'bn', 'hi', 'ur', 'ar', 'ne']).optional().default('bn'),
  wantsBakiNotifications: z.boolean().optional().default(false),
});

/**
 * Creates the tenant for a freshly registered owner.
 *
 * Runs as the signed-in user, NOT with the service role: the RLS policy
 * `tenants_insert` permits exactly one tenant per user who does not have one
 * yet, so the database is the thing enforcing "one shop per owner", not this
 * handler.
 *
 * Business-type defaults applied here:
 *   pharmacy  -> strict FEFO + block expired sales (regulatory expectation)
 *   grocery   -> FEFO advisory, expired sales still blocked
 *   restaurant-> short expiry windows for perishables
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const input = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, tenant_id, role')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.tenant_id) {
    return NextResponse.json({ tenantId: profile.tenant_id, alreadyProvisioned: true });
  }

  // The default plan is the free, fully-featured 30-day tier.
  const { data: plan } = await supabase
    .from('plans')
    .select('id, trial_days')
    .eq('is_default', true)
    .eq('is_active', true)
    .maybeSingle();

  const trialDays = plan?.trial_days ?? 30;

  // Slugs must be unique platform-wide; retry with a suffix on collision.
  const base = slugify(input.shopName);
  let slug = base;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: clash } = await supabase
      .from('tenants')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();
    if (!clash) break;
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .insert({
      name: input.shopName,
      slug,
      business_type: input.businessType as BusinessType,
      owner_user_id: user.id,
      plan_id: plan?.id ?? null,
      subscription_status: 'trialing',
      trial_ends_at: new Date(Date.now() + trialDays * 86_400_000).toISOString(),
      phone: input.phone || null,
      email: user.email ?? null,
      address: input.address || null,
      locale: input.locale,
    })
    .select('id')
    .single();

  if (tenantError || !tenant) {
    return NextResponse.json(
      { error: tenantError?.message ?? 'Could not create the shop' },
      { status: 400 },
    );
  }

  // Attach the owner to the shop they just created. The profiles privilege
  // guard permits this exact transition (no tenant -> a tenant you own) and
  // rejects every other tenant_id change, so no service role is needed.
  const { error: linkError } = await supabase
    .from('profiles')
    .update({ tenant_id: tenant.id, locale: input.locale })
    .eq('id', user.id);

  if (linkError) {
    return NextResponse.json({ error: linkError.message }, { status: 400 });
  }

  const perTypeSettings: Record<BusinessType, Record<string, unknown>> = {
    pharmacy: {
      invoice_prefix: 'RX',
      fefo_strict: true,
      block_expired_sales: true,
      expiry_alert_days: [90, 60, 30],
      default_low_stock_qty: 10,
    },
    grocery: {
      invoice_prefix: 'INV',
      fefo_strict: false,
      block_expired_sales: true,
      expiry_alert_days: [90, 30],
      default_low_stock_qty: 5,
    },
    restaurant: {
      invoice_prefix: 'RST',
      fefo_strict: false,
      block_expired_sales: true,
      expiry_alert_days: [30, 15],
      default_low_stock_qty: 3,
      dead_stock_days: 30,
    },
  };

  await supabase.from('tenant_settings').insert({
    tenant_id: tenant.id,
    whatsapp_number: input.whatsapp || null,
    ...perTypeSettings[input.businessType],
  });

  // Seed a usable default location tree so stock can be received immediately.
  const { data: godown } = await supabase
    .from('locations')
    .insert({ tenant_id: tenant.id, kind: 'warehouse', name: 'Main Godown', code: 'GD' })
    .select('id')
    .single();

  if (godown) {
    const { data: store } = await supabase
      .from('locations')
      .insert({
        tenant_id: tenant.id,
        parent_id: godown.id,
        kind: 'store',
        name: 'Shop Floor',
        code: 'SF',
      })
      .select('id')
      .single();

    if (store) {
      await supabase.from('locations').insert({
        tenant_id: tenant.id,
        parent_id: store.id,
        kind: 'rack',
        name: 'Shelf 1',
        code: 'S1',
      });
    }
  }

  // Record the add-on opt-in as PENDING. It is a paid feature, so nothing is
  // unlocked until the Super Admin activates it after payment.
  if (input.wantsBakiNotifications) {
    const { data: addon } = await supabase
      .from('addons')
      .select('id')
      .eq('code', 'baki_notifications')
      .maybeSingle();

    if (addon) {
      // Enabled outright. This used to file a 'pending' request "awaiting
      // payment and activation" — but nothing is paid and nothing processes
      // that queue any more, so every new shop left a request that would sit
      // in the Super Admin panel forever.
      await supabase.from('tenant_addons').insert({
        tenant_id: tenant.id,
        addon_id: addon.id,
        status: 'active',
        note: 'Enabled at registration. The product is free, so no approval is needed.',
      });
    }
  }

  await supabase.from('audit_logs').insert({
    tenant_id: tenant.id,
    actor_id: user.id,
    actor_email: user.email ?? null,
    action: 'tenant.created',
    entity: 'tenants',
    entity_id: tenant.id,
    meta: {
      business_type: input.businessType,
      requested_addon: input.wantsBakiNotifications,
    },
  });

  return NextResponse.json({ tenantId: tenant.id });
}
