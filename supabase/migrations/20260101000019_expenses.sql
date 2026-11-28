-- =============================================================================
-- InvoSmart :: 0019 :: Shop expenses
-- -----------------------------------------------------------------------------
-- The Profit & Loss report carried a standing caveat: "Operating expenses are
-- not tracked in this version." That made the headline number misleading —
-- gross profit reads like earnings to a shopkeeper who has just paid the
-- electricity bill out of the same drawer.
--
-- This adds the missing half: what goes OUT that is not stock. Rent, utilities,
-- staff tea and snacks, transport, repairs, licence fees.
--
-- Two tables rather than a free-text field, because the whole value is in
-- being able to answer "what did I spend on electricity this year?" — and a
-- typed category is what makes that question answerable.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Categories. Per tenant, because every shop spends differently and the owner
-- must be able to add "mosque donation" or "generator diesel" without us.
-- ---------------------------------------------------------------------------
create table if not exists public.expense_categories (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  code        text not null,
  name_en     text not null,
  name_bn     text not null,
  -- lucide icon name, so the list is scannable at a glance on a phone
  icon        text,
  -- seeded by us; an owner can deactivate one but renaming is theirs to do
  is_system   boolean not null default false,
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists expense_categories_code_idx
  on public.expense_categories (tenant_id, lower(code));

create index if not exists expense_categories_tenant_idx
  on public.expense_categories (tenant_id, is_active, sort_order);

-- ---------------------------------------------------------------------------
-- The expenses themselves.
-- ---------------------------------------------------------------------------
create table if not exists public.expenses (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants (id) on delete cascade,
  category_id   uuid references public.expense_categories (id) on delete set null,

  amount        numeric(14, 2) not null,
  spent_at      date not null default current_date,

  -- Reuses the POS vocabulary (cash, bkash, nagad, rocket, card, bank) so the
  -- cash drawer and the expense log speak the same language.
  payment_method text not null default 'cash',
  paid_to       text,
  reference_no  text,
  note          text,
  receipt_url   text,

  -- Set when the expense is a staff payment, so salary spend reconciles
  -- against the HR record rather than living as loose text.
  employee_id   uuid references public.employees (id) on delete set null,

  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- `spent_at` must not be in the future, but that cannot be a CHECK:
  -- current_date is STABLE, not IMMUTABLE, and PostgreSQL refuses it in a
  -- constraint. Enforced by trg_expenses_guard_date below instead.
  constraint expenses_amount_positive_chk check (amount > 0)
);

create index if not exists expenses_tenant_date_idx
  on public.expenses (tenant_id, spent_at desc);
create index if not exists expenses_category_idx
  on public.expenses (tenant_id, category_id, spent_at desc);

comment on table public.expenses is
  'Money out that is not stock purchase. Stock cost belongs to purchase_invoices '
  'and flows through COGS; putting it here too would double-count it.';

-- A dated ledger that accepts next year's entries stops being a ledger. One
-- day of slack absorbs a device clock or time zone that is slightly ahead.
create or replace function app.expenses_guard_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.spent_at > current_date + 1 then
    raise exception 'An expense cannot be dated in the future (%)', new.spent_at
      using errcode = 'check_violation';
  end if;
  return new;
end$$;

drop trigger if exists trg_expenses_guard_date on public.expenses;
create trigger trg_expenses_guard_date
  before insert or update of spent_at on public.expenses
  for each row execute function app.expenses_guard_date();

-- ---------------------------------------------------------------------------
-- Default categories, seeded per shop.
-- ---------------------------------------------------------------------------
create or replace function app.seed_expense_categories(p_tenant uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted integer;
begin
  insert into public.expense_categories
    (tenant_id, code, name_en, name_bn, icon, is_system, sort_order)
  values
    (p_tenant, 'rent',         'Shop rent',          'দোকান ভাড়া',        'Home',        true, 10),
    (p_tenant, 'electricity',  'Electricity',        'বিদ্যুৎ বিল',          'Zap',         true, 20),
    (p_tenant, 'water',        'Water',              'পানির বিল',           'Droplets',    true, 30),
    (p_tenant, 'gas',          'Gas',                'গ্যাস বিল',            'Flame',       true, 40),
    (p_tenant, 'internet',     'Internet',           'ইন্টারনেট',            'Wifi',        true, 50),
    (p_tenant, 'mobile',       'Mobile / phone',     'মোবাইল বিল',          'Smartphone',  true, 60),
    (p_tenant, 'salary',       'Salary & wages',     'বেতন ও মজুরি',        'Users',       true, 70),
    (p_tenant, 'food',         'Staff food',         'কর্মীদের খাবার',       'UtensilsCrossed', true, 80),
    (p_tenant, 'tea_coffee',   'Tea & coffee',       'চা ও কফি',            'Coffee',      true, 90),
    (p_tenant, 'snacks',       'Snacks',             'নাস্তা',               'Cookie',      true, 100),
    (p_tenant, 'transport',    'Transport & fuel',   'পরিবহন ও জ্বালানি',    'Truck',       true, 110),
    (p_tenant, 'delivery',     'Delivery charges',   'ডেলিভারি খরচ',        'Package',     true, 120),
    (p_tenant, 'maintenance',  'Repair & maintenance','মেরামত ও রক্ষণাবেক্ষণ','Wrench',      true, 130),
    (p_tenant, 'cleaning',     'Cleaning',           'পরিষ্কার-পরিচ্ছন্নতা',  'Sparkles',    true, 140),
    (p_tenant, 'packaging',    'Packaging & bags',   'প্যাকেজিং ও ব্যাগ',    'ShoppingBag', true, 150),
    (p_tenant, 'marketing',    'Marketing',          'বিজ্ঞাপন ও প্রচার',    'Megaphone',   true, 160),
    (p_tenant, 'license',      'Licence & govt fees','লাইসেন্স ও সরকারি ফি', 'FileCheck',   true, 170),
    (p_tenant, 'bank_charges', 'Bank & MFS charges', 'ব্যাংক ও এমএফএস চার্জ','Landmark',    true, 180),
    (p_tenant, 'equipment',    'Equipment',          'যন্ত্রপাতি',            'Hammer',      true, 190),
    (p_tenant, 'misc',         'Other',              'অন্যান্য',              'CircleEllipsis', true, 999)
  on conflict do nothing;

  get diagnostics inserted = row_count;
  return inserted;
end$$;

-- Every new shop gets the list at creation, so the expense screen is usable
-- the first time it is opened rather than demanding setup first.
create or replace function app.seed_expense_categories_for_new_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.seed_expense_categories(new.id);
  return new;
end$$;

drop trigger if exists trg_tenant_seed_expense_categories on public.tenants;
create trigger trg_tenant_seed_expense_categories
  after insert on public.tenants
  for each row execute function app.seed_expense_categories_for_new_tenant();

-- ---------------------------------------------------------------------------
-- Triggers and RLS
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['expense_categories', 'expenses']
  loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('alter table public.%I force row level security;', t);

    execute format(
      'drop trigger if exists trg_%1$s_stamp_tenant on public.%1$s;
       create trigger trg_%1$s_stamp_tenant before insert on public.%1$s
       for each row execute function app.stamp_tenant_id();', t);

    execute format(
      'drop trigger if exists trg_%1$s_touch on public.%1$s;
       create trigger trg_%1$s_touch before update on public.%1$s
       for each row execute function app.touch_updated_at();', t);

    execute format('grant select, insert, update, delete on public.%I to authenticated;', t);
  end loop;
end$$;

-- Categories: visible to the whole shop, editable by whoever manages expenses.
drop policy if exists expense_categories_select on public.expense_categories;
create policy expense_categories_select on public.expense_categories
  for select to authenticated
  using (app.can_access_tenant(tenant_id));

drop policy if exists expense_categories_write on public.expense_categories;
create policy expense_categories_write on public.expense_categories
  for all to authenticated
  using (app.can_write_tenant(tenant_id) and app.has_permission('expenses.manage'))
  with check (app.can_write_tenant(tenant_id) and app.has_permission('expenses.manage'));

-- Expenses: what the shop spends is not everyone's business. A cashier has no
-- reason to see the rent or the owner's salary line, so reading is gated too.
drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses
  for select to authenticated
  using (app.can_access_tenant(tenant_id) and app.has_permission('expenses.view'));

drop policy if exists expenses_insert on public.expenses;
create policy expenses_insert on public.expenses
  for insert to authenticated
  with check (app.can_write_tenant(tenant_id) and app.has_permission('expenses.manage'));

drop policy if exists expenses_update on public.expenses;
create policy expenses_update on public.expenses
  for update to authenticated
  using (app.can_write_tenant(tenant_id) and app.has_permission('expenses.manage'))
  with check (app.can_write_tenant(tenant_id) and app.has_permission('expenses.manage'));

drop policy if exists expenses_delete on public.expenses;
create policy expenses_delete on public.expenses
  for delete to authenticated
  using (app.can_write_tenant(tenant_id) and app.has_permission('expenses.manage'));

-- ---------------------------------------------------------------------------
-- Reporting view: month x category totals.
-- security_invoker so the caller's RLS applies — without it this view would
-- hand every tenant's spending to anyone who could select from it.
-- ---------------------------------------------------------------------------
create or replace view public.v_expense_summary
with (security_invoker = true) as
select e.tenant_id,
       date_trunc('month', e.spent_at)::date as month,
       e.category_id,
       c.code      as category_code,
       c.name_en   as category_name_en,
       c.name_bn   as category_name_bn,
       c.icon      as category_icon,
       count(*)                as entry_count,
       sum(e.amount)::numeric(14, 2) as total
  from public.expenses e
  left join public.expense_categories c on c.id = e.category_id
 group by e.tenant_id, date_trunc('month', e.spent_at), e.category_id,
          c.code, c.name_en, c.name_bn, c.icon;

grant select on public.v_expense_summary to authenticated;

-- ---------------------------------------------------------------------------
-- Backfill existing shops.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  total integer := 0;
  n     integer;
begin
  for r in select id from public.tenants
  loop
    n := app.seed_expense_categories(r.id);
    total := total + n;
  end loop;

  raise notice 'seeded % expense category row(s) across existing shops', total;
end$$;
