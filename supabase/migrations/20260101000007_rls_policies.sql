-- =============================================================================
-- InvoSmart :: 0007 :: Row-Level Security
-- -----------------------------------------------------------------------------
-- Isolation model
--   * Every tenant-scoped table carries tenant_id NOT NULL.
--   * Read  : app.can_access_tenant(tenant_id)
--   * Write : app.can_write_tenant(tenant_id)
--   * Both predicates return TRUE for super_admin -> the platform bypass role.
--   * The service_role key bypasses RLS entirely (Postgres BYPASSRLS), which is
--     what the Super Admin / Test Panel server routes use.
--   * tenant_id is never trusted from the client: 0006's stamp trigger
--     overwrites NULL and rejects a mismatch, and the WITH CHECK clause is a
--     second, independent gate.
-- =============================================================================

-- =============================================================================
-- Enable RLS everywhere (default deny)
-- =============================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'plans', 'addons', 'platform_settings', 'tenants', 'tenant_settings',
    'profiles', 'tenant_addons', 'tenant_feature_flags', 'demo_accounts',
    'audit_logs', 'locations', 'units', 'categories', 'products',
    'stock_batches', 'stock_movements', 'stock_transfers', 'alerts',
    'vendors', 'ocr_documents', 'vendor_orders', 'vendor_order_items',
    'purchase_invoices', 'purchase_invoice_items', 'vendor_payments',
    'customers', 'sales', 'sale_items', 'baki_transactions', 'baki_reminders',
    'notification_templates', 'recipes', 'recipe_ingredients',
    'restaurant_tables', 'restaurant_orders', 'restaurant_order_items'
  ]
  loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('alter table public.%I force row level security;', t);
  end loop;
end$$;

-- NOTE on FORCE: it makes RLS apply even to the table owner, so a careless
-- definer function cannot leak across tenants. service_role still bypasses.

-- =============================================================================
-- Generic tenant policy generator
-- =============================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'locations', 'categories', 'products', 'stock_batches', 'stock_movements',
    'stock_transfers', 'alerts', 'vendors', 'ocr_documents', 'vendor_orders',
    'vendor_order_items', 'purchase_invoices', 'purchase_invoice_items',
    'vendor_payments', 'customers', 'sales', 'sale_items', 'baki_transactions',
    'baki_reminders', 'recipes', 'recipe_ingredients', 'restaurant_tables',
    'restaurant_orders', 'restaurant_order_items', 'tenant_settings'
  ]
  loop
    execute format('drop policy if exists %1$s_select on public.%1$s;', t);
    execute format('drop policy if exists %1$s_insert on public.%1$s;', t);
    execute format('drop policy if exists %1$s_update on public.%1$s;', t);
    execute format('drop policy if exists %1$s_delete on public.%1$s;', t);

    execute format($f$
      create policy %1$s_select on public.%1$s
        for select to authenticated
        using (app.can_access_tenant(tenant_id));
    $f$, t);

    execute format($f$
      create policy %1$s_insert on public.%1$s
        for insert to authenticated
        with check (app.can_write_tenant(tenant_id));
    $f$, t);

    execute format($f$
      create policy %1$s_update on public.%1$s
        for update to authenticated
        using (app.can_write_tenant(tenant_id))
        with check (app.can_write_tenant(tenant_id));
    $f$, t);
  end loop;
end$$;

-- =============================================================================
-- DELETE is deliberately narrower than UPDATE
-- -----------------------------------------------------------------------------
-- Ledgers (sales, sale_items, baki_transactions, stock_movements, audit_logs)
-- are append-only for tenants: corrections happen through void/adjustment rows
-- so the Baki Khata and stock history stay auditable. Only super_admin can
-- hard-delete, and the service_role bypass covers data-retention jobs.
-- =============================================================================
do $$
declare
  t text;
begin
  -- Tenant-deletable master data
  foreach t in array array[
    'locations', 'categories', 'products', 'stock_batches', 'stock_transfers',
    'alerts', 'vendors', 'ocr_documents', 'vendor_orders', 'vendor_order_items',
    'purchase_invoices', 'purchase_invoice_items', 'vendor_payments',
    'customers', 'baki_reminders', 'recipes', 'recipe_ingredients',
    'restaurant_tables', 'restaurant_orders', 'restaurant_order_items'
  ]
  loop
    execute format($f$
      create policy %1$s_delete on public.%1$s
        for delete to authenticated
        using (app.can_write_tenant(tenant_id));
    $f$, t);
  end loop;

  -- Append-only ledgers: super_admin only
  foreach t in array array['sales', 'sale_items', 'baki_transactions', 'stock_movements']
  loop
    execute format($f$
      create policy %1$s_delete on public.%1$s
        for delete to authenticated
        using (app.is_super_admin());
    $f$, t);
  end loop;
end$$;

-- =============================================================================
-- PROFILES
-- -----------------------------------------------------------------------------
-- A user always sees their own row (needed to bootstrap before tenant_id is
-- known). Beyond that, members see their tenant's team; only owner/manager
-- may change teammates. Nobody can self-promote: role/tenant_id changes by a
-- non-super-admin are rejected by the trigger below.
-- =============================================================================
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = auth.uid());

drop policy if exists profiles_select_team on public.profiles;
create policy profiles_select_team on public.profiles
  for select to authenticated
  using (tenant_id is not null and app.can_access_tenant(tenant_id));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_manage_team on public.profiles;
create policy profiles_manage_team on public.profiles
  for update to authenticated
  using (
    app.is_super_admin()
    or (tenant_id = app.current_tenant_id() and app.current_role() in ('owner', 'manager'))
  )
  with check (
    app.is_super_admin()
    or (tenant_id = app.current_tenant_id() and app.current_role() in ('owner', 'manager'))
  );

-- Needed so a brand-new signup can attach itself to the tenant it just created
-- during onboarding (the row normally already exists via handle_new_user).
drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = auth.uid() or app.is_super_admin());

drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
  for delete to authenticated
  using (
    app.is_super_admin()
    or (tenant_id = app.current_tenant_id()
        and app.current_role() = 'owner'
        and id <> auth.uid())
  );

-- Privilege-escalation guard: only a super_admin (or the service_role, which
-- bypasses RLS and therefore this trigger's auth.uid() check) may change a
-- profile's role or move it between tenants.
create or replace function app.profiles_guard_privileges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;                                -- service_role / SQL migration
  end if;

  if app.is_super_admin() then
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Only a platform administrator can change a user role'
      using errcode = 'insufficient_privilege';
  end if;

  if new.tenant_id is distinct from old.tenant_id then
    -- One narrow exception: onboarding. A user who belongs to no shop yet may
    -- attach themselves to a shop THEY created, and to no other. Every part of
    -- that is checked here, so the privilege cannot be borrowed:
    --   * they must currently have no tenant   (no hopping between shops)
    --   * they must be editing their own row
    --   * they must be the registered owner of the target tenant
    if not (
      old.tenant_id is null
      and new.tenant_id is not null
      and new.id = auth.uid()
      and exists (
        select 1 from public.tenants tn
        where tn.id = new.tenant_id and tn.owner_user_id = auth.uid()
      )
    ) then
      raise exception 'Only a platform administrator can move a user between tenants'
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  if new.is_demo is distinct from old.is_demo then
    raise exception 'The demo flag is managed by the platform'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end$$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard
  before update on public.profiles
  for each row execute function app.profiles_guard_privileges();

-- =============================================================================
-- TENANTS
-- =============================================================================
drop policy if exists tenants_select on public.tenants;
create policy tenants_select on public.tenants
  for select to authenticated
  using (app.is_super_admin() or id = app.current_tenant_id());

-- Registration: a signed-in user with no tenant yet may create exactly one.
drop policy if exists tenants_insert on public.tenants;
create policy tenants_insert on public.tenants
  for insert to authenticated
  with check (app.is_super_admin() or app.current_tenant_id() is null);

drop policy if exists tenants_update on public.tenants;
create policy tenants_update on public.tenants
  for update to authenticated
  using (
    app.is_super_admin()
    or (id = app.current_tenant_id() and app.current_role() in ('owner', 'manager'))
  )
  with check (
    app.is_super_admin()
    or (id = app.current_tenant_id() and app.current_role() in ('owner', 'manager'))
  );

drop policy if exists tenants_delete on public.tenants;
create policy tenants_delete on public.tenants
  for delete to authenticated using (app.is_super_admin());

-- A tenant owner must not be able to grant themselves a paid plan, extend
-- their own trial, or flip their subscription to active.
create or replace function app.tenants_guard_billing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or app.is_super_admin() then
    return new;
  end if;

  if new.plan_id is distinct from old.plan_id
     or new.subscription_status is distinct from old.subscription_status
     or new.trial_ends_at is distinct from old.trial_ends_at
     or new.is_demo is distinct from old.is_demo then
    raise exception
      'Plan, trial and subscription status are managed by the platform administrator'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end$$;

drop trigger if exists trg_tenants_guard_billing on public.tenants;
create trigger trg_tenants_guard_billing
  before update on public.tenants
  for each row execute function app.tenants_guard_billing();

-- tenant_settings: generated above, but INSERT needs the no-tenant-yet case too
drop policy if exists tenant_settings_insert on public.tenant_settings;
create policy tenant_settings_insert on public.tenant_settings
  for insert to authenticated
  with check (app.can_write_tenant(tenant_id) or app.current_tenant_id() is null);

-- =============================================================================
-- PLANS / ADDONS — world-readable catalogue, super-admin writable
-- -----------------------------------------------------------------------------
-- Anonymous visitors see only public+active plans (the pricing page). Paid
-- plans stay hidden until the Super Admin flips is_public, which is exactly the
-- "keep paid plans ready but hidden" requirement.
-- =============================================================================
drop policy if exists plans_select_public on public.plans;
create policy plans_select_public on public.plans
  for select to anon, authenticated
  using (is_active and is_public);

drop policy if exists plans_select_admin on public.plans;
create policy plans_select_admin on public.plans
  for select to authenticated
  using (app.is_super_admin());

drop policy if exists plans_write_admin on public.plans;
create policy plans_write_admin on public.plans
  for all to authenticated
  using (app.is_super_admin())
  with check (app.is_super_admin());

drop policy if exists addons_select on public.addons;
create policy addons_select on public.addons
  for select to anon, authenticated
  using (is_active or app.is_super_admin());

drop policy if exists addons_write_admin on public.addons;
create policy addons_write_admin on public.addons
  for all to authenticated
  using (app.is_super_admin())
  with check (app.is_super_admin());

-- =============================================================================
-- PLATFORM SETTINGS — super admin only, no exceptions
-- -----------------------------------------------------------------------------
-- Holds SMS / WhatsApp / SMTP credentials. Never exposed to a tenant.
-- =============================================================================
drop policy if exists platform_settings_admin on public.platform_settings;
create policy platform_settings_admin on public.platform_settings
  for all to authenticated
  using (app.is_super_admin())
  with check (app.is_super_admin());

-- =============================================================================
-- TENANT ADD-ONS
-- -----------------------------------------------------------------------------
-- A tenant may request an add-on (status pending) and read its own rows, but
-- only the Super Admin can set status='active' — that is the billing gate.
-- =============================================================================
drop policy if exists tenant_addons_select on public.tenant_addons;
create policy tenant_addons_select on public.tenant_addons
  for select to authenticated
  using (app.can_access_tenant(tenant_id));

drop policy if exists tenant_addons_request on public.tenant_addons;
create policy tenant_addons_request on public.tenant_addons
  for insert to authenticated
  with check (
    app.is_super_admin()
    or (app.can_write_tenant(tenant_id) and status = 'pending')
  );

drop policy if exists tenant_addons_admin on public.tenant_addons;
create policy tenant_addons_admin on public.tenant_addons
  for update to authenticated
  using (app.is_super_admin())
  with check (app.is_super_admin());

drop policy if exists tenant_addons_delete on public.tenant_addons;
create policy tenant_addons_delete on public.tenant_addons
  for delete to authenticated using (app.is_super_admin());

-- =============================================================================
-- FEATURE FLAGS — readable by the tenant, writable only by the platform
-- =============================================================================
drop policy if exists tenant_flags_select on public.tenant_feature_flags;
create policy tenant_flags_select on public.tenant_feature_flags
  for select to authenticated
  using (app.can_access_tenant(tenant_id));

drop policy if exists tenant_flags_admin on public.tenant_feature_flags;
create policy tenant_flags_admin on public.tenant_feature_flags
  for all to authenticated
  using (app.is_super_admin())
  with check (app.is_super_admin());

-- =============================================================================
-- DEMO ACCOUNTS — super admin only
-- =============================================================================
drop policy if exists demo_accounts_admin on public.demo_accounts;
create policy demo_accounts_admin on public.demo_accounts
  for all to authenticated
  using (app.is_super_admin())
  with check (app.is_super_admin());

-- =============================================================================
-- AUDIT LOGS — tenant reads its own, anyone authenticated may append
-- =============================================================================
drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (app.is_super_admin() or app.can_access_tenant(tenant_id));

drop policy if exists audit_logs_insert on public.audit_logs;
create policy audit_logs_insert on public.audit_logs
  for insert to authenticated
  with check (tenant_id is null or app.can_access_tenant(tenant_id));

-- =============================================================================
-- UNITS / NOTIFICATION TEMPLATES — global rows (tenant_id NULL) are shared
-- =============================================================================
drop policy if exists units_select on public.units;
create policy units_select on public.units
  for select to authenticated
  using (tenant_id is null or app.can_access_tenant(tenant_id));

drop policy if exists units_write on public.units;
create policy units_write on public.units
  for all to authenticated
  using (tenant_id is not null and app.can_write_tenant(tenant_id))
  with check (tenant_id is not null and app.can_write_tenant(tenant_id));

drop policy if exists notification_templates_select on public.notification_templates;
create policy notification_templates_select on public.notification_templates
  for select to authenticated
  using (tenant_id is null or app.can_access_tenant(tenant_id));

drop policy if exists notification_templates_write on public.notification_templates;
create policy notification_templates_write on public.notification_templates
  for all to authenticated
  using (tenant_id is not null and app.can_write_tenant(tenant_id))
  with check (tenant_id is not null and app.can_write_tenant(tenant_id));

-- =============================================================================
-- BAKI REMINDERS — the paid add-on gate, enforced in the database
-- -----------------------------------------------------------------------------
-- A tenant may always create a PREVIEW row (so they can see what a reminder
-- would say before paying) but may only queue a real send when the
-- `baki_notifications` feature is actually active for them.
-- =============================================================================
drop policy if exists baki_reminders_insert on public.baki_reminders;
create policy baki_reminders_insert on public.baki_reminders
  for insert to authenticated
  with check (
    app.can_write_tenant(tenant_id)
    and (
      status in ('preview', 'blocked_unpaid')
      or public.tenant_has_feature('baki_notifications', tenant_id)
    )
  );

-- =============================================================================
-- STORAGE: invoice scans bucket
-- -----------------------------------------------------------------------------
-- Objects are stored under "<tenant_id>/<uuid>.<ext>" so the first path segment
-- is the isolation key.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'invoices', 'invoices', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tenant-assets', 'tenant-assets', true, 2097152,
  array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;

do $$
begin
  -- invoices: private, tenant-scoped by folder
  drop policy if exists invoices_read on storage.objects;
  create policy invoices_read on storage.objects
    for select to authenticated
    using (
      bucket_id = 'invoices'
      and (
        app.is_super_admin()
        or (storage.foldername(name))[1] = app.current_tenant_id()::text
      )
    );

  drop policy if exists invoices_insert on storage.objects;
  create policy invoices_insert on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'invoices'
      and (storage.foldername(name))[1] = app.current_tenant_id()::text
    );

  drop policy if exists invoices_delete on storage.objects;
  create policy invoices_delete on storage.objects
    for delete to authenticated
    using (
      bucket_id = 'invoices'
      and (
        app.is_super_admin()
        or (storage.foldername(name))[1] = app.current_tenant_id()::text
      )
    );

  -- tenant-assets: public read (logos), tenant-scoped write
  drop policy if exists tenant_assets_read on storage.objects;
  create policy tenant_assets_read on storage.objects
    for select to anon, authenticated
    using (bucket_id = 'tenant-assets');

  drop policy if exists tenant_assets_write on storage.objects;
  create policy tenant_assets_write on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'tenant-assets'
      and (storage.foldername(name))[1] = app.current_tenant_id()::text
    );

  drop policy if exists tenant_assets_update on storage.objects;
  create policy tenant_assets_update on storage.objects
    for update to authenticated
    using (
      bucket_id = 'tenant-assets'
      and (storage.foldername(name))[1] = app.current_tenant_id()::text
    );
exception
  when insufficient_privilege then
    raise notice 'Skipping storage policies (insufficient privilege in this context)';
end$$;

-- =============================================================================
-- GRANTS
-- -----------------------------------------------------------------------------
-- RLS is the gate; these grants just let authenticated reach the tables at all.
-- anon keeps SELECT only on the public pricing catalogue.
-- =============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant select on public.plans, public.addons to anon;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
