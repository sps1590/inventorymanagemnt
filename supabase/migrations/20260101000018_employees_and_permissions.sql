-- =============================================================================
-- InvoSmart :: 0018 :: Employees, HR records and per-user permissions
-- -----------------------------------------------------------------------------
-- Until now "the team" was whatever rows existed in `profiles`, which means a
-- person only existed if they had a login. That does not describe a real shop:
-- the delivery boy, the cleaner and the night guard are employees with salaries
-- and phone numbers who will never sign in to anything.
--
-- So `employees` is the HR record and `profiles` stays the login. An employee
-- MAY point at a profile; most will not. Deleting a login does not erase the
-- employment record, and hiring someone does not force you to create an account
-- for them.
--
-- Permissions live on `profiles`, because they are only meaningful for someone
-- who can sign in. They are edited through the employee screen, which is where
-- an owner thinks about them.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'employment_type') then
    create type public.employment_type as enum
      ('full_time', 'part_time', 'contract', 'daily_wage', 'intern');
  end if;

  if not exists (select 1 from pg_type where typname = 'salary_cycle') then
    create type public.salary_cycle as enum
      ('monthly', 'weekly', 'daily', 'hourly', 'commission');
  end if;
end$$;

-- ---------------------------------------------------------------------------
-- employees
-- ---------------------------------------------------------------------------
create table if not exists public.employees (
  id                      uuid primary key default gen_random_uuid(),
  tenant_id               uuid not null references public.tenants (id) on delete cascade,

  -- The login, when this person has one. Null for staff who never sign in.
  -- ON DELETE SET NULL: removing an account must not delete employment history.
  profile_id              uuid references public.profiles (id) on delete set null,

  employee_code           text,
  full_name               text not null,
  full_name_bn            text,
  phone                   text,
  email                   text,
  photo_url               text,

  -- Employment
  designation             text,
  department              text,
  employment_type         public.employment_type not null default 'full_time',
  role                    public.user_role not null default 'staff',
  joined_at               date,
  left_at                 date,
  is_active               boolean not null default true,

  -- Pay. Deliberately plain numbers: this records what was agreed, it is not
  -- a payroll engine and does not compute tax or attendance.
  salary_amount           numeric(12, 2) not null default 0,
  salary_cycle            public.salary_cycle not null default 'monthly',
  payment_method          text,
  payment_account         text,

  -- Personal / emergency
  national_id             text,
  date_of_birth           date,
  blood_group             text,
  address                 text,
  emergency_contact_name  text,
  emergency_contact_phone text,

  notes                   text,
  created_by              uuid references auth.users (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint employees_left_after_joined_chk
    check (left_at is null or joined_at is null or left_at >= joined_at),
  constraint employees_salary_nonneg_chk check (salary_amount >= 0)
);

-- One employment record per login, per shop. Without this, two records could
-- claim the same account and the permissions screen would have no single
-- answer about who that person is.
create unique index if not exists employees_profile_unique_idx
  on public.employees (tenant_id, profile_id)
  where profile_id is not null;

create unique index if not exists employees_code_unique_idx
  on public.employees (tenant_id, lower(employee_code))
  where employee_code is not null and employee_code <> '';

create index if not exists employees_tenant_idx
  on public.employees (tenant_id, is_active, full_name);

comment on table public.employees is
  'HR record for a person who works at this shop. Independent of whether they '
  'have a login: profile_id is null for staff who never sign in.';

-- ---------------------------------------------------------------------------
-- Permissions on the login
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists permissions jsonb not null default '{}'::jsonb;

comment on column public.profiles.permissions is
  'Per-capability overrides, e.g. {"pos.discount": false}. Empty means "use '
  'the defaults for my role". Read through app.has_permission().';

-- ---------------------------------------------------------------------------
-- What each role can do by default.
--
-- Capabilities are coarse on purpose. A shopkeeper setting up staff access
-- should be answering "can he give discounts?", not assembling an ACL.
-- ---------------------------------------------------------------------------
create or replace function app.default_permissions(p_role public.user_role)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'super_admin' then '{
      "pos.sell": true, "pos.discount": true, "pos.void": true,
      "inventory.view": true, "inventory.edit": true, "inventory.adjust": true,
      "purchase.receive": true, "purchase.scan": true,
      "baki.view": true, "baki.collect": true, "baki.waive": true,
      "customers.manage": true, "vendors.manage": true,
      "reports.view": true, "reports.pnl": true,
      "expenses.view": true, "expenses.manage": true,
      "employees.manage": true, "settings.manage": true
    }'::jsonb
    when 'owner' then '{
      "pos.sell": true, "pos.discount": true, "pos.void": true,
      "inventory.view": true, "inventory.edit": true, "inventory.adjust": true,
      "purchase.receive": true, "purchase.scan": true,
      "baki.view": true, "baki.collect": true, "baki.waive": true,
      "customers.manage": true, "vendors.manage": true,
      "reports.view": true, "reports.pnl": true,
      "expenses.view": true, "expenses.manage": true,
      "employees.manage": true, "settings.manage": true
    }'::jsonb
    when 'manager' then '{
      "pos.sell": true, "pos.discount": true, "pos.void": true,
      "inventory.view": true, "inventory.edit": true, "inventory.adjust": true,
      "purchase.receive": true, "purchase.scan": true,
      "baki.view": true, "baki.collect": true, "baki.waive": false,
      "customers.manage": true, "vendors.manage": true,
      "reports.view": true, "reports.pnl": true,
      "expenses.view": true, "expenses.manage": true,
      "employees.manage": false, "settings.manage": false
    }'::jsonb
    when 'cashier' then '{
      "pos.sell": true, "pos.discount": false, "pos.void": false,
      "inventory.view": true, "inventory.edit": false, "inventory.adjust": false,
      "purchase.receive": false, "purchase.scan": false,
      "baki.view": true, "baki.collect": true, "baki.waive": false,
      "customers.manage": true, "vendors.manage": false,
      "reports.view": false, "reports.pnl": false,
      "expenses.view": false, "expenses.manage": false,
      "employees.manage": false, "settings.manage": false
    }'::jsonb
    else '{
      "pos.sell": true, "pos.discount": false, "pos.void": false,
      "inventory.view": true, "inventory.edit": false, "inventory.adjust": false,
      "purchase.receive": true, "purchase.scan": true,
      "baki.view": false, "baki.collect": false, "baki.waive": false,
      "customers.manage": false, "vendors.manage": false,
      "reports.view": false, "reports.pnl": false,
      "expenses.view": false, "expenses.manage": false,
      "employees.manage": false, "settings.manage": false
    }'::jsonb
  end
$$;

/**
 * Effective capabilities for the signed-in user: role defaults, then their own
 * overrides on top.
 */
create or replace function public.my_permissions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    app.default_permissions(p.role) || coalesce(p.permissions, '{}'::jsonb),
    '{}'::jsonb
  )
  from public.profiles p
  where p.id = auth.uid()
$$;

create or replace function app.has_permission(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select coalesce(
        (coalesce(p.permissions, '{}'::jsonb) ->> p_key)::boolean,
        (app.default_permissions(p.role) ->> p_key)::boolean,
        false
      )
      from public.profiles p
      where p.id = auth.uid()
    ),
    false
  )
$$;

grant execute on function public.my_permissions() to authenticated;
grant execute on function app.has_permission(text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
--
-- Reading the staff list is ordinary tenant access — everyone can see who
-- works here. WRITING is gated on `employees.manage`, because salaries and
-- national ID numbers are in this table and a cashier must not be able to
-- hand themselves a raise or read their way into someone's identity documents
-- by editing a row.
-- ---------------------------------------------------------------------------
alter table public.employees enable row level security;
alter table public.employees force row level security;

drop trigger if exists trg_employees_stamp_tenant on public.employees;
create trigger trg_employees_stamp_tenant
  before insert on public.employees
  for each row execute function app.stamp_tenant_id();

drop trigger if exists trg_employees_touch on public.employees;
create trigger trg_employees_touch
  before update on public.employees
  for each row execute function app.touch_updated_at();

drop policy if exists employees_select on public.employees;
create policy employees_select on public.employees
  for select to authenticated
  using (app.can_access_tenant(tenant_id));

drop policy if exists employees_insert on public.employees;
create policy employees_insert on public.employees
  for insert to authenticated
  with check (app.can_write_tenant(tenant_id) and app.has_permission('employees.manage'));

drop policy if exists employees_update on public.employees;
create policy employees_update on public.employees
  for update to authenticated
  using (app.can_write_tenant(tenant_id) and app.has_permission('employees.manage'))
  with check (app.can_write_tenant(tenant_id) and app.has_permission('employees.manage'));

drop policy if exists employees_delete on public.employees;
create policy employees_delete on public.employees
  for delete to authenticated
  using (app.can_write_tenant(tenant_id) and app.has_permission('employees.manage'));

grant select, insert, update, delete on public.employees to authenticated;

-- ---------------------------------------------------------------------------
-- Guard: only someone with employees.manage may hand out permissions.
--
-- 0007 already blocks self-promotion and cross-tenant moves. This adds the
-- matching rule for the new column, so a cashier cannot grant themselves
-- `pos.void` by writing their own profile row.
-- ---------------------------------------------------------------------------
create or replace function app.profiles_guard_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or app.is_super_admin() then
    return new;
  end if;

  if new.permissions is distinct from old.permissions
     and not app.has_permission('employees.manage') then
    raise exception
      'Only someone who can manage employees may change permissions'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end$$;

drop trigger if exists trg_profiles_guard_permissions on public.profiles;
create trigger trg_profiles_guard_permissions
  before update on public.profiles
  for each row execute function app.profiles_guard_permissions();

-- ---------------------------------------------------------------------------
-- Keep the staff list in step with logins.
--
-- The backfill below is one-off. Without this trigger the owner who signs up
-- tomorrow would create a shop and find the Employees screen empty, including
-- themselves — and they cannot be added by hand before anyone has the
-- employees.manage capability. SECURITY DEFINER so it runs regardless of the
-- RLS gate on the table.
-- ---------------------------------------------------------------------------
create or replace function app.employee_for_new_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tenant_id is null or new.role = 'super_admin' then
    return new;
  end if;

  insert into public.employees
    (tenant_id, profile_id, full_name, phone, email, role, joined_at, is_active)
  values (
    new.tenant_id,
    new.id,
    coalesce(nullif(trim(new.full_name), ''),
             split_part(coalesce(new.email, 'staff'), '@', 1)),
    new.phone,
    new.email,
    new.role,
    current_date,
    coalesce(new.is_active, true)
  )
  on conflict (tenant_id, profile_id) where profile_id is not null do nothing;

  return new;
end$$;

drop trigger if exists trg_profile_employee_record on public.profiles;
create trigger trg_profile_employee_record
  after insert or update of tenant_id on public.profiles
  for each row execute function app.employee_for_new_member();

-- ---------------------------------------------------------------------------
-- Backfill: every existing login becomes an employee record, so the screen is
-- not empty on first open and nobody has to retype their own staff list.
-- ---------------------------------------------------------------------------
insert into public.employees (tenant_id, profile_id, full_name, phone, email, role, joined_at, is_active)
select p.tenant_id,
       p.id,
       coalesce(nullif(trim(p.full_name), ''), split_part(coalesce(p.email, 'staff'), '@', 1)),
       p.phone,
       p.email,
       p.role,
       p.created_at::date,
       p.is_active
  from public.profiles p
 where p.tenant_id is not null
   and not exists (
     select 1 from public.employees e
      where e.tenant_id = p.tenant_id and e.profile_id = p.id
   );

do $$
declare
  n integer;
begin
  select count(*) into n from public.employees;
  raise notice 'employees table ready with % backfilled record(s)', n;
end$$;
