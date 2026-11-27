-- =============================================================================
-- InvoSmart :: 0005 :: Restaurant mode — menu recipes, tables, KOT orders
-- -----------------------------------------------------------------------------
-- A menu item is a product with product_kind='menu_item'. Its recipe maps it to
-- raw-material products, which is what makes Inventory-Linked Ordering possible:
-- a dish is orderable only while every ingredient has stock.
-- =============================================================================

create table if not exists public.recipes (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id) on delete cascade,
  menu_product_id uuid not null references public.products (id) on delete cascade,
  name            text,
  -- How many servings one execution of this recipe produces
  yield_qty       numeric(14, 3) not null default 1 check (yield_qty > 0),
  prep_minutes    integer,
  instructions    text,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (tenant_id, menu_product_id)
);

create table if not exists public.recipe_ingredients (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references public.tenants (id) on delete cascade,
  recipe_id             uuid not null references public.recipes (id) on delete cascade,
  ingredient_product_id uuid not null references public.products (id) on delete restrict,
  qty                   numeric(14, 3) not null check (qty > 0),
  unit_code             text not null default 'pcs',
  -- Optional ingredients never block an order from being taken
  is_optional           boolean not null default false,
  note                  text,
  created_at            timestamptz not null default now(),
  unique (recipe_id, ingredient_product_id)
);

create index if not exists recipe_ingredients_recipe_idx
  on public.recipe_ingredients (recipe_id);
create index if not exists recipe_ingredients_product_idx
  on public.recipe_ingredients (tenant_id, ingredient_product_id);

-- =============================================================================
-- TABLES
-- =============================================================================
create table if not exists public.restaurant_tables (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  name        text not null,
  seats       integer not null default 4,
  status      public.table_status not null default 'free',
  location_id uuid references public.locations (id) on delete set null,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, name)
);

-- =============================================================================
-- ORDERS (KOT)
-- =============================================================================
create table if not exists public.restaurant_orders (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  order_no    text not null,
  table_id    uuid references public.restaurant_tables (id) on delete set null,
  order_type  public.resto_order_type not null default 'dine_in',
  status      public.resto_order_status not null default 'open',
  customer_id uuid references public.customers (id) on delete set null,
  guest_name  text,
  guest_phone text,
  guests      integer,
  subtotal    numeric(14, 2) not null default 0,
  discount    numeric(14, 2) not null default 0,
  service_charge numeric(14, 2) not null default 0,
  total       numeric(14, 2) not null default 0,
  -- Set once the order is billed through POS
  sale_id     uuid references public.sales (id) on delete set null,
  note        text,
  created_by  uuid references auth.users (id) on delete set null,
  opened_at   timestamptz not null default now(),
  kitchen_at  timestamptz,
  served_at   timestamptz,
  closed_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists restaurant_orders_tenant_no_uidx
  on public.restaurant_orders (tenant_id, order_no);
create index if not exists restaurant_orders_status_idx
  on public.restaurant_orders (tenant_id, status, opened_at desc);
create index if not exists restaurant_orders_table_idx
  on public.restaurant_orders (tenant_id, table_id)
  where status not in ('billed', 'canceled');

create table if not exists public.restaurant_order_items (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references public.tenants (id) on delete cascade,
  order_id              uuid not null references public.restaurant_orders (id) on delete cascade,
  product_id            uuid not null references public.products (id) on delete restrict,
  product_name_snapshot text not null,
  qty                   numeric(14, 3) not null check (qty > 0),
  unit_price            numeric(14, 2) not null default 0,
  discount              numeric(14, 2) not null default 0,
  line_total            numeric(14, 2) not null default 0,
  status                public.resto_item_status not null default 'pending',
  -- Set once recipe ingredients were deducted, so we never double-deduct
  consumed_at           timestamptz,
  note                  text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists restaurant_order_items_order_idx
  on public.restaurant_order_items (order_id);
create index if not exists restaurant_order_items_pending_idx
  on public.restaurant_order_items (tenant_id, status)
  where status in ('pending', 'preparing');

-- =============================================================================
-- updated_at triggers
-- =============================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'recipes', 'restaurant_tables', 'restaurant_orders', 'restaurant_order_items'
  ]
  loop
    execute format(
      'drop trigger if exists trg_%1$s_touch on public.%1$s;
       create trigger trg_%1$s_touch before update on public.%1$s
       for each row execute function app.touch_updated_at();', t);
  end loop;
end$$;
