-- =============================================================================
-- InvoSmart :: 0002 :: Locations, catalog, batches, stock movements, alerts
-- -----------------------------------------------------------------------------
-- The 3-tier storage hierarchy (Warehouse/Godown -> Store/Room -> Rack/Shelf/Bin)
-- plus the product catalog and the batch ledger that FEFO dispensing reads from.
-- =============================================================================

-- =============================================================================
-- LOCATIONS — self-referencing 3-tier tree
-- =============================================================================
create table if not exists public.locations (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  parent_id   uuid references public.locations (id) on delete cascade,
  kind        public.location_kind not null,
  name        text not null,
  name_bn     text,
  code        text,
  -- Denormalised "Godown A / Store 1 / Rack B-3" for instant display in POS.
  full_path   text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists locations_tenant_idx on public.locations (tenant_id);
create index if not exists locations_parent_idx on public.locations (parent_id);
create unique index if not exists locations_tenant_code_uidx
  on public.locations (tenant_id, code) where code is not null;

-- Enforce the hierarchy: warehouse is a root, store sits under a warehouse,
-- rack sits under a store. Keeps the tree from degenerating into a graph.
create or replace function app.locations_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_kind public.location_kind;
  parent_path text;
  parent_tenant uuid;
begin
  if new.parent_id is null then
    if new.kind <> 'warehouse' then
      raise exception
        'A % location requires a parent (3-tier hierarchy: warehouse > store > rack)',
        new.kind
        using errcode = 'check_violation';
    end if;
    new.full_path := new.name;
    return new;
  end if;

  select l.kind, l.full_path, l.tenant_id
    into parent_kind, parent_path, parent_tenant
  from public.locations l
  where l.id = new.parent_id;

  if parent_tenant is distinct from new.tenant_id then
    raise exception 'Parent location belongs to a different tenant'
      using errcode = 'check_violation';
  end if;

  if not (
    (new.kind = 'store' and parent_kind = 'warehouse')
    or (new.kind = 'rack' and parent_kind = 'store')
  ) then
    raise exception 'Invalid location nesting: % cannot sit inside %',
      new.kind, parent_kind
      using errcode = 'check_violation';
  end if;

  new.full_path := coalesce(parent_path, '') || ' / ' || new.name;
  return new;
end$$;

drop trigger if exists trg_locations_validate on public.locations;
create trigger trg_locations_validate
  before insert or update of parent_id, name, kind on public.locations
  for each row execute function app.locations_validate();

-- =============================================================================
-- UNITS — global defaults (tenant_id NULL) + per-tenant custom units
-- =============================================================================
create table if not exists public.units (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid references public.tenants (id) on delete cascade,
  code        text not null,
  name_en     text not null,
  name_bn     text not null,
  -- For convertible units: base_code + factor (1 kg = 1000 gm -> factor 1000)
  base_code   text,
  factor      numeric(14, 6) not null default 1,
  allow_fraction boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

create unique index if not exists units_scope_code_uidx
  on public.units (coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

-- =============================================================================
-- CATEGORIES
-- =============================================================================
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants (id) on delete cascade,
  parent_id  uuid references public.categories (id) on delete set null,
  name       text not null,
  name_bn    text,
  sort_order integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists categories_tenant_idx on public.categories (tenant_id);

-- =============================================================================
-- PRODUCTS
-- -----------------------------------------------------------------------------
-- One table serves all three business modes; `product_kind` and the pharmacy /
-- restaurant specific columns stay NULL when the mode does not use them.
-- =============================================================================
create table if not exists public.products (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid not null references public.tenants (id) on delete cascade,
  sku                  text not null,
  barcode              text,
  name                 text not null,
  name_bn              text,
  -- Pharmacy: generic (molecule) + brand, both searchable
  generic_name         text,
  brand                text,
  manufacturer         text,
  category_id          uuid references public.categories (id) on delete set null,
  product_kind         public.product_kind not null default 'goods',
  unit_code            text not null default 'pcs',
  pack_size            text,                       -- "10x10", "500 gm", "1 ltr"
  default_cost_price   numeric(14, 2) not null default 0,
  default_sell_price   numeric(14, 2) not null default 0,
  mrp                  numeric(14, 2),
  tax_rate             numeric(6, 3) not null default 0,
  reorder_level        numeric(14, 3) not null default 0,
  reorder_qty          numeric(14, 3) not null default 0,
  default_location_id  uuid references public.locations (id) on delete set null,
  -- Pharmacy / grocery batch rules
  is_batch_tracked     boolean not null default false,
  is_expiry_tracked    boolean not null default false,
  requires_prescription boolean not null default false,
  -- Restaurant
  is_menu_item         boolean not null default false,
  menu_available       boolean not null default true,
  image_url            text,
  notes                text,
  is_active            boolean not null default true,
  created_by           uuid references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create unique index if not exists products_tenant_sku_uidx
  on public.products (tenant_id, sku);
create unique index if not exists products_tenant_barcode_uidx
  on public.products (tenant_id, barcode) where barcode is not null;
create index if not exists products_tenant_active_idx
  on public.products (tenant_id, is_active);
create index if not exists products_kind_idx on public.products (tenant_id, product_kind);

-- Trigram indexes power the "2-tap" POS search across name / generic / brand.
create index if not exists products_name_trgm_idx
  on public.products using gin (name extensions.gin_trgm_ops);
create index if not exists products_generic_trgm_idx
  on public.products using gin (generic_name extensions.gin_trgm_ops);
create index if not exists products_brand_trgm_idx
  on public.products using gin (brand extensions.gin_trgm_ops);

-- =============================================================================
-- STOCK BATCHES — the inventory ledger of record
-- =============================================================================
create table if not exists public.stock_batches (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants (id) on delete cascade,
  product_id          uuid not null references public.products (id) on delete cascade,
  batch_no            text,
  lot_no              text,
  mfg_date            date,
  exp_date            date,
  qty_received        numeric(14, 3) not null default 0,
  qty_available       numeric(14, 3) not null default 0 check (qty_available >= 0),
  cost_price          numeric(14, 2) not null default 0,
  sell_price          numeric(14, 2) not null default 0,
  mrp                 numeric(14, 2),
  location_id         uuid references public.locations (id) on delete set null,
  vendor_id           uuid,          -- FK added in 0003 (vendors table)
  purchase_invoice_id uuid,          -- FK added in 0003
  received_at         timestamptz not null default now(),
  is_active           boolean not null default true,
  note                text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint stock_batches_dates_chk
    check (mfg_date is null or exp_date is null or exp_date >= mfg_date)
);

create index if not exists stock_batches_tenant_product_idx
  on public.stock_batches (tenant_id, product_id);

-- The FEFO index: earliest expiry first, only batches that still have stock.
create index if not exists stock_batches_fefo_idx
  on public.stock_batches (tenant_id, product_id, exp_date nulls last, received_at)
  where qty_available > 0 and is_active;

create index if not exists stock_batches_expiry_idx
  on public.stock_batches (tenant_id, exp_date)
  where qty_available > 0 and is_active;
create index if not exists stock_batches_location_idx
  on public.stock_batches (tenant_id, location_id);

-- =============================================================================
-- STOCK MOVEMENTS — append-only audit of every quantity change
-- =============================================================================
create table if not exists public.stock_movements (
  id            bigserial primary key,
  tenant_id     uuid not null references public.tenants (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete cascade,
  batch_id      uuid references public.stock_batches (id) on delete set null,
  movement_type public.movement_type not null,
  -- Signed: positive = stock in, negative = stock out
  qty_delta     numeric(14, 3) not null,
  unit_cost     numeric(14, 2) not null default 0,
  location_id   uuid references public.locations (id) on delete set null,
  ref_table     text,
  ref_id        uuid,
  note          text,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists stock_movements_tenant_created_idx
  on public.stock_movements (tenant_id, created_at desc);
create index if not exists stock_movements_product_idx
  on public.stock_movements (tenant_id, product_id, created_at desc);
create index if not exists stock_movements_ref_idx
  on public.stock_movements (ref_table, ref_id);

-- =============================================================================
-- STOCK TRANSFERS (godown -> store -> shelf)
-- =============================================================================
create table if not exists public.stock_transfers (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id) on delete cascade,
  batch_id        uuid not null references public.stock_batches (id) on delete cascade,
  from_location_id uuid references public.locations (id) on delete set null,
  to_location_id   uuid not null references public.locations (id) on delete cascade,
  qty             numeric(14, 3) not null check (qty > 0),
  note            text,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now()
);

create index if not exists stock_transfers_tenant_idx
  on public.stock_transfers (tenant_id, created_at desc);

-- =============================================================================
-- ALERTS — materialised by app.refresh_alerts(tenant)
-- =============================================================================
create table if not exists public.alerts (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  alert_type  public.alert_type not null,
  severity    public.alert_severity not null default 'warning',
  product_id  uuid references public.products (id) on delete cascade,
  batch_id    uuid references public.stock_batches (id) on delete cascade,
  customer_id uuid,          -- FK added in 0004
  vendor_id   uuid,          -- FK added in 0003
  title       text not null,
  message     text,
  meta        jsonb not null default '{}'::jsonb,
  -- Stable key so refreshes update instead of duplicating
  dedupe_key  text not null,
  is_read     boolean not null default false,
  resolved_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists alerts_tenant_dedupe_uidx
  on public.alerts (tenant_id, dedupe_key);
create index if not exists alerts_tenant_open_idx
  on public.alerts (tenant_id, severity, created_at desc)
  where resolved_at is null;

-- =============================================================================
-- updated_at triggers
-- =============================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'locations', 'categories', 'products', 'stock_batches', 'alerts'
  ]
  loop
    execute format(
      'drop trigger if exists trg_%1$s_touch on public.%1$s;
       create trigger trg_%1$s_touch before update on public.%1$s
       for each row execute function app.touch_updated_at();', t);
  end loop;
end$$;
