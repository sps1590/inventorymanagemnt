-- =============================================================================
-- InvoSmart :: 0022 :: Make a sale safe to send twice
-- -----------------------------------------------------------------------------
-- Selling is about to work offline: a sale made with no connection is held on
-- the device and sent when the line comes back. Anything held and retried can
-- be sent twice — the phone loses signal mid-request, the browser retries, the
-- shopkeeper reopens the app and the queue drains again.
--
-- Today `create_sale` would happily create a second sale, decrement stock a
-- second time and post a second Baki entry. For a shop that means charging a
-- customer twice and a stock count that no longer matches the shelf.
--
-- So the client generates a `client_ref` once, at the moment of sale, and sends
-- it with every attempt. The first attempt creates the sale; every later one
-- finds it and returns the SAME receipt. Idempotency belongs here rather than
-- in the client, because only the database can decide it atomically.
-- =============================================================================

alter table public.sales
  add column if not exists client_ref uuid;

comment on column public.sales.client_ref is
  'Identifier generated on the selling device, stable across retries. Lets an '
  'offline sale be re-sent safely: the second attempt returns the first sale '
  'instead of creating another.';

-- Unique per shop, not globally: two shops generating the same uuid is
-- impossible in practice, but scoping it to the tenant keeps the constraint
-- honest about what it protects.
create unique index if not exists sales_client_ref_unique_idx
  on public.sales (tenant_id, client_ref)
  where client_ref is not null;

-- ---------------------------------------------------------------------------
-- The receipt shape, extracted so the "already exists" path returns exactly
-- what the "just created" path returns. Duplicating this jsonb would guarantee
-- the two drift, and a replayed sale printing a different receipt from the
-- original is precisely the confusion this migration exists to prevent.
-- ---------------------------------------------------------------------------
create or replace function app.sale_receipt(p_sale uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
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
  )
  from public.sales s
  where s.id = p_sale
$$;

grant execute on function app.sale_receipt(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- create_sale, now idempotent.
-- ---------------------------------------------------------------------------
create or replace function public.create_sale(p_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tenant     uuid := app.current_tenant_id();
  v_sale_id    uuid;
  v_item       jsonb;
  v_items      jsonb := coalesce(p_payload -> 'items', '[]'::jsonb);
  v_client_ref uuid  := nullif(p_payload ->> 'client_ref', '')::uuid;
  v_existing   uuid;
begin
  if v_tenant is null then
    raise exception 'You are not attached to a shop' using errcode = 'insufficient_privilege';
  end if;

  -- Seen this one already? Hand back the original receipt and touch nothing.
  -- Checked BEFORE validating the cart, so a replay still succeeds even if the
  -- shop has since sold out of something on it — the sale already happened.
  if v_client_ref is not null then
    select id into v_existing
      from public.sales
     where tenant_id = v_tenant and client_ref = v_client_ref;

    if v_existing is not null then
      return app.sale_receipt(v_existing) || jsonb_build_object('replayed', true);
    end if;
  end if;

  if jsonb_array_length(v_items) = 0 then
    raise exception 'EMPTY_CART: a sale needs at least one line'
      using errcode = 'check_violation';
  end if;

  insert into public.sales (
    tenant_id, customer_id, customer_name_snapshot, customer_phone_snapshot,
    sale_type, channel, discount, tax, round_off, paid_amount,
    payment_method, status, note, sold_by, sold_at, client_ref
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
    -- An offline sale carries the moment it actually happened, not the moment
    -- it reached the server. A day's takings must land on the right day.
    coalesce((p_payload ->> 'sold_at')::timestamptz, now()),
    v_client_ref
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

  return app.sale_receipt(v_sale_id);
end$$;

comment on function public.create_sale is
  'Creates a POS sale and all its lines atomically. Any stock, FEFO, expiry or '
  'credit-limit violation rolls back the entire sale. Pass client_ref to make '
  'the call safe to retry: a repeat returns the original receipt with '
  '"replayed": true rather than selling twice.';
