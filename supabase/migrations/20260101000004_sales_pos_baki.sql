-- =============================================================================
-- InvoSmart :: 0004 :: Customers, POS sales, and the Digital Baki Tally Khata
-- -----------------------------------------------------------------------------
-- The Baki (credit) ledger is append-only: every credit sale, partial payment
-- (Joma) and adjustment is one row in baki_transactions. The running balance on
-- customers.baki_balance is derived by trigger and never written by the app.
-- =============================================================================

create table if not exists public.customers (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id) on delete cascade,
  name            text not null,
  name_bn         text,
  phone           text,
  email           text,
  address         text,
  -- Baki (credit) controls
  allow_credit    boolean not null default true,
  credit_limit    numeric(14, 2) not null default 0,   -- 0 = no explicit cap
  opening_balance numeric(14, 2) not null default 0,
  -- Running Baki due. Maintained by trigger from baki_transactions ONLY.
  baki_balance    numeric(14, 2) not null default 0,
  last_sale_at    timestamptz,
  last_payment_at timestamptz,
  notes           text,
  is_active       boolean not null default true,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists customers_tenant_idx on public.customers (tenant_id, is_active);
create unique index if not exists customers_tenant_phone_uidx
  on public.customers (tenant_id, phone) where phone is not null and phone <> '';
create index if not exists customers_name_trgm_idx
  on public.customers using gin (name extensions.gin_trgm_ops);
create index if not exists customers_baki_idx
  on public.customers (tenant_id, baki_balance desc) where baki_balance > 0;

comment on column public.customers.baki_balance is
  'Derived running credit due. Written only by app.baki_apply_transaction trigger.';

-- =============================================================================
-- SALES
-- =============================================================================
create table if not exists public.sales (
  id                     uuid primary key default gen_random_uuid(),
  tenant_id              uuid not null references public.tenants (id) on delete cascade,
  invoice_no             text not null,
  -- NULL customer_id = Guest Walk-in Mode (instant cash sale, no profile)
  customer_id            uuid references public.customers (id) on delete set null,
  customer_name_snapshot text,
  customer_phone_snapshot text,
  sale_type              public.sale_type not null default 'cash',
  channel                public.sale_channel not null default 'pos',
  subtotal               numeric(14, 2) not null default 0,
  discount               numeric(14, 2) not null default 0,
  tax                    numeric(14, 2) not null default 0,
  round_off              numeric(14, 2) not null default 0,
  total                  numeric(14, 2) not null default 0,
  paid_amount            numeric(14, 2) not null default 0,
  due_amount             numeric(14, 2) generated always as (total - paid_amount) stored,
  -- Cost of goods for this sale, summed from sale_items by trigger. Powers P&L.
  cogs_amount            numeric(14, 2) not null default 0,
  payment_method         public.payment_method not null default 'cash',
  status                 public.sale_status not null default 'completed',
  note                   text,
  sold_by                uuid references auth.users (id) on delete set null,
  sold_at                timestamptz not null default now(),
  voided_at              timestamptz,
  voided_by              uuid references auth.users (id) on delete set null,
  void_reason            text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  -- A credit sale must be attached to a registered customer: you cannot give
  -- Baki to an anonymous walk-in.
  constraint sales_credit_requires_customer_chk check (
    sale_type = 'cash' or customer_id is not null
  )
);

create unique index if not exists sales_tenant_invoice_uidx
  on public.sales (tenant_id, invoice_no);
create index if not exists sales_tenant_soldat_idx
  on public.sales (tenant_id, sold_at desc);
create index if not exists sales_customer_idx
  on public.sales (tenant_id, customer_id, sold_at desc);
create index if not exists sales_due_idx
  on public.sales (tenant_id, sold_at desc) where status = 'completed';

create table if not exists public.sale_items (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references public.tenants (id) on delete cascade,
  sale_id               uuid not null references public.sales (id) on delete cascade,
  product_id            uuid not null references public.products (id) on delete restrict,
  batch_id              uuid references public.stock_batches (id) on delete set null,
  product_name_snapshot text not null,
  batch_no_snapshot     text,
  exp_date_snapshot     date,
  location_path_snapshot text,
  unit_code             text not null default 'pcs',
  qty                   numeric(14, 3) not null check (qty > 0),
  unit_price            numeric(14, 2) not null default 0,
  -- Captured at sale time so COGS/P&L stays correct even if costs change later
  unit_cost             numeric(14, 2) not null default 0,
  discount              numeric(14, 2) not null default 0,
  tax_rate              numeric(6, 3) not null default 0,
  line_total            numeric(14, 2) not null default 0,
  created_at            timestamptz not null default now()
);

create index if not exists sale_items_sale_idx on public.sale_items (sale_id);
create index if not exists sale_items_product_idx
  on public.sale_items (tenant_id, product_id, created_at desc);
create index if not exists sale_items_batch_idx on public.sale_items (batch_id);

-- =============================================================================
-- BAKI TRANSACTIONS — the Digital Tally Khata, append-only
-- -----------------------------------------------------------------------------
-- amount sign convention:
--    > 0  increases what the customer owes  (credit_sale, opening, adjustment+)
--    < 0  decreases what the customer owes  (payment / Joma, write_off)
-- =============================================================================
create table if not exists public.baki_transactions (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants (id) on delete cascade,
  customer_id    uuid not null references public.customers (id) on delete cascade,
  txn_type       public.baki_txn_type not null,
  amount         numeric(14, 2) not null check (amount <> 0),
  -- Running balance immediately after this row. Set by trigger, not the app.
  balance_after  numeric(14, 2) not null default 0,
  sale_id        uuid references public.sales (id) on delete set null,
  payment_method public.payment_method,
  reference      text,
  note           text,
  occurred_at    timestamptz not null default now(),
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);

create index if not exists baki_txn_customer_idx
  on public.baki_transactions (tenant_id, customer_id, occurred_at desc, created_at desc);
create index if not exists baki_txn_tenant_date_idx
  on public.baki_transactions (tenant_id, occurred_at desc);
create index if not exists baki_txn_type_idx
  on public.baki_transactions (tenant_id, txn_type, occurred_at desc);
create index if not exists baki_txn_sale_idx on public.baki_transactions (sale_id);

comment on table public.baki_transactions is
  'Append-only Baki (credit) ledger. Positive = due added, negative = Joma/paid.';

-- =============================================================================
-- BAKI REMINDERS — PAID ADD-ON (SMS / WhatsApp / Email)
-- -----------------------------------------------------------------------------
-- Rows are always written, even in preview mode, so the owner can see exactly
-- what would be sent before paying for the add-on.
-- =============================================================================
create table if not exists public.baki_reminders (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants (id) on delete cascade,
  customer_id   uuid not null references public.customers (id) on delete cascade,
  channel       public.notify_channel not null,
  status        public.notify_status not null default 'preview',
  template_key  text not null default 'baki_due_reminder',
  recipient     text,
  rendered_body text,
  subject       text,
  locale        text not null default 'bn',
  amount_due    numeric(14, 2) not null default 0,
  sale_id       uuid references public.sales (id) on delete set null,
  provider      text,
  provider_ref  text,
  error         text,
  -- Set when the add-on was not active: proves why nothing went out
  blocked_reason text,
  sent_at       timestamptz,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists baki_reminders_tenant_idx
  on public.baki_reminders (tenant_id, created_at desc);
create index if not exists baki_reminders_customer_idx
  on public.baki_reminders (tenant_id, customer_id, created_at desc);
create index if not exists baki_reminders_status_idx
  on public.baki_reminders (tenant_id, status);

-- =============================================================================
-- Notification templates (editable per tenant, EN + BN)
-- =============================================================================
create table if not exists public.notification_templates (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid references public.tenants (id) on delete cascade,
  key        text not null,
  channel    public.notify_channel not null,
  subject_en text,
  subject_bn text,
  body_en    text not null,
  body_bn    text not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists notification_templates_scope_uidx
  on public.notification_templates (
    coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), key, channel
  );

-- =============================================================================
-- Deferred FK from 0002
-- =============================================================================
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'alerts_customer_fk') then
    alter table public.alerts
      add constraint alerts_customer_fk
      foreign key (customer_id) references public.customers (id) on delete cascade;
  end if;
end$$;

-- =============================================================================
-- updated_at triggers
-- =============================================================================
do $$
declare
  t text;
begin
  foreach t in array array['customers', 'sales', 'notification_templates']
  loop
    execute format(
      'drop trigger if exists trg_%1$s_touch on public.%1$s;
       create trigger trg_%1$s_touch before update on public.%1$s
       for each row execute function app.touch_updated_at();', t);
  end loop;
end$$;
