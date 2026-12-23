-- ---------------------------------------------------------------------------
-- 0023 — the receipt a customer can open from a link
--
-- A WhatsApp message carrying forty cart lines is unreadable, so a long sale
-- sends a link instead. The person who opens it has no account and never will:
-- they are a customer who bought a bar of soap. So this is the one function in
-- the schema that answers an anonymous caller, and it is written to give away
-- exactly a receipt and not one field more.
--
-- Three rules it follows:
--
--   1. The sale id is the key. It is a v4 UUID, so it cannot be guessed or
--      counted up from another one, and the link is as private as the message
--      that carried it. Nothing else — invoice number, phone — would be.
--   2. It returns what the paper receipt shows, and nothing the shop would not
--      hand across the counter. Not `cogs_amount`, which is the shop's own
--      margin. Not the customer's name, id or phone: the buyer gave a number so
--      a receipt could reach them, and echoing it back on a public page would
--      turn that into a leak if the link is ever forwarded. Not the shelf
--      location, which is the shop's own geography.
--   3. It is read-only and takes no input but the id.
-- ---------------------------------------------------------------------------

create or replace function public.public_receipt(p_sale uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'sale', jsonb_build_object(
      'id', s.id,
      'invoice_no', s.invoice_no,
      'subtotal', s.subtotal,
      'discount', s.discount,
      'tax', s.tax,
      'total', s.total,
      'paid_amount', s.paid_amount,
      'due_amount', s.due_amount,
      'sale_type', s.sale_type,
      'payment_method', s.payment_method,
      'sold_at', s.sold_at,
      'items', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'product_name', si.product_name_snapshot,
          'batch_no', si.batch_no_snapshot,
          'exp_date', si.exp_date_snapshot,
          -- Deliberately null: which shelf it came off is the shop's business.
          'location', null,
          'unit_code', si.unit_code,
          'qty', si.qty,
          'unit_price', si.unit_price,
          'discount', si.discount,
          'line_total', si.line_total
        ) order by si.created_at), '[]'::jsonb)
        from public.sale_items si where si.sale_id = s.id
      )
    ),
    'shop', jsonb_build_object(
      'name', t.name,
      'phone', t.phone,
      'address', t.address
    ),
    'receipt', jsonb_build_object(
      'width', coalesce(st.receipt_width, '80mm'),
      'footer_en', coalesce(st.receipt_footer_en, ''),
      'footer_bn', coalesce(st.receipt_footer_bn, '')
    )
  )
  from public.sales s
  join public.tenants t on t.id = s.tenant_id
  left join public.tenant_settings st on st.tenant_id = s.tenant_id
  where s.id = p_sale
$$;

comment on function public.public_receipt(uuid) is
  'A single sale as a customer may see it, by its id. Security definer and '
  'callable anonymously: the id is the secret. Never returns cost, customer '
  'or stock-location fields.';

-- `anon` is the key a browser carries before anyone signs in, which is exactly
-- who opens one of these links.
grant execute on function public.public_receipt(uuid) to anon, authenticated;
