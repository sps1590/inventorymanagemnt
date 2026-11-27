-- =============================================================================
-- InvoSmart :: 0001 :: Core tenancy, enums, helper functions
-- -----------------------------------------------------------------------------
-- Establishes the multi-tenant spine:
--   * app.* helper functions used by EVERY RLS policy
--   * plans / addons (platform level, no tenant_id)
--   * tenants / profiles / tenant_settings
--   * feature flags, platform settings, audit log
-- =============================================================================

create extension if not exists "pgcrypto" with schema extensions;
create extension if not exists "pg_trgm" with schema extensions;

-- Dedicated schema for security helpers so RLS policies never depend on a
-- mutable search_path.
create schema if not exists app;
grant usage on schema app to anon, authenticated, service_role;

-- =============================================================================
-- ENUMS
-- =============================================================================
do $$
begin
  if not exists (select 1 from pg_type where typname = 'business_type') then
    create type public.business_type as enum ('grocery', 'pharmacy', 'restaurant');
  end if;

  if not exists (select 1 from pg_type where typname = 'user_role') then
    -- super_admin is the platform owner and has tenant_id = NULL
    create type public.user_role as enum ('super_admin', 'owner', 'manager', 'cashier', 'staff');
  end if;

  if not exists (select 1 from pg_type where typname = 'subscription_status') then
    create type public.subscription_status as enum
      ('trialing', 'free', 'active', 'past_due', 'canceled', 'suspended');
  end if;

  if not exists (select 1 from pg_type where typname = 'addon_status') then
    create type public.addon_status as enum ('pending', 'active', 'disabled', 'expired');
  end if;

  if not exists (select 1 from pg_type where typname = 'location_kind') then
    create type public.location_kind as enum ('warehouse', 'store', 'rack');
  end if;

  if not exists (select 1 from pg_type where typname = 'product_kind') then
    create type public.product_kind as enum ('goods', 'raw_material', 'menu_item');
  end if;

  if not exists (select 1 from pg_type where typname = 'movement_type') then
    create type public.movement_type as enum (
      'purchase', 'purchase_return', 'sale', 'sale_return',
      'adjustment', 'transfer_in', 'transfer_out', 'wastage',
      'recipe_consume', 'opening'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'vendor_order_status') then
    create type public.vendor_order_status as enum
      ('open', 'partially_received', 'received', 'canceled');
  end if;

  if not exists (select 1 from pg_type where typname = 'payment_status') then
    create type public.payment_status as enum ('unpaid', 'partial', 'paid');
  end if;

  if not exists (select 1 from pg_type where typname = 'doc_status') then
    create type public.doc_status as enum ('draft', 'posted', 'void');
  end if;

  if not exists (select 1 from pg_type where typname = 'ocr_status') then
    create type public.ocr_status as enum
      ('uploaded', 'processing', 'parsed', 'failed', 'committed');
  end if;

  if not exists (select 1 from pg_type where typname = 'sale_type') then
    create type public.sale_type as enum ('cash', 'credit', 'mixed');
  end if;

  if not exists (select 1 from pg_type where typname = 'sale_channel') then
    create type public.sale_channel as enum ('pos', 'restaurant', 'online');
  end if;

  if not exists (select 1 from pg_type where typname = 'payment_method') then
    create type public.payment_method as enum
      ('cash', 'bkash', 'nagad', 'rocket', 'card', 'bank', 'credit', 'mixed');
  end if;

  if not exists (select 1 from pg_type where typname = 'sale_status') then
    create type public.sale_status as enum ('completed', 'parked', 'void');
  end if;

  if not exists (select 1 from pg_type where typname = 'baki_txn_type') then
    create type public.baki_txn_type as enum
      ('opening', 'credit_sale', 'payment', 'adjustment', 'write_off', 'sale_return');
  end if;

  if not exists (select 1 from pg_type where typname = 'notify_channel') then
    create type public.notify_channel as enum ('sms', 'whatsapp', 'email');
  end if;

  if not exists (select 1 from pg_type where typname = 'notify_status') then
    create type public.notify_status as enum
      ('preview', 'queued', 'sent', 'failed', 'blocked_unpaid');
  end if;

  if not exists (select 1 from pg_type where typname = 'resto_order_status') then
    create type public.resto_order_status as enum
      ('open', 'sent_to_kitchen', 'preparing', 'ready', 'served', 'billed', 'canceled');
  end if;

  if not exists (select 1 from pg_type where typname = 'resto_order_type') then
    create type public.resto_order_type as enum ('dine_in', 'takeaway', 'delivery');
  end if;

  if not exists (select 1 from pg_type where typname = 'resto_item_status') then
    create type public.resto_item_status as enum
      ('pending', 'preparing', 'ready', 'served', 'void');
  end if;

  if not exists (select 1 from pg_type where typname = 'table_status') then
    create type public.table_status as enum ('free', 'occupied', 'reserved');
  end if;

  if not exists (select 1 from pg_type where typname = 'alert_type') then
    create type public.alert_type as enum (
      'low_stock', 'out_of_stock', 'expiry_90', 'expiry_60', 'expiry_30',
      'expired', 'dead_stock', 'baki_overdue', 'vendor_due'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'alert_severity') then
    create type public.alert_severity as enum ('info', 'warning', 'critical');
  end if;
end$$;

-- =============================================================================
-- PLATFORM TABLES (no tenant_id — readable by all, writable by super_admin)
-- =============================================================================

-- Subscription plans. Fully editable by the Super Admin at runtime.
create table if not exists public.plans (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  name_en         text not null,
  name_bn         text not null,
  description_en  text,
  description_bn  text,
  price_bdt       numeric(12, 2) not null default 0,
  billing_period  text not null default 'monthly'
                    check (billing_period in ('monthly', 'yearly', 'lifetime')),
  trial_days      integer not null default 0,
  -- Feature keys unlocked by this plan. See lib/features/flags.ts
  features        jsonb not null default '[]'::jsonb,
  -- Hard limits, e.g. {"max_users":3,"max_products":500,"max_branches":1}
  limits          jsonb not null default '{}'::jsonb,
  -- is_active  -> plan exists and can be assigned
  -- is_public  -> plan is visible on pricing / registration pages
  is_active       boolean not null default true,
  is_public       boolean not null default false,
  is_default      boolean not null default false,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.plans is
  'SaaS subscription plans. Paid plans ship is_public=false and are revealed by the Super Admin.';

-- Paid add-ons sold independently of the plan (e.g. Baki notifications).
create table if not exists public.addons (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  name_en         text not null,
  name_bn         text not null,
  description_en  text,
  description_bn  text,
  price_bdt       numeric(12, 2) not null default 0,
  billing_period  text not null default 'monthly'
                    check (billing_period in ('monthly', 'yearly', 'one_time')),
  -- Feature keys unlocked while this add-on is active
  features        jsonb not null default '[]'::jsonb,
  is_active       boolean not null default true,
  requires_manual_approval boolean not null default true,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.addons is
  'Paid add-ons. `baki_notifications` (SMS/WhatsApp/Email) is paid from day one.';

-- Global platform configuration: SMS gateway, WhatsApp API, SMTP, pricing flags.
-- Secrets live here so the Super Admin can rotate them without a redeploy.
create table if not exists public.platform_settings (
  key         text primary key,
  value       jsonb not null default '{}'::jsonb,
  -- is_secret rows are never returned to the browser in full; the UI shows a mask
  is_secret   boolean not null default false,
  label_en    text,
  label_bn    text,
  updated_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now()
);

-- =============================================================================
-- TENANTS
-- =============================================================================
create table if not exists public.tenants (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  slug                text not null unique,
  business_type       public.business_type not null,
  owner_user_id       uuid references auth.users (id) on delete set null,
  plan_id             uuid references public.plans (id) on delete set null,
  subscription_status public.subscription_status not null default 'trialing',
  trial_started_at    timestamptz not null default now(),
  trial_ends_at       timestamptz not null default (now() + interval '30 days'),
  phone               text,
  email               text,
  address             text,
  logo_url            text,
  currency            text not null default 'BDT',
  timezone            text not null default 'Asia/Dhaka',
  locale              text not null default 'bn' check (locale in ('en', 'bn')),
  is_demo             boolean not null default false,
  is_active           boolean not null default true,
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists tenants_business_type_idx on public.tenants (business_type);
create index if not exists tenants_status_idx on public.tenants (subscription_status);

-- Per-tenant operational preferences (business rules the owner can tune).
create table if not exists public.tenant_settings (
  tenant_id             uuid primary key references public.tenants (id) on delete cascade,
  invoice_prefix        text not null default 'INV',
  invoice_next_number   integer not null default 1,
  purchase_prefix       text not null default 'PUR',
  order_prefix          text not null default 'ORD',
  -- Inventory rules
  fefo_strict           boolean not null default false,  -- pharmacy: force earliest-expiry batch
  block_expired_sales   boolean not null default true,
  allow_negative_stock  boolean not null default false,
  expiry_alert_days     integer[] not null default '{90,60,30}',
  dead_stock_days       integer not null default 90,
  default_low_stock_qty numeric(14, 3) not null default 5,
  -- Baki rules
  baki_enabled          boolean not null default true,
  baki_default_limit    numeric(14, 2) not null default 0,
  baki_reminder_after_days integer not null default 7,
  baki_aging_buckets    integer[] not null default '{30,60,90}',
  -- Receipt
  receipt_footer_en     text default 'Thank you for shopping with us.',
  receipt_footer_bn     text default 'আমাদের সাথে কেনাকাটা করার জন্য ধন্যবাদ।',
  receipt_width         text not null default '80mm'
                          check (receipt_width in ('58mm', '80mm', 'a4')),
  show_location_in_pos  boolean not null default true,
  updated_at            timestamptz not null default now()
);

-- =============================================================================
-- PROFILES (1:1 with auth.users)
-- =============================================================================
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  tenant_id     uuid references public.tenants (id) on delete cascade,
  email         text,
  full_name     text,
  phone         text,
  role          public.user_role not null default 'owner',
  locale        text not null default 'bn' check (locale in ('en', 'bn')),
  avatar_url    text,
  is_demo       boolean not null default false,
  is_active     boolean not null default true,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- The platform owner is never attached to a tenant. Other roles may sit with
  -- tenant_id NULL only transiently: that is the "signed up, not yet onboarded"
  -- state, which the onboarding flow resolves by creating the tenant.
  constraint profiles_super_admin_has_no_tenant_chk check (
    role <> 'super_admin' or tenant_id is null
  )
);

create index if not exists profiles_tenant_idx on public.profiles (tenant_id);
create index if not exists profiles_role_idx on public.profiles (role);

-- =============================================================================
-- SECURITY HELPERS
-- -----------------------------------------------------------------------------
-- These are SECURITY DEFINER + `search_path = ''` so that:
--   1. they can read public.profiles without triggering profiles' own RLS
--      (which would recurse infinitely), and
--   2. they cannot be hijacked by a caller-controlled search_path.
-- =============================================================================

create or replace function app.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.tenant_id
  from public.profiles p
  where p.id = auth.uid()
$$;

comment on function app.current_tenant_id is
  'Tenant of the calling user, or NULL for super_admin / anonymous.';

create or replace function app.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role = 'super_admin' and p.is_active
     from public.profiles p
     where p.id = auth.uid()),
    false
  )
$$;

create or replace function app.current_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid()
$$;

-- True when the caller may read/write rows belonging to `target_tenant`.
-- This single predicate backs every tenant-scoped RLS policy.
create or replace function app.can_access_tenant(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    app.is_super_admin()
    or (target_tenant is not null and target_tenant = app.current_tenant_id())
$$;

-- Write access additionally requires an active, non-read-only role.
create or replace function app.can_write_tenant(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    app.is_super_admin()
    or (
      target_tenant is not null
      and target_tenant = app.current_tenant_id()
      and coalesce(
        (select p.is_active from public.profiles p where p.id = auth.uid()),
        false
      )
    )
$$;

grant execute on function
  app.current_tenant_id(), app.is_super_admin(), app.current_role(),
  app.can_access_tenant(uuid), app.can_write_tenant(uuid)
to anon, authenticated, service_role;

-- =============================================================================
-- TENANT ADD-ONS & FEATURE FLAGS
-- =============================================================================
create table if not exists public.tenant_addons (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references public.tenants (id) on delete cascade,
  addon_id           uuid not null references public.addons (id) on delete cascade,
  status             public.addon_status not null default 'pending',
  price_override_bdt numeric(12, 2),
  requested_at       timestamptz not null default now(),
  activated_at       timestamptz,
  expires_at         timestamptz,
  activated_by       uuid references auth.users (id) on delete set null,
  note               text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (tenant_id, addon_id)
);

comment on table public.tenant_addons is
  'Add-on subscriptions per tenant. status=pending means the owner opted in at '
  'registration but the Super Admin has not activated (and billed) it yet.';

-- Per-tenant manual overrides that beat the plan/add-on computation.
create table if not exists public.tenant_feature_flags (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants (id) on delete cascade,
  flag_key   text not null,
  enabled    boolean not null default true,
  note       text,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (tenant_id, flag_key)
);

-- =============================================================================
-- DEMO ACCOUNTS (shown inside Super Admin + Test Panel)
-- -----------------------------------------------------------------------------
-- Holds the credentials of the pre-seeded demo logins so the platform owner can
-- read and one-click into them from the UI, exactly as the spec requires.
-- RLS: super_admin only. These are throwaway test accounts, never real users.
-- =============================================================================
create table if not exists public.demo_accounts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid references auth.users (id) on delete cascade,
  tenant_id      uuid references public.tenants (id) on delete cascade,
  email          text not null unique,
  -- Display-only copy of the seeded demo password. Demo accounts hold no real
  -- data; this exists solely so the Super Admin UI can show + autofill them.
  password_plain text not null,
  label_en       text not null,
  label_bn       text not null,
  business_type  public.business_type,
  role           public.user_role not null default 'owner',
  is_active      boolean not null default true,
  note           text,
  created_at     timestamptz not null default now()
);

-- =============================================================================
-- AUDIT LOG
-- =============================================================================
create table if not exists public.audit_logs (
  id         bigserial primary key,
  tenant_id  uuid references public.tenants (id) on delete cascade,
  actor_id   uuid references auth.users (id) on delete set null,
  actor_email text,
  action     text not null,
  entity     text,
  entity_id  text,
  meta       jsonb not null default '{}'::jsonb,
  ip         text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_tenant_created_idx
  on public.audit_logs (tenant_id, created_at desc);
create index if not exists audit_logs_action_idx on public.audit_logs (action);

-- =============================================================================
-- updated_at maintenance
-- =============================================================================
create or replace function app.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'plans', 'addons', 'tenants', 'tenant_settings', 'profiles',
    'tenant_addons', 'tenant_feature_flags'
  ]
  loop
    execute format(
      'drop trigger if exists trg_%1$s_touch on public.%1$s;
       create trigger trg_%1$s_touch before update on public.%1$s
       for each row execute function app.touch_updated_at();', t);
  end loop;
end$$;
