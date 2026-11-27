-- =============================================================================
-- InvoSmart :: 0006 :: Business logic — FEFO, stock deduction, Baki, alerts
-- -----------------------------------------------------------------------------
-- Everything that must stay true regardless of which client writes the row
-- lives here, in the database:
--   * tenant_id auto-stamping
--   * invoice / order number allocation
--   * FEFO batch allocation + expired-stock blocking
--   * automatic stock deduction on sale, stock creation on purchase posting
--   * the Baki running balance
--   * recipe ingredient consumption for restaurant orders
--   * the alert engine (low stock, expiry buckets, dead stock, overdue Baki)
-- =============================================================================

-- =============================================================================
-- 1. TENANT STAMPING
-- -----------------------------------------------------------------------------
-- Clients never need to send tenant_id; it is derived from the JWT. A client
-- that sends someone else's tenant_id is rejected outright.
-- =============================================================================
create or replace function app.stamp_tenant_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_tenant uuid;
begin
  caller_tenant := app.current_tenant_id();

  if new.tenant_id is null then
    if caller_tenant is null then
      raise exception
        'tenant_id is required (the calling user is not attached to a tenant)'
        using errcode = 'check_violation';
    end if;
    new.tenant_id := caller_tenant;
  elsif caller_tenant is not null and new.tenant_id <> caller_tenant then
    raise exception 'Cross-tenant write rejected'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end$$;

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
    'restaurant_orders', 'restaurant_order_items'
  ]
  loop
    execute format(
      'drop trigger if exists trg_%1$s_stamp_tenant on public.%1$s;
       create trigger trg_%1$s_stamp_tenant before insert on public.%1$s
       for each row execute function app.stamp_tenant_id();', t);
  end loop;
end$$;

-- =============================================================================
-- 2. DOCUMENT NUMBERING
-- =============================================================================
create or replace function app.next_invoice_no(p_tenant uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_num    integer;
begin
  -- Row lock serialises concurrent POS terminals on the same tenant.
  update public.tenant_settings
     set invoice_next_number = invoice_next_number + 1
   where tenant_id = p_tenant
  returning invoice_prefix, invoice_next_number - 1 into v_prefix, v_num;

  if v_prefix is null then
    insert into public.tenant_settings (tenant_id, invoice_next_number)
    values (p_tenant, 2)
    on conflict (tenant_id) do update
      set invoice_next_number = public.tenant_settings.invoice_next_number + 1
    returning invoice_prefix, invoice_next_number - 1 into v_prefix, v_num;
  end if;

  return coalesce(v_prefix, 'INV') || '-' || to_char(now(), 'YYMM') || '-'
         || lpad(v_num::text, 5, '0');
end$$;

create or replace function app.sales_set_invoice_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.invoice_no is null or new.invoice_no = '' then
    new.invoice_no := app.next_invoice_no(new.tenant_id);
  end if;
  return new;
end$$;

drop trigger if exists trg_sales_invoice_no on public.sales;
create trigger trg_sales_invoice_no
  before insert on public.sales
  for each row execute function app.sales_set_invoice_no();

create or replace function app.resto_set_order_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq integer;
begin
  if new.order_no is null or new.order_no = '' then
    select count(*) + 1 into v_seq
    from public.restaurant_orders
    where tenant_id = new.tenant_id
      and opened_at >= date_trunc('day', now());

    new.order_no := 'KOT-' || to_char(now(), 'YYMMDD') || '-'
                    || lpad(v_seq::text, 3, '0');
  end if;
  return new;
end$$;

drop trigger if exists trg_resto_order_no on public.restaurant_orders;
create trigger trg_resto_order_no
  before insert on public.restaurant_orders
  for each row execute function app.resto_set_order_no();

-- =============================================================================
-- 3. FEFO ALLOCATION
-- -----------------------------------------------------------------------------
-- Returns the batches that should fulfil `p_qty` of `p_product`, earliest
-- expiry first (First-Expired-First-Out). Expired batches are never returned.
-- Batches with no expiry date sort last, then oldest-received first.
-- =============================================================================
create or replace function public.fefo_allocate(
  p_product uuid,
  p_qty     numeric,
  p_tenant  uuid default null
)
returns table (
  batch_id     uuid,
  batch_no     text,
  exp_date     date,
  location_id  uuid,
  location_path text,
  qty_take     numeric,
  cost_price   numeric,
  sell_price   numeric
)
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
declare
  v_tenant    uuid := coalesce(p_tenant, app.current_tenant_id());
  v_remaining numeric := p_qty;
  r           record;
begin
  if v_remaining is null or v_remaining <= 0 then
    return;
  end if;

  for r in
    select b.id, b.batch_no, b.exp_date, b.location_id, b.qty_available,
           b.cost_price, b.sell_price, l.full_path
    from public.stock_batches b
    left join public.locations l on l.id = b.location_id
    where b.tenant_id = v_tenant
      and b.product_id = p_product
      and b.is_active
      and b.qty_available > 0
      and (b.exp_date is null or b.exp_date >= current_date)
    order by b.exp_date asc nulls last, b.received_at asc
  loop
    exit when v_remaining <= 0;

    batch_id      := r.id;
    batch_no      := r.batch_no;
    exp_date      := r.exp_date;
    location_id   := r.location_id;
    location_path := r.full_path;
    qty_take      := least(v_remaining, r.qty_available);
    cost_price    := r.cost_price;
    sell_price    := r.sell_price;

    v_remaining := v_remaining - qty_take;
    return next;
  end loop;
end$$;

comment on function public.fefo_allocate is
  'First-Expired-First-Out batch allocation. Skips expired batches entirely.';

-- Convenience: total sellable (non-expired) stock for a product.
create or replace function public.available_qty(p_product uuid, p_tenant uuid default null)
returns numeric
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(sum(b.qty_available), 0)
  from public.stock_batches b
  where b.tenant_id = coalesce(p_tenant, app.current_tenant_id())
    and b.product_id = p_product
    and b.is_active
    and b.qty_available > 0
    and (b.exp_date is null or b.exp_date >= current_date)
$$;

-- =============================================================================
-- 4. SALE -> STOCK DEDUCTION
-- -----------------------------------------------------------------------------
-- On every sale_item insert:
--   a) refuse expired batches when the tenant blocks expired sales
--   b) enforce strict FEFO when the tenant requires it (pharmacy default)
--   c) auto-pick the FEFO batch when the client did not name one
--   d) decrement stock_batches.qty_available
--   e) append a stock_movements row
-- =============================================================================
create or replace function app.sale_item_apply_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings      record;
  v_product       record;
  v_batch         record;
  v_fefo_batch    uuid;
  v_remaining     numeric;
  v_alloc         record;
  v_location_path text;
begin
  select * into v_settings
  from public.tenant_settings where tenant_id = new.tenant_id;

  select * into v_product
  from public.products where id = new.product_id and tenant_id = new.tenant_id;

  if v_product is null then
    raise exception 'Product % does not belong to this tenant', new.product_id
      using errcode = 'foreign_key_violation';
  end if;

  new.product_name_snapshot := coalesce(new.product_name_snapshot, v_product.name);
  new.unit_code := coalesce(nullif(new.unit_code, ''), v_product.unit_code);

  -- Menu items are consumed through their recipe, not from their own batches,
  -- so they skip batch resolution entirely — but they still need their price,
  -- cost and line total filled in, or the sale would total zero.
  if v_product.product_kind = 'menu_item' then
    new.unit_cost := coalesce(nullif(new.unit_cost, 0), v_product.default_cost_price);
    if new.unit_price = 0 then
      new.unit_price := v_product.default_sell_price;
    end if;
    if new.line_total = 0 then
      new.line_total := round(new.qty * new.unit_price - new.discount, 2);
    end if;
    return new;
  end if;

  if new.unit_price = 0 then
    new.unit_price := v_product.default_sell_price;
  end if;

  -- ---- Resolve the batch -------------------------------------------------
  if new.batch_id is null and v_product.is_batch_tracked then
    select a.batch_id into v_fefo_batch
    from public.fefo_allocate(new.product_id, new.qty, new.tenant_id) a
    limit 1;
    new.batch_id := v_fefo_batch;
  elsif new.batch_id is null then
    -- Non-batch product: still take from the earliest-expiring batch so that
    -- stock value and expiry reporting stay accurate.
    select b.id into new.batch_id
    from public.stock_batches b
    where b.tenant_id = new.tenant_id
      and b.product_id = new.product_id
      and b.is_active
      and b.qty_available > 0
      and (b.exp_date is null or b.exp_date >= current_date)
    order by b.exp_date asc nulls last, b.received_at asc
    limit 1;
  end if;

  if new.batch_id is null then
    if coalesce(v_settings.allow_negative_stock, false) then
      new.unit_cost := coalesce(nullif(new.unit_cost, 0), v_product.default_cost_price);
      if new.line_total = 0 then
        new.line_total := round(new.qty * new.unit_price - new.discount, 2);
      end if;
      insert into public.stock_movements (
        tenant_id, product_id, batch_id, movement_type, qty_delta,
        unit_cost, ref_table, ref_id, note, created_by
      ) values (
        new.tenant_id, new.product_id, null, 'sale', -new.qty,
        new.unit_cost, 'sale_items', new.sale_id,
        'Sold with no stock on hand (negative stock allowed)', auth.uid()
      );
      return new;
    end if;

    raise exception 'Out of stock: % has no sellable batch', v_product.name
      using errcode = 'check_violation';
  end if;

  select b.*, l.full_path into v_batch
  from public.stock_batches b
  left join public.locations l on l.id = b.location_id
  where b.id = new.batch_id and b.tenant_id = new.tenant_id
  for update of b;

  if v_batch is null then
    raise exception 'Batch % does not belong to this tenant', new.batch_id
      using errcode = 'foreign_key_violation';
  end if;

  -- ---- (a) Expired stock guard -------------------------------------------
  if v_batch.exp_date is not null and v_batch.exp_date < current_date then
    if coalesce(v_settings.block_expired_sales, true) then
      raise exception
        'EXPIRED_STOCK: % (batch %) expired on % and cannot be sold',
        v_product.name, coalesce(v_batch.batch_no, '-'), v_batch.exp_date
        using errcode = 'check_violation';
    end if;
  end if;

  -- ---- (b) Strict FEFO guard ---------------------------------------------
  if coalesce(v_settings.fefo_strict, false) then
    select a.batch_id into v_fefo_batch
    from public.fefo_allocate(new.product_id, new.qty, new.tenant_id) a
    limit 1;

    if v_fefo_batch is not null and v_fefo_batch <> new.batch_id then
      raise exception
        'FEFO_VIOLATION: % must be dispensed from the earliest-expiring batch first',
        v_product.name
        using errcode = 'check_violation';
    end if;
  end if;

  -- ---- (c) Sufficient quantity -------------------------------------------
  if v_batch.qty_available < new.qty
     and not coalesce(v_settings.allow_negative_stock, false) then
    -- Spill across subsequent FEFO batches by splitting the line.
    v_remaining := new.qty - v_batch.qty_available;

    for v_alloc in
      select * from public.fefo_allocate(new.product_id, new.qty, new.tenant_id)
      where batch_id <> new.batch_id
    loop
      exit when v_remaining <= 0;

      insert into public.sale_items (
        tenant_id, sale_id, product_id, batch_id, product_name_snapshot,
        batch_no_snapshot, exp_date_snapshot, location_path_snapshot, unit_code,
        qty, unit_price, unit_cost, discount, tax_rate, line_total
      ) values (
        new.tenant_id, new.sale_id, new.product_id, v_alloc.batch_id,
        v_product.name, v_alloc.batch_no, v_alloc.exp_date, v_alloc.location_path,
        new.unit_code, least(v_remaining, v_alloc.qty_take), new.unit_price,
        v_alloc.cost_price, 0, new.tax_rate,
        round(least(v_remaining, v_alloc.qty_take) * new.unit_price, 2)
      );

      v_remaining := v_remaining - least(v_remaining, v_alloc.qty_take);
    end loop;

    if v_remaining > 0 then
      raise exception
        'INSUFFICIENT_STOCK: % short by % %',
        v_product.name, v_remaining, new.unit_code
        using errcode = 'check_violation';
    end if;

    new.qty := v_batch.qty_available;
    new.line_total := round(new.qty * new.unit_price - new.discount, 2);
  end if;

  -- ---- Snapshots + cost capture ------------------------------------------
  new.batch_no_snapshot      := v_batch.batch_no;
  new.exp_date_snapshot      := v_batch.exp_date;
  new.location_path_snapshot := v_batch.full_path;
  new.unit_cost := coalesce(
    nullif(new.unit_cost, 0), nullif(v_batch.cost_price, 0),
    v_product.default_cost_price, 0
  );
  if new.line_total = 0 then
    new.line_total := round(new.qty * new.unit_price - new.discount, 2);
  end if;

  -- ---- (d) Decrement + (e) movement --------------------------------------
  update public.stock_batches
     set qty_available = greatest(qty_available - new.qty, 0)
   where id = new.batch_id;

  insert into public.stock_movements (
    tenant_id, product_id, batch_id, movement_type, qty_delta,
    unit_cost, location_id, ref_table, ref_id, created_by
  ) values (
    new.tenant_id, new.product_id, new.batch_id, 'sale', -new.qty,
    new.unit_cost, v_batch.location_id, 'sale_items', new.sale_id, auth.uid()
  );

  return new;
end$$;

drop trigger if exists trg_sale_item_stock on public.sale_items;
create trigger trg_sale_item_stock
  before insert on public.sale_items
  for each row execute function app.sale_item_apply_stock();

-- Keep sale totals and COGS in step with their lines.
create or replace function app.sale_recalc_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sale uuid := coalesce(new.sale_id, old.sale_id);
begin
  update public.sales s
     set subtotal    = agg.subtotal,
         cogs_amount = agg.cogs,
         total       = round(agg.subtotal - s.discount + s.tax + s.round_off, 2)
  from (
    select coalesce(sum(line_total), 0) as subtotal,
           coalesce(sum(qty * unit_cost), 0) as cogs
    from public.sale_items where sale_id = v_sale
  ) agg
  where s.id = v_sale;

  return null;
end$$;

drop trigger if exists trg_sale_items_recalc on public.sale_items;
create trigger trg_sale_items_recalc
  after insert or update or delete on public.sale_items
  for each row execute function app.sale_recalc_totals();

-- =============================================================================
-- 5. SALE -> BAKI LEDGER
-- -----------------------------------------------------------------------------
-- A completed sale that leaves a due balance against a registered customer
-- posts exactly ONE `credit_sale` row into the Baki Khata, mirroring that
-- sale's current due.
--
-- Why this fires on UPDATE as well as INSERT: a POS client inserts the sale
-- header first and its lines second, so at INSERT time `total` is still 0 and
-- the due is unknowable. `sale_recalc_totals` then updates `total` as each line
-- lands. This function is therefore idempotent — it reconciles the ledger row
-- to the sale's current due on every change instead of appending a new row per
-- line, which would otherwise scatter one sale across several ledger entries.
-- =============================================================================
create or replace function app.sale_sync_baki()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due        numeric;
  v_existing   record;
  v_customer   record;
  v_limit      numeric;
  v_other_due  numeric;
begin
  if new.customer_id is null then
    return null;
  end if;

  -- Voids are reversed by app.sale_handle_void, not here.
  if new.status <> 'completed' then
    return null;
  end if;

  v_due := round(coalesce(new.total, 0) - coalesce(new.paid_amount, 0), 2);

  select * into v_existing
  from public.baki_transactions
  where sale_id = new.id and txn_type = 'credit_sale'
  limit 1;

  -- Nothing owed: drop a stale ledger row if the sale was since paid off.
  if v_due <= 0 then
    if v_existing.id is not null then
      delete from public.baki_transactions where id = v_existing.id;
      perform public.baki_recalculate(new.customer_id);
    end if;
    return null;
  end if;

  select * into v_customer
  from public.customers where id = new.customer_id for update;

  if not coalesce(v_customer.allow_credit, true) then
    raise exception 'CREDIT_BLOCKED: Baki is disabled for customer %', v_customer.name
      using errcode = 'check_violation';
  end if;

  -- Compare against the limit using every OTHER sale's due, so re-running this
  -- for the same sale never counts that sale twice.
  v_limit := coalesce(v_customer.credit_limit, 0);
  if v_limit > 0 then
    select coalesce(sum(amount), 0) into v_other_due
    from public.baki_transactions
    where customer_id = new.customer_id
      and (sale_id is null or sale_id <> new.id);

    if greatest(v_other_due, 0) + v_due > v_limit then
      raise exception
        'CREDIT_LIMIT_EXCEEDED: % would owe %, limit is %',
        v_customer.name, greatest(v_other_due, 0) + v_due, v_limit
        using errcode = 'check_violation';
    end if;
  end if;

  if v_existing.id is null then
    insert into public.baki_transactions (
      tenant_id, customer_id, txn_type, amount, sale_id,
      payment_method, reference, note, occurred_at, created_by
    ) values (
      new.tenant_id, new.customer_id, 'credit_sale', v_due, new.id,
      new.payment_method, new.invoice_no,
      'Auto-posted from sale ' || new.invoice_no, new.sold_at, new.sold_by
    );
  elsif v_existing.amount <> v_due then
    update public.baki_transactions
       set amount = v_due, occurred_at = new.sold_at
     where id = v_existing.id;
    -- Rewrite the running balances from this point forward.
    perform public.baki_recalculate(new.customer_id);
  end if;

  update public.customers
     set last_sale_at = new.sold_at
   where id = new.customer_id;

  return null;
end$$;

drop trigger if exists trg_sale_post_baki on public.sales;
drop trigger if exists trg_sale_sync_baki on public.sales;
create trigger trg_sale_sync_baki
  after insert or update of total, paid_amount, status, customer_id on public.sales
  for each row execute function app.sale_sync_baki();

-- Voiding a sale reverses both the stock and the Baki entry.
create or replace function app.sale_handle_void()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_outstanding numeric;
begin
  if new.status <> 'void' or old.status = 'void' then
    return null;
  end if;

  -- Return stock to its batch
  for r in select * from public.sale_items where sale_id = new.id loop
    if r.batch_id is not null then
      update public.stock_batches
         set qty_available = qty_available + r.qty
       where id = r.batch_id;
    end if;

    insert into public.stock_movements (
      tenant_id, product_id, batch_id, movement_type, qty_delta,
      unit_cost, ref_table, ref_id, note, created_by
    ) values (
      new.tenant_id, r.product_id, r.batch_id, 'sale_return', r.qty,
      r.unit_cost, 'sales', new.id,
      'Sale ' || new.invoice_no || ' voided', auth.uid()
    );
  end loop;

  -- Reverse any Baki still outstanding from this sale
  if new.customer_id is not null then
    select coalesce(sum(amount), 0) into v_outstanding
    from public.baki_transactions
    where sale_id = new.id;

    if v_outstanding > 0 then
      insert into public.baki_transactions (
        tenant_id, customer_id, txn_type, amount, sale_id, reference, note, created_by
      ) values (
        new.tenant_id, new.customer_id, 'sale_return', -v_outstanding, new.id,
        new.invoice_no, 'Reversal of voided sale ' || new.invoice_no, auth.uid()
      );
    end if;
  end if;

  return null;
end$$;

drop trigger if exists trg_sale_void on public.sales;
create trigger trg_sale_void
  after update of status on public.sales
  for each row execute function app.sale_handle_void();

-- =============================================================================
-- 6. BAKI RUNNING BALANCE
-- -----------------------------------------------------------------------------
-- Single source of truth for customers.baki_balance. The app never writes it.
-- =============================================================================
create or replace function app.baki_apply_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric;
begin
  -- Lock the customer row so concurrent payments cannot interleave.
  select coalesce(baki_balance, 0) into v_balance
  from public.customers where id = new.customer_id for update;

  v_balance := round(coalesce(v_balance, 0) + new.amount, 2);

  -- A ledger may not go negative: a customer cannot be in credit here.
  if v_balance < 0 then
    v_balance := 0;
  end if;

  new.balance_after := v_balance;

  update public.customers
     set baki_balance = v_balance,
         last_payment_at = case
           when new.txn_type = 'payment' then new.occurred_at
           else last_payment_at
         end
   where id = new.customer_id;

  return new;
end$$;

drop trigger if exists trg_baki_apply on public.baki_transactions;
create trigger trg_baki_apply
  before insert on public.baki_transactions
  for each row execute function app.baki_apply_transaction();

-- Recompute a customer's whole ledger (used by the Test Panel and after edits).
create or replace function public.baki_recalculate(p_customer uuid)
returns numeric
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_running numeric := 0;
  r record;
begin
  for r in
    select id, amount from public.baki_transactions
    where customer_id = p_customer
    order by occurred_at asc, created_at asc
  loop
    v_running := greatest(round(v_running + r.amount, 2), 0);
    update public.baki_transactions set balance_after = v_running where id = r.id;
  end loop;

  update public.customers set baki_balance = v_running where id = p_customer;
  return v_running;
end$$;

-- =============================================================================
-- 7. PURCHASE POSTING -> STOCK BATCHES
-- -----------------------------------------------------------------------------
-- A purchase invoice is a draft until posted. Posting turns each line into a
-- stock_batch (the only way stock enters the system besides adjustments).
-- =============================================================================
create or replace function public.post_purchase_invoice(p_invoice uuid)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_inv     record;
  r         record;
  v_batch   uuid;
  v_count   integer := 0;
begin
  select * into v_inv from public.purchase_invoices where id = p_invoice;

  if v_inv is null then
    raise exception 'Purchase invoice % not found', p_invoice;
  end if;
  if v_inv.status = 'posted' then
    raise exception 'Purchase invoice % is already posted', v_inv.invoice_no;
  end if;
  if v_inv.status = 'void' then
    raise exception 'Purchase invoice % is void', v_inv.invoice_no;
  end if;

  for r in
    select * from public.purchase_invoice_items where invoice_id = p_invoice
  loop
    if r.product_id is null then
      raise exception
        'Line "%" is not mapped to a product yet — map every line before posting',
        coalesce(r.raw_name, '(unnamed)')
        using errcode = 'check_violation';
    end if;

    insert into public.stock_batches (
      tenant_id, product_id, batch_no, lot_no, mfg_date, exp_date,
      qty_received, qty_available, cost_price, sell_price, mrp,
      location_id, vendor_id, purchase_invoice_id, received_at
    ) values (
      v_inv.tenant_id, r.product_id, r.batch_no, r.lot_no, r.mfg_date, r.exp_date,
      r.qty + r.free_qty, r.qty + r.free_qty, r.unit_cost,
      coalesce(r.sell_price, 0), r.mrp,
      r.location_id, v_inv.vendor_id, v_inv.id, v_inv.invoice_date
    )
    returning id into v_batch;

    update public.purchase_invoice_items set batch_id = v_batch where id = r.id;

    insert into public.stock_movements (
      tenant_id, product_id, batch_id, movement_type, qty_delta,
      unit_cost, location_id, ref_table, ref_id, note
    ) values (
      v_inv.tenant_id, r.product_id, v_batch, 'purchase', r.qty + r.free_qty,
      r.unit_cost, r.location_id, 'purchase_invoices', v_inv.id,
      'Posted from invoice ' || v_inv.invoice_no
    );

    -- Refresh catalog defaults so the next manual entry pre-fills correctly.
    update public.products
       set default_cost_price = r.unit_cost,
           default_sell_price = coalesce(nullif(r.sell_price, 0), default_sell_price),
           mrp = coalesce(r.mrp, mrp)
     where id = r.product_id;

    -- Advance received quantities on the matching MR/SR order line.
    if v_inv.vendor_order_id is not null then
      update public.vendor_order_items
         set qty_received = qty_received + r.qty + r.free_qty
       where order_id = v_inv.vendor_order_id
         and product_id = r.product_id;
    end if;

    v_count := v_count + 1;
  end loop;

  update public.purchase_invoices
     set status = 'posted', posted_at = now()
   where id = p_invoice;

  -- Close or partially close the linked MR/SR order
  if v_inv.vendor_order_id is not null then
    update public.vendor_orders vo
       set status = case
             when not exists (
               select 1 from public.vendor_order_items i
               where i.order_id = vo.id and i.qty_received < i.qty_ordered
             ) then 'received'::public.vendor_order_status
             else 'partially_received'::public.vendor_order_status
           end
     where vo.id = v_inv.vendor_order_id;
  end if;

  if v_inv.ocr_document_id is not null then
    update public.ocr_documents set status = 'committed'
    where id = v_inv.ocr_document_id;
  end if;

  return v_count;
end$$;

comment on function public.post_purchase_invoice is
  'Commits a draft/OCR purchase invoice into stock_batches and stock_movements.';

-- Vendor due ledger upkeep
create or replace function app.vendor_recalc_due()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vendor uuid := coalesce(new.vendor_id, old.vendor_id);
begin
  update public.vendors v
     set current_due = round(
           v.opening_due
           + coalesce((
               select sum(pi.total) from public.purchase_invoices pi
               where pi.vendor_id = v.id and pi.status = 'posted'
             ), 0)
           - coalesce((
               select sum(vp.amount) from public.vendor_payments vp
               where vp.vendor_id = v.id
             ), 0), 2)
   where v.id = v_vendor;

  return null;
end$$;

drop trigger if exists trg_purchase_invoice_vendor_due on public.purchase_invoices;
create trigger trg_purchase_invoice_vendor_due
  after insert or update or delete on public.purchase_invoices
  for each row execute function app.vendor_recalc_due();

drop trigger if exists trg_vendor_payment_due on public.vendor_payments;
create trigger trg_vendor_payment_due
  after insert or update or delete on public.vendor_payments
  for each row execute function app.vendor_recalc_due();

-- Reflect payments onto the invoice payment_status
create or replace function app.purchase_sync_payment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice uuid := coalesce(new.invoice_id, old.invoice_id);
begin
  if v_invoice is null then
    return null;
  end if;

  update public.purchase_invoices pi
     set paid_amount = agg.paid,
         payment_status = case
           when agg.paid <= 0 then 'unpaid'::public.payment_status
           when agg.paid >= pi.total then 'paid'::public.payment_status
           else 'partial'::public.payment_status
         end
  from (
    select coalesce(sum(amount), 0) as paid
    from public.vendor_payments where invoice_id = v_invoice
  ) agg
  where pi.id = v_invoice;

  return null;
end$$;

drop trigger if exists trg_vendor_payment_invoice on public.vendor_payments;
create trigger trg_vendor_payment_invoice
  after insert or update or delete on public.vendor_payments
  for each row execute function app.purchase_sync_payment_status();

-- =============================================================================
-- 8. RESTAURANT: INVENTORY-LINKED ORDERING
-- -----------------------------------------------------------------------------
-- menu_item_max_servings() answers "how many of this dish can we still make?"
-- by taking the tightest ingredient constraint. Zero -> the dish is disabled in
-- the ordering UI and the trigger below refuses the line outright.
-- =============================================================================
create or replace function public.menu_item_max_servings(
  p_menu_product uuid,
  p_tenant       uuid default null
)
returns numeric
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_tenant uuid := coalesce(p_tenant, app.current_tenant_id());
  v_recipe record;
  v_min    numeric := null;
  r        record;
  v_possible numeric;
begin
  select * into v_recipe
  from public.recipes
  where menu_product_id = p_menu_product and tenant_id = v_tenant and is_active;

  -- No recipe => track the menu item's own stock, or treat as always available
  if v_recipe is null then
    return public.available_qty(p_menu_product, v_tenant);
  end if;

  for r in
    select ri.qty, ri.ingredient_product_id, ri.is_optional
    from public.recipe_ingredients ri
    where ri.recipe_id = v_recipe.id
  loop
    if r.is_optional then
      continue;
    end if;

    v_possible := floor(
      public.available_qty(r.ingredient_product_id, v_tenant)
      / nullif(r.qty, 0) * v_recipe.yield_qty
    );

    if v_min is null or v_possible < v_min then
      v_min := v_possible;
    end if;
  end loop;

  return coalesce(v_min, 0);
end$$;

comment on function public.menu_item_max_servings is
  'Servings still producible from ingredient stock. 0 disables the dish in POS.';

create or replace function app.resto_item_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product  record;
  v_possible numeric;
begin
  select * into v_product
  from public.products where id = new.product_id and tenant_id = new.tenant_id;

  if v_product is null then
    raise exception 'Menu item % not found for this tenant', new.product_id
      using errcode = 'foreign_key_violation';
  end if;

  new.product_name_snapshot := coalesce(new.product_name_snapshot, v_product.name);

  if not coalesce(v_product.menu_available, true) then
    raise exception 'MENU_UNAVAILABLE: % is turned off on the menu', v_product.name
      using errcode = 'check_violation';
  end if;

  v_possible := public.menu_item_max_servings(new.product_id, new.tenant_id);

  if v_possible < new.qty then
    raise exception
      'OUT_OF_STOCK_DISH: % — only % serving(s) can be made from current stock',
      v_product.name, v_possible
      using errcode = 'check_violation';
  end if;

  if new.line_total = 0 then
    new.line_total := round(
      new.qty * coalesce(nullif(new.unit_price, 0), v_product.default_sell_price)
      - new.discount, 2);
  end if;
  if new.unit_price = 0 then
    new.unit_price := v_product.default_sell_price;
  end if;

  return new;
end$$;

drop trigger if exists trg_resto_item_guard on public.restaurant_order_items;
create trigger trg_resto_item_guard
  before insert on public.restaurant_order_items
  for each row execute function app.resto_item_guard();

-- Consume recipe ingredients once an item is actually served.
create or replace function app.resto_item_consume()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipe record;
  r        record;
  v_need   numeric;
  v_alloc  record;
begin
  if new.status <> 'served' or coalesce(old.status, 'pending') = 'served'
     or new.consumed_at is not null then
    return null;
  end if;

  select * into v_recipe
  from public.recipes
  where menu_product_id = new.product_id and tenant_id = new.tenant_id and is_active;

  if v_recipe is null then
    return null;
  end if;

  for r in
    select ri.ingredient_product_id, ri.qty
    from public.recipe_ingredients ri where ri.recipe_id = v_recipe.id
  loop
    v_need := r.qty * new.qty / v_recipe.yield_qty;

    for v_alloc in
      select * from public.fefo_allocate(r.ingredient_product_id, v_need, new.tenant_id)
    loop
      update public.stock_batches
         set qty_available = greatest(qty_available - v_alloc.qty_take, 0)
       where id = v_alloc.batch_id;

      insert into public.stock_movements (
        tenant_id, product_id, batch_id, movement_type, qty_delta,
        unit_cost, ref_table, ref_id, note, created_by
      ) values (
        new.tenant_id, r.ingredient_product_id, v_alloc.batch_id,
        'recipe_consume', -v_alloc.qty_take, v_alloc.cost_price,
        'restaurant_order_items', new.order_id,
        'Consumed for ' || new.product_name_snapshot, auth.uid()
      );
    end loop;
  end loop;

  update public.restaurant_order_items
     set consumed_at = now() where id = new.id;

  return null;
end$$;

drop trigger if exists trg_resto_item_consume on public.restaurant_order_items;
create trigger trg_resto_item_consume
  after update of status on public.restaurant_order_items
  for each row execute function app.resto_item_consume();

-- Keep restaurant order totals in step
create or replace function app.resto_order_recalc()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order uuid := coalesce(new.order_id, old.order_id);
begin
  update public.restaurant_orders o
     set subtotal = agg.subtotal,
         total = round(agg.subtotal - o.discount + o.service_charge, 2)
  from (
    select coalesce(sum(line_total), 0) as subtotal
    from public.restaurant_order_items
    where order_id = v_order and status <> 'void'
  ) agg
  where o.id = v_order;

  return null;
end$$;

drop trigger if exists trg_resto_items_recalc on public.restaurant_order_items;
create trigger trg_resto_items_recalc
  after insert or update or delete on public.restaurant_order_items
  for each row execute function app.resto_order_recalc();

-- =============================================================================
-- 9. ALERT ENGINE
-- -----------------------------------------------------------------------------
-- Idempotent: recomputes every open alert for a tenant and resolves the ones
-- that no longer apply. Safe to call from a cron job, the dashboard, or the
-- Test Panel's "simulate alerts" button.
-- =============================================================================
create or replace function public.refresh_alerts(p_tenant uuid default null)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tenant   uuid := coalesce(p_tenant, app.current_tenant_id());
  v_settings record;
  v_count    integer := 0;
  v_dead_days integer;
begin
  if v_tenant is null then
    return 0;
  end if;

  select * into v_settings from public.tenant_settings where tenant_id = v_tenant;
  v_dead_days := coalesce(v_settings.dead_stock_days, 90);

  -- ---- LOW STOCK / OUT OF STOCK -----------------------------------------
  with stock as (
    select p.id, p.name, p.reorder_level, p.reorder_qty, p.unit_code,
           public.available_qty(p.id, v_tenant) as qty
    from public.products p
    where p.tenant_id = v_tenant and p.is_active
      and p.product_kind <> 'menu_item'
  ),
  flagged as (
    select s.*,
           coalesce(nullif(s.reorder_level, 0),
                    coalesce(v_settings.default_low_stock_qty, 5)) as threshold
    from stock s
  ),
  upserted as (
    insert into public.alerts (
      tenant_id, alert_type, severity, product_id, title, message, meta, dedupe_key
    )
    select
      v_tenant,
      case when f.qty <= 0 then 'out_of_stock' else 'low_stock' end::public.alert_type,
      case when f.qty <= 0 then 'critical' else 'warning' end::public.alert_severity,
      f.id,
      f.name,
      case
        when f.qty <= 0 then 'Out of stock — reorder ' || f.reorder_qty || ' ' || f.unit_code
        else 'Only ' || f.qty || ' ' || f.unit_code || ' left (threshold ' || f.threshold || ')'
      end,
      jsonb_build_object(
        'qty', f.qty, 'threshold', f.threshold,
        'reorder_qty', f.reorder_qty, 'unit', f.unit_code
      ),
      'stock:' || f.id::text
    from flagged f
    where f.qty <= f.threshold
    on conflict (tenant_id, dedupe_key) do update
      set alert_type = excluded.alert_type,
          severity   = excluded.severity,
          message    = excluded.message,
          meta       = excluded.meta,
          resolved_at = null,
          updated_at = now()
    returning 1
  )
  select count(*) into v_count from upserted;

  -- Resolve stock alerts that recovered
  update public.alerts a
     set resolved_at = now()
   where a.tenant_id = v_tenant
     and a.alert_type in ('low_stock', 'out_of_stock')
     and a.resolved_at is null
     and a.product_id is not null
     and public.available_qty(a.product_id, v_tenant) > coalesce(
           nullif((select reorder_level from public.products where id = a.product_id), 0),
           coalesce(v_settings.default_low_stock_qty, 5));

  -- ---- EXPIRY BUCKETS (90 / 60 / 30 / expired) ---------------------------
  insert into public.alerts (
    tenant_id, alert_type, severity, product_id, batch_id, title, message, meta, dedupe_key
  )
  select
    v_tenant,
    case
      when b.exp_date < current_date then 'expired'
      when b.exp_date <= current_date + 30 then 'expiry_30'
      when b.exp_date <= current_date + 60 then 'expiry_60'
      else 'expiry_90'
    end::public.alert_type,
    case
      when b.exp_date < current_date then 'critical'
      when b.exp_date <= current_date + 30 then 'critical'
      else 'warning'
    end::public.alert_severity,
    b.product_id, b.id, p.name,
    case
      when b.exp_date < current_date
        then 'EXPIRED on ' || b.exp_date || ' — ' || b.qty_available || ' in stock'
      else b.qty_available || ' expiring on ' || b.exp_date
           || ' (' || (b.exp_date - current_date) || ' days)'
    end,
    jsonb_build_object(
      'exp_date', b.exp_date,
      'days_left', b.exp_date - current_date,
      'qty', b.qty_available,
      'batch_no', b.batch_no,
      'value_at_cost', round(b.qty_available * b.cost_price, 2)
    ),
    'expiry:' || b.id::text
  from public.stock_batches b
  join public.products p on p.id = b.product_id
  where b.tenant_id = v_tenant
    and b.is_active
    and b.qty_available > 0
    and b.exp_date is not null
    and b.exp_date <= current_date + 90
  on conflict (tenant_id, dedupe_key) do update
    set alert_type = excluded.alert_type,
        severity   = excluded.severity,
        message    = excluded.message,
        meta       = excluded.meta,
        resolved_at = null,
        updated_at = now();

  -- Resolve expiry alerts for batches that sold out
  update public.alerts a
     set resolved_at = now()
   where a.tenant_id = v_tenant
     and a.alert_type in ('expired', 'expiry_30', 'expiry_60', 'expiry_90')
     and a.resolved_at is null
     and a.batch_id is not null
     and not exists (
       select 1 from public.stock_batches b
       where b.id = a.batch_id and b.qty_available > 0 and b.is_active
     );

  -- ---- DEAD STOCK --------------------------------------------------------
  -- A product counts as dead stock only when BOTH hold:
  --   * it has not sold within the window, AND
  --   * the stock has actually been sitting on the shelf that long.
  -- Without the second test, a delivery that arrived yesterday would be
  -- reported as idle capital the moment it was received.
  insert into public.alerts (
    tenant_id, alert_type, severity, product_id, title, message, meta, dedupe_key
  )
  select
    v_tenant, 'dead_stock', 'info', p.id, p.name,
    'No sales in ' || v_dead_days || ' days — '
      || public.available_qty(p.id, v_tenant) || ' ' || p.unit_code || ' idle',
    jsonb_build_object(
      'qty', public.available_qty(p.id, v_tenant),
      'last_sold_at', ls.last_sold_at,
      'stock_since', st.oldest_received_at,
      'capital_tied', round(public.available_qty(p.id, v_tenant) * p.default_cost_price, 2)
    ),
    'dead:' || p.id::text
  from public.products p
  left join (
    select si.product_id, max(s.sold_at) as last_sold_at
    from public.sale_items si
    join public.sales s on s.id = si.sale_id and s.status = 'completed'
    where si.tenant_id = v_tenant
    group by si.product_id
  ) ls on ls.product_id = p.id
  left join (
    select b.product_id, min(b.received_at) as oldest_received_at
    from public.stock_batches b
    where b.tenant_id = v_tenant and b.is_active and b.qty_available > 0
    group by b.product_id
  ) st on st.product_id = p.id
  where p.tenant_id = v_tenant
    and p.is_active
    and p.product_kind <> 'menu_item'
    and public.available_qty(p.id, v_tenant) > 0
    and (ls.last_sold_at is null or ls.last_sold_at < now() - (v_dead_days || ' days')::interval)
    and st.oldest_received_at < now() - (v_dead_days || ' days')::interval
  on conflict (tenant_id, dedupe_key) do update
    set message = excluded.message, meta = excluded.meta,
        resolved_at = null, updated_at = now();

  -- Resolve dead-stock alerts for anything that has since sold or sold out.
  update public.alerts a
     set resolved_at = now()
   where a.tenant_id = v_tenant
     and a.alert_type = 'dead_stock'
     and a.resolved_at is null
     and a.product_id is not null
     and (
       public.available_qty(a.product_id, v_tenant) <= 0
       or exists (
         select 1 from public.sale_items si
         join public.sales s on s.id = si.sale_id and s.status = 'completed'
         where si.product_id = a.product_id
           and s.sold_at >= now() - (v_dead_days || ' days')::interval
       )
     );

  -- ---- OVERDUE BAKI ------------------------------------------------------
  insert into public.alerts (
    tenant_id, alert_type, severity, customer_id, title, message, meta, dedupe_key
  )
  select
    v_tenant, 'baki_overdue',
    case when c.baki_balance >= 5000 then 'critical' else 'warning' end::public.alert_severity,
    c.id, c.name,
    'Baki due ' || c.baki_balance || ' BDT, last payment '
      || coalesce(to_char(c.last_payment_at, 'DD Mon YYYY'), 'never'),
    jsonb_build_object(
      'due', c.baki_balance,
      'last_payment_at', c.last_payment_at,
      'phone', c.phone,
      'days_since_payment',
        extract(day from now() - coalesce(c.last_payment_at, c.created_at))::int
    ),
    'baki:' || c.id::text
  from public.customers c
  where c.tenant_id = v_tenant
    and c.is_active
    and c.baki_balance > 0
    and coalesce(c.last_payment_at, c.created_at)
        < now() - (coalesce(v_settings.baki_reminder_after_days, 7) || ' days')::interval
  on conflict (tenant_id, dedupe_key) do update
    set severity = excluded.severity, message = excluded.message,
        meta = excluded.meta, resolved_at = null, updated_at = now();

  -- Resolve cleared Baki
  update public.alerts a
     set resolved_at = now()
   where a.tenant_id = v_tenant
     and a.alert_type = 'baki_overdue'
     and a.resolved_at is null
     and a.customer_id is not null
     and not exists (
       select 1 from public.customers c
       where c.id = a.customer_id and c.baki_balance > 0
     );

  select count(*) into v_count
  from public.alerts
  where tenant_id = v_tenant and resolved_at is null;

  return v_count;
end$$;

comment on function public.refresh_alerts is
  'Idempotently recomputes low-stock, expiry, dead-stock and overdue-Baki alerts.';

-- =============================================================================
-- 10. PROFILE BOOTSTRAP ON SIGNUP
-- -----------------------------------------------------------------------------
-- Creates the profile row from auth metadata so a fresh signup lands on
-- onboarding with an identity already attached.
-- =============================================================================
create or replace function app.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role, locale)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'phone',
    -- Role is intentionally NOT taken from user metadata (a client could forge
    -- it). Everyone starts as owner; super_admin is granted only by SQL/seed.
    'owner',
    coalesce(new.raw_user_meta_data ->> 'locale', 'bn')
  )
  on conflict (id) do nothing;

  return new;
end$$;

drop trigger if exists trg_auth_user_created on auth.users;
create trigger trg_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

-- =============================================================================
-- 11. FEATURE RESOLUTION
-- -----------------------------------------------------------------------------
-- Effective features = plan features + active add-on features, then per-tenant
-- flag overrides. During the free trial every feature is on.
-- =============================================================================
create or replace function public.tenant_features(p_tenant uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant   uuid := coalesce(p_tenant, app.current_tenant_id());
  v_tenant_row record;
  v_features jsonb := '{}'::jsonb;
  v_key      text;
  r          record;
  v_trialing boolean;
begin
  if v_tenant is null then
    return '{}'::jsonb;
  end if;

  select * into v_tenant_row from public.tenants where id = v_tenant;
  if v_tenant_row is null then
    return '{}'::jsonb;
  end if;

  v_trialing := v_tenant_row.subscription_status = 'trialing'
                and v_tenant_row.trial_ends_at > now();

  -- 1. Plan features
  for v_key in
    select jsonb_array_elements_text(coalesce(p.features, '[]'::jsonb))
    from public.plans p where p.id = v_tenant_row.plan_id
  loop
    v_features := v_features || jsonb_build_object(v_key, true);
  end loop;

  -- 2. The free trial unlocks every CORE feature across all plans, but NEVER a
  --    feature sold as a paid add-on. The Baki notification add-on is paid from
  --    day one, so it must not leak in through the trial just because the `max`
  --    plan happens to list it.
  if v_trialing then
    for v_key in
      select distinct pf.feature
      from public.plans p
      cross join lateral jsonb_array_elements_text(
        coalesce(p.features, '[]'::jsonb)
      ) as pf(feature)
      where p.is_active
        and pf.feature not in (
          select distinct af.feature
          from public.addons a
          cross join lateral jsonb_array_elements_text(
            coalesce(a.features, '[]'::jsonb)
          ) as af(feature)
          where a.is_active
        )
    loop
      v_features := v_features || jsonb_build_object(v_key, true);
    end loop;
  end if;

  -- 3. Active add-ons (these are paid from day one — never granted by trial)
  for r in
    select a.features
    from public.tenant_addons ta
    join public.addons a on a.id = ta.addon_id
    where ta.tenant_id = v_tenant
      and ta.status = 'active'
      and (ta.expires_at is null or ta.expires_at > now())
  loop
    for v_key in select jsonb_array_elements_text(coalesce(r.features, '[]'::jsonb))
    loop
      v_features := v_features || jsonb_build_object(v_key, true);
    end loop;
  end loop;

  -- 4. Per-tenant overrides win (Super Admin manual toggles)
  for r in
    select flag_key, enabled from public.tenant_feature_flags where tenant_id = v_tenant
  loop
    v_features := v_features || jsonb_build_object(r.flag_key, r.enabled);
  end loop;

  return v_features;
end$$;

create or replace function public.tenant_has_feature(
  p_flag   text,
  p_tenant uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((public.tenant_features(p_tenant) ->> p_flag)::boolean, false)
$$;

grant execute on function
  public.fefo_allocate(uuid, numeric, uuid),
  public.available_qty(uuid, uuid),
  public.menu_item_max_servings(uuid, uuid),
  public.refresh_alerts(uuid),
  public.baki_recalculate(uuid),
  public.post_purchase_invoice(uuid),
  public.tenant_features(uuid),
  public.tenant_has_feature(text, uuid)
to authenticated, service_role;
