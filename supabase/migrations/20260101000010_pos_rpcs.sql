-- =============================================================================
-- InvoSmart :: 0010 :: Transactional POS operations
-- -----------------------------------------------------------------------------
-- A sale is one business event and must be all-or-nothing. If the client
-- inserted the header and then each line separately, a mid-cart failure
-- (expired batch, FEFO violation, insufficient stock, credit limit) would leave
-- a half-written sale that had already deducted some stock.
--
-- A function call runs inside a single transaction, so any exception raised by
-- the stock or Baki triggers rolls the whole sale back. These are
-- SECURITY INVOKER: RLS still applies, so a cashier can only ever sell within
-- their own tenant.
-- =============================================================================

create or replace function public.create_sale(p_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tenant   uuid := app.current_tenant_id();
  v_sale_id  uuid;
  v_item     jsonb;
  v_items    jsonb := coalesce(p_payload -> 'items', '[]'::jsonb);
  v_result   jsonb;
begin
  if v_tenant is null then
    raise exception 'You are not attached to a shop' using errcode = 'insufficient_privilege';
  end if;

  if jsonb_array_length(v_items) = 0 then
    raise exception 'EMPTY_CART: a sale needs at least one line'
      using errcode = 'check_violation';
  end if;

  insert into public.sales (
    tenant_id, customer_id, customer_name_snapshot, customer_phone_snapshot,
    sale_type, channel, discount, tax, round_off, paid_amount,
    payment_method, status, note, sold_by, sold_at
  ) values (
    v_tenant,
    nullif(p_payload ->> 'customer_id', '')::uuid,
    nullif(p_payload ->> 'customer_name', ''),
    nullif(p_payload ->> 'customer_phone', ''),
    coalesce((p_payload ->> 'sale_type')::public.sale_type, 'cash'),
    coalesce((p_payload ->> 'channel')::public.sale_channel, 'pos'),
    coalesce((p_payload ->> 'discount')::numeric, 0),
    coalesce((p_payload ->> 'tax')::numeric, 0),
    coalesce((p_payload ->> 'round_off')::numeric, 0),
    coalesce((p_payload ->> 'paid_amount')::numeric, 0),
    coalesce((p_payload ->> 'payment_method')::public.payment_method, 'cash'),
    'completed',
    nullif(p_payload ->> 'note', ''),
    auth.uid(),
    coalesce((p_payload ->> 'sold_at')::timestamptz, now())
  )
  returning id into v_sale_id;

  -- Each insert fires app.sale_item_apply_stock: FEFO selection, expiry block,
  -- stock decrement and the movement row all happen here.
  for v_item in select value from jsonb_array_elements(v_items)
  loop
    insert into public.sale_items (
      tenant_id, sale_id, product_id, batch_id, qty, unit_price, discount, tax_rate
    ) values (
      v_tenant,
      v_sale_id,
      (v_item ->> 'product_id')::uuid,
      nullif(v_item ->> 'batch_id', '')::uuid,
      (v_item ->> 'qty')::numeric,
      coalesce((v_item ->> 'unit_price')::numeric, 0),
      coalesce((v_item ->> 'discount')::numeric, 0),
      coalesce((v_item ->> 'tax_rate')::numeric, 0)
    );
  end loop;

  select jsonb_build_object(
    'id', s.id,
    'invoice_no', s.invoice_no,
    'subtotal', s.subtotal,
    'discount', s.discount,
    'tax', s.tax,
    'total', s.total,
    'paid_amount', s.paid_amount,
    'due_amount', s.due_amount,
    'cogs_amount', s.cogs_amount,
    'sale_type', s.sale_type,
    'payment_method', s.payment_method,
    'customer_id', s.customer_id,
    'sold_at', s.sold_at,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'product_name', si.product_name_snapshot,
        'batch_no', si.batch_no_snapshot,
        'exp_date', si.exp_date_snapshot,
        'location', si.location_path_snapshot,
        'unit_code', si.unit_code,
        'qty', si.qty,
        'unit_price', si.unit_price,
        'discount', si.discount,
        'line_total', si.line_total
      ) order by si.created_at), '[]'::jsonb)
      from public.sale_items si where si.sale_id = s.id
    )
  ) into v_result
  from public.sales s where s.id = v_sale_id;

  return v_result;
end$$;

comment on function public.create_sale is
  'Creates a POS sale and all its lines atomically. Any stock, FEFO, expiry or '
  'credit-limit violation rolls back the entire sale.';

-- =============================================================================
-- Record a Baki payment (Joma)
-- -----------------------------------------------------------------------------
-- Thin wrapper so the client cannot accidentally post a positive amount (which
-- would ADD to the customer's debt instead of reducing it).
-- =============================================================================
create or replace function public.record_baki_payment(
  p_customer  uuid,
  p_amount    numeric,
  p_method    public.payment_method default 'cash',
  p_reference text default null,
  p_note      text default null,
  p_occurred  timestamptz default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tenant  uuid := app.current_tenant_id();
  v_balance numeric;
  v_txn     uuid;
begin
  if v_tenant is null then
    raise exception 'You are not attached to a shop' using errcode = 'insufficient_privilege';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'A payment amount must be greater than zero'
      using errcode = 'check_violation';
  end if;

  select baki_balance into v_balance
  from public.customers
  where id = p_customer and tenant_id = v_tenant;

  if v_balance is null then
    raise exception 'Customer not found in this shop' using errcode = 'no_data_found';
  end if;

  if p_amount > v_balance then
    raise exception
      'OVERPAYMENT: the payment (%) is more than the outstanding Baki (%)',
      p_amount, v_balance
      using errcode = 'check_violation';
  end if;

  insert into public.baki_transactions (
    tenant_id, customer_id, txn_type, amount, payment_method,
    reference, note, occurred_at, created_by
  ) values (
    v_tenant, p_customer, 'payment', -p_amount, p_method,
    nullif(p_reference, ''), nullif(p_note, ''),
    coalesce(p_occurred, now()), auth.uid()
  )
  returning id into v_txn;

  select baki_balance into v_balance from public.customers where id = p_customer;

  return jsonb_build_object(
    'transaction_id', v_txn,
    'amount', p_amount,
    'balance_after', v_balance
  );
end$$;

-- =============================================================================
-- Bill a restaurant order: converts an open KOT into a POS sale
-- =============================================================================
create or replace function public.bill_restaurant_order(
  p_order          uuid,
  p_paid_amount    numeric default 0,
  p_payment_method public.payment_method default 'cash',
  p_customer       uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tenant uuid := app.current_tenant_id();
  v_order  record;
  v_items  jsonb;
  v_sale   jsonb;
begin
  select * into v_order
  from public.restaurant_orders
  where id = p_order and tenant_id = v_tenant;

  if v_order is null then
    raise exception 'Order not found' using errcode = 'no_data_found';
  end if;
  if v_order.status = 'billed' then
    raise exception 'Order % has already been billed', v_order.order_no
      using errcode = 'check_violation';
  end if;

  -- Serve anything still outstanding, which consumes the recipe ingredients.
  update public.restaurant_order_items
     set status = 'served'
   where order_id = p_order and status not in ('served', 'void');

  select jsonb_agg(jsonb_build_object(
    'product_id', i.product_id,
    'qty', i.qty,
    'unit_price', i.unit_price,
    'discount', i.discount
  ))
  into v_items
  from public.restaurant_order_items i
  where i.order_id = p_order and i.status <> 'void';

  v_sale := public.create_sale(jsonb_build_object(
    'customer_id', coalesce(p_customer, v_order.customer_id),
    'customer_name', v_order.guest_name,
    'customer_phone', v_order.guest_phone,
    'sale_type', case
      when coalesce(p_customer, v_order.customer_id) is not null
           and p_paid_amount < v_order.total then 'credit' else 'cash' end,
    'channel', 'restaurant',
    'discount', v_order.discount,
    'tax', v_order.service_charge,
    'paid_amount', p_paid_amount,
    'payment_method', p_payment_method,
    'note', 'Order ' || v_order.order_no,
    'items', coalesce(v_items, '[]'::jsonb)
  ));

  update public.restaurant_orders
     set status = 'billed',
         sale_id = (v_sale ->> 'id')::uuid,
         closed_at = now()
   where id = p_order;

  if v_order.table_id is not null then
    update public.restaurant_tables set status = 'free' where id = v_order.table_id;
  end if;

  return v_sale;
end$$;

-- =============================================================================
-- Void a sale (reverses stock and Baki via the 0006 triggers)
-- =============================================================================
create or replace function public.void_sale(p_sale uuid, p_reason text default null)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.sales
     set status = 'void',
         voided_at = now(),
         voided_by = auth.uid(),
         void_reason = nullif(p_reason, '')
   where id = p_sale
     and tenant_id = app.current_tenant_id()
     and status <> 'void';

  if not found then
    raise exception 'Sale not found, or it is already void' using errcode = 'no_data_found';
  end if;
end$$;

-- =============================================================================
-- Commit a reviewed OCR invoice: map lines, then post to stock
-- -----------------------------------------------------------------------------
-- `p_lines` carries the user's gap-filled values from the review grid, so the
-- amber fields they completed are what actually lands in stock_batches.
-- =============================================================================
create or replace function public.commit_purchase_invoice(
  p_invoice uuid,
  p_lines   jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tenant uuid := app.current_tenant_id();
  v_line   jsonb;
  v_count  integer;
  v_inv    record;
begin
  select * into v_inv
  from public.purchase_invoices where id = p_invoice and tenant_id = v_tenant;

  if v_inv is null then
    raise exception 'Invoice not found' using errcode = 'no_data_found';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines)
  loop
    update public.purchase_invoice_items
       set product_id  = coalesce(nullif(v_line ->> 'product_id', '')::uuid, product_id),
           qty         = coalesce((v_line ->> 'qty')::numeric, qty),
           free_qty    = coalesce((v_line ->> 'free_qty')::numeric, free_qty),
           unit_cost   = coalesce((v_line ->> 'unit_cost')::numeric, unit_cost),
           sell_price  = coalesce((v_line ->> 'sell_price')::numeric, sell_price),
           mrp         = coalesce((v_line ->> 'mrp')::numeric, mrp),
           batch_no    = coalesce(nullif(v_line ->> 'batch_no', ''), batch_no),
           lot_no      = coalesce(nullif(v_line ->> 'lot_no', ''), lot_no),
           mfg_date    = coalesce((v_line ->> 'mfg_date')::date, mfg_date),
           exp_date    = coalesce((v_line ->> 'exp_date')::date, exp_date),
           location_id = coalesce(nullif(v_line ->> 'location_id', '')::uuid, location_id),
           line_total  = coalesce((v_line ->> 'line_total')::numeric, line_total),
           missing_fields = '{}'
     where id = (v_line ->> 'id')::uuid
       and invoice_id = p_invoice;
  end loop;

  -- Keep the header total in step with the reviewed lines.
  update public.purchase_invoices pi
     set subtotal = agg.subtotal,
         total = round(agg.subtotal - pi.discount + pi.tax + pi.other_charges, 2)
  from (
    select coalesce(sum(line_total), 0) as subtotal
    from public.purchase_invoice_items where invoice_id = p_invoice
  ) agg
  where pi.id = p_invoice;

  v_count := public.post_purchase_invoice(p_invoice);
  perform public.refresh_alerts(v_tenant);

  return jsonb_build_object('invoice_id', p_invoice, 'batches_created', v_count);
end$$;

grant execute on function
  public.create_sale(jsonb),
  public.record_baki_payment(uuid, numeric, public.payment_method, text, text, timestamptz),
  public.bill_restaurant_order(uuid, numeric, public.payment_method, uuid),
  public.void_sale(uuid, text),
  public.commit_purchase_invoice(uuid, jsonb)
to authenticated, service_role;
