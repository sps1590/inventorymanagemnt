-- =============================================================================
-- InvoSmart :: 0008 :: Reporting views + super-admin metrics
-- -----------------------------------------------------------------------------
-- All views are declared with security_invoker = true so the querying user's
-- RLS applies. A view without it would run as its owner and leak across
-- tenants — this is the single most important line in this file.
-- =============================================================================

-- =============================================================================
-- PRODUCT STOCK OVERVIEW
-- =============================================================================
create or replace view public.v_product_stock
with (security_invoker = true) as
select
  p.id                     as product_id,
  p.tenant_id,
  p.sku,
  p.name,
  p.name_bn,
  p.generic_name,
  p.brand,
  p.unit_code,
  p.pack_size,
  p.product_kind,
  p.category_id,
  c.name                   as category_name,
  p.reorder_level,
  p.reorder_qty,
  p.default_cost_price,
  p.default_sell_price,
  p.is_active,
  p.is_batch_tracked,
  p.is_expiry_tracked,
  coalesce(sum(b.qty_available), 0) as qty_total,
  coalesce(sum(
    case when b.exp_date is null or b.exp_date >= current_date
         then b.qty_available else 0 end
  ), 0) as qty_sellable,
  coalesce(sum(
    case when b.exp_date is not null and b.exp_date < current_date
         then b.qty_available else 0 end
  ), 0) as qty_expired,
  coalesce(sum(b.qty_available * b.cost_price), 0) as stock_value_cost,
  coalesce(sum(b.qty_available * coalesce(nullif(b.sell_price, 0), p.default_sell_price)), 0)
    as stock_value_retail,
  min(b.exp_date) filter (
    where b.qty_available > 0 and b.exp_date >= current_date
  ) as nearest_exp_date,
  count(b.id) filter (where b.qty_available > 0) as active_batches,
  -- Shelf location of the batch a POS sale would actually pull from (FEFO)
  (
    select l.full_path
    from public.stock_batches fb
    left join public.locations l on l.id = fb.location_id
    where fb.product_id = p.id
      and fb.qty_available > 0
      and fb.is_active
      and (fb.exp_date is null or fb.exp_date >= current_date)
    order by fb.exp_date asc nulls last, fb.received_at asc
    limit 1
  ) as pick_location,
  case
    when coalesce(sum(
      case when b.exp_date is null or b.exp_date >= current_date
           then b.qty_available else 0 end), 0) <= 0 then 'out_of_stock'
    when coalesce(sum(
      case when b.exp_date is null or b.exp_date >= current_date
           then b.qty_available else 0 end), 0) <= p.reorder_level then 'low'
    else 'ok'
  end as stock_status
from public.products p
left join public.categories c on c.id = p.category_id
left join public.stock_batches b
       on b.product_id = p.id and b.is_active
group by p.id, c.name;

comment on view public.v_product_stock is
  'Per-product live stock, value, nearest expiry and the FEFO pick location.';

-- =============================================================================
-- EXPIRY DASHBOARD (90 / 60 / 30 / expired colour buckets)
-- =============================================================================
create or replace view public.v_expiry_watch
with (security_invoker = true) as
select
  b.id as batch_id,
  b.tenant_id,
  b.product_id,
  p.name as product_name,
  p.generic_name,
  p.unit_code,
  b.batch_no,
  b.lot_no,
  b.mfg_date,
  b.exp_date,
  b.qty_available,
  b.cost_price,
  b.sell_price,
  round(b.qty_available * b.cost_price, 2) as value_at_cost,
  l.full_path as location_path,
  v.company_name as vendor_name,
  (b.exp_date - current_date) as days_left,
  case
    when b.exp_date < current_date                then 'expired'
    when b.exp_date <= current_date + 30          then 'critical_30'
    when b.exp_date <= current_date + 60          then 'warning_60'
    when b.exp_date <= current_date + 90          then 'notice_90'
    else 'ok'
  end as expiry_bucket,
  -- Matches the UI palette: Rose / Amber / Yellow
  case
    when b.exp_date < current_date       then 'rose'
    when b.exp_date <= current_date + 30 then 'rose'
    when b.exp_date <= current_date + 60 then 'amber'
    when b.exp_date <= current_date + 90 then 'yellow'
    else 'emerald'
  end as color_code
from public.stock_batches b
join public.products p on p.id = b.product_id
left join public.locations l on l.id = b.location_id
left join public.vendors v on v.id = b.vendor_id
where b.is_active
  and b.qty_available > 0
  and b.exp_date is not null;

-- =============================================================================
-- REORDER / TO-BUY LIST
-- =============================================================================
create or replace view public.v_reorder_list
with (security_invoker = true) as
select
  s.tenant_id,
  s.product_id,
  s.sku,
  s.name,
  s.name_bn,
  s.generic_name,
  s.unit_code,
  s.pack_size,
  s.qty_sellable,
  s.reorder_level,
  greatest(
    coalesce(nullif(s.reorder_qty, 0), s.reorder_level * 2) - s.qty_sellable, 0
  ) as suggest_qty,
  s.default_cost_price,
  round(greatest(
    coalesce(nullif(s.reorder_qty, 0), s.reorder_level * 2) - s.qty_sellable, 0
  ) * s.default_cost_price, 2) as est_cost,
  s.stock_status,
  -- Last vendor who supplied it, so the To-Buy list can group by supplier
  (
    select v.company_name
    from public.stock_batches b
    join public.vendors v on v.id = b.vendor_id
    where b.product_id = s.product_id
    order by b.received_at desc
    limit 1
  ) as last_vendor,
  (
    select max(b.received_at) from public.stock_batches b
    where b.product_id = s.product_id
  ) as last_purchased_at
from public.v_product_stock s
where s.is_active
  and s.product_kind <> 'menu_item'
  and s.qty_sellable <= s.reorder_level;

-- =============================================================================
-- DEAD STOCK
-- =============================================================================
-- Dead stock = on hand, unsold for 90 days, AND held for at least that long.
-- The holding test matters: without it every fresh delivery would appear here
-- the day it arrived, which is the opposite of idle capital.
create or replace view public.v_dead_stock
with (security_invoker = true) as
select
  s.tenant_id,
  s.product_id,
  s.sku,
  s.name,
  s.unit_code,
  s.qty_sellable,
  s.stock_value_cost as capital_tied,
  ls.last_sold_at,
  st.oldest_received_at,
  extract(day from now() - st.oldest_received_at)::int as stock_age_days,
  coalesce(
    extract(day from now() - ls.last_sold_at)::int,
    extract(day from now() - st.oldest_received_at)::int,
    999
  ) as days_idle,
  ls.sold_qty_90d
from public.v_product_stock s
left join (
  select si.product_id,
         max(sa.sold_at) as last_sold_at,
         sum(case when sa.sold_at > now() - interval '90 days' then si.qty else 0 end)
           as sold_qty_90d
  from public.sale_items si
  join public.sales sa on sa.id = si.sale_id and sa.status = 'completed'
  group by si.product_id
) ls on ls.product_id = s.product_id
left join (
  select b.product_id, min(b.received_at) as oldest_received_at
  from public.stock_batches b
  where b.is_active and b.qty_available > 0
  group by b.product_id
) st on st.product_id = s.product_id
where s.qty_sellable > 0
  and s.product_kind <> 'menu_item'
  and coalesce(ls.sold_qty_90d, 0) = 0
  and st.oldest_received_at < now() - interval '90 days';

-- =============================================================================
-- BAKI (CREDIT) AGEING — the receivables report
-- -----------------------------------------------------------------------------
-- Ages each outstanding credit sale by its own date rather than ageing the whole
-- customer balance, so a customer who part-pays shows correctly in each bucket.
-- =============================================================================
-- Payments retire the OLDEST dues first (FIFO), so each bucket holds only the
-- still-unpaid remainder of the dues that fall in it. This is what makes the
-- buckets add up to customers.baki_balance; ageing the gross dues instead would
-- over-report every customer who has ever part-paid.
create or replace view public.v_baki_aging
with (security_invoker = true) as
with dues as (
  select
    t.tenant_id,
    t.customer_id,
    t.occurred_at,
    t.amount,
    -- Cumulative dues up to and including this row.
    sum(t.amount) over (
      partition by t.customer_id
      order by t.occurred_at, t.created_at
      rows between unbounded preceding and current row
    ) as cum_due
  from public.baki_transactions t
  where t.amount > 0
),
paid as (
  select t.customer_id, coalesce(sum(-t.amount), 0) as total_paid
  from public.baki_transactions t
  where t.amount < 0
  group by t.customer_id
),
allocated as (
  select
    d.tenant_id,
    d.customer_id,
    d.occurred_at,
    -- Unpaid remainder of THIS due after FIFO payment allocation.
    greatest(least(d.amount, d.cum_due - coalesce(p.total_paid, 0)), 0) as unpaid
  from dues d
  left join paid p on p.customer_id = d.customer_id
)
select
  c.tenant_id,
  c.id as customer_id,
  c.name as customer_name,
  c.name_bn as customer_name_bn,
  c.phone,
  c.baki_balance as total_due,
  c.credit_limit,
  c.last_payment_at,
  c.last_sale_at,
  coalesce(sum(case
    when current_date - a.occurred_at::date between 0 and 30 then a.unpaid else 0 end), 0)
    as bucket_0_30,
  coalesce(sum(case
    when current_date - a.occurred_at::date between 31 and 60 then a.unpaid else 0 end), 0)
    as bucket_31_60,
  coalesce(sum(case
    when current_date - a.occurred_at::date between 61 and 90 then a.unpaid else 0 end), 0)
    as bucket_61_90,
  coalesce(sum(case
    when current_date - a.occurred_at::date > 90 then a.unpaid else 0 end), 0)
    as bucket_90_plus,
  -- Age of the oldest due that is still (partly) unpaid.
  max(case when a.unpaid > 0 then current_date - a.occurred_at::date end) as oldest_due_days,
  extract(day from now() - coalesce(c.last_payment_at, c.created_at))::int
    as days_since_payment
from public.customers c
left join allocated a on a.customer_id = c.id
where c.baki_balance > 0
group by c.id;

comment on view public.v_baki_aging is
  'Customer-wise Baki ageing: 0-30 / 31-60 / 61-90 / 90+ day buckets.';

-- =============================================================================
-- DAILY BAKI COLLECTION LOG
-- =============================================================================
create or replace view public.v_baki_collection_daily
with (security_invoker = true) as
select
  t.tenant_id,
  date_trunc('day', t.occurred_at)::date as collection_date,
  count(*) filter (where t.txn_type = 'payment')               as payment_count,
  coalesce(sum(-t.amount) filter (where t.txn_type = 'payment'), 0) as collected,
  coalesce(sum(t.amount) filter (where t.txn_type = 'credit_sale'), 0) as new_credit,
  count(distinct t.customer_id) filter (where t.txn_type = 'payment') as paying_customers
from public.baki_transactions t
group by t.tenant_id, date_trunc('day', t.occurred_at);

-- =============================================================================
-- SALES SUMMARY (daily)
-- =============================================================================
create or replace view public.v_sales_daily
with (security_invoker = true) as
select
  s.tenant_id,
  date_trunc('day', s.sold_at)::date as sale_date,
  count(*)                                      as invoice_count,
  coalesce(sum(s.total), 0)                     as gross_sales,
  coalesce(sum(s.discount), 0)                  as total_discount,
  coalesce(sum(s.cogs_amount), 0)               as cogs,
  coalesce(sum(s.total - s.cogs_amount), 0)     as gross_profit,
  coalesce(sum(s.paid_amount), 0)               as cash_collected,
  coalesce(sum(s.total - s.paid_amount), 0)     as credit_given,
  coalesce(sum(s.total) filter (where s.sale_type = 'cash'), 0)   as cash_sales,
  coalesce(sum(s.total) filter (where s.sale_type <> 'cash'), 0)  as credit_sales,
  count(*) filter (where s.customer_id is null) as guest_invoices,
  coalesce(avg(s.total), 0)                     as avg_basket
from public.sales s
where s.status = 'completed'
group by s.tenant_id, date_trunc('day', s.sold_at);

-- =============================================================================
-- PROFIT & LOSS
-- -----------------------------------------------------------------------------
-- Revenue - COGS = Gross Profit. Operating expenses are not modelled as a
-- separate ledger in v1, so Net Profit here equals Gross Profit minus discount.
-- =============================================================================
create or replace view public.v_pnl_monthly
with (security_invoker = true) as
select
  s.tenant_id,
  date_trunc('month', s.sold_at)::date as period,
  coalesce(sum(s.subtotal), 0)                as revenue_gross,
  coalesce(sum(s.discount), 0)                as discounts,
  coalesce(sum(s.total), 0)                   as revenue_net,
  coalesce(sum(s.cogs_amount), 0)             as cogs,
  coalesce(sum(s.total - s.cogs_amount), 0)   as gross_profit,
  case
    when coalesce(sum(s.total), 0) = 0 then 0
    else round(
      coalesce(sum(s.total - s.cogs_amount), 0) / sum(s.total) * 100, 2)
  end                                         as gross_margin_pct,
  count(*)                                    as invoice_count,
  coalesce(sum(s.total - s.paid_amount), 0)   as credit_extended
from public.sales s
where s.status = 'completed'
group by s.tenant_id, date_trunc('month', s.sold_at);

-- =============================================================================
-- TOP PRODUCTS
-- =============================================================================
create or replace view public.v_top_products
with (security_invoker = true) as
select
  si.tenant_id,
  si.product_id,
  p.name as product_name,
  p.sku,
  p.unit_code,
  sum(si.qty)                               as qty_sold,
  sum(si.line_total)                        as revenue,
  sum(si.qty * si.unit_cost)                as cost,
  sum(si.line_total - si.qty * si.unit_cost) as profit,
  count(distinct si.sale_id)                as times_sold,
  max(s.sold_at)                            as last_sold_at
from public.sale_items si
join public.sales s on s.id = si.sale_id and s.status = 'completed'
join public.products p on p.id = si.product_id
group by si.tenant_id, si.product_id, p.name, p.sku, p.unit_code;

-- =============================================================================
-- PURCHASE SUMMARY
-- =============================================================================
create or replace view public.v_purchase_summary
with (security_invoker = true) as
select
  pi.tenant_id,
  date_trunc('month', pi.invoice_date)::date as period,
  pi.vendor_id,
  v.company_name as vendor_name,
  count(*)                       as invoice_count,
  coalesce(sum(pi.total), 0)     as purchased,
  coalesce(sum(pi.paid_amount), 0) as paid,
  coalesce(sum(pi.total - pi.paid_amount), 0) as due
from public.purchase_invoices pi
join public.vendors v on v.id = pi.vendor_id
where pi.status = 'posted'
group by pi.tenant_id, date_trunc('month', pi.invoice_date), pi.vendor_id, v.company_name;

-- =============================================================================
-- MENU AVAILABILITY (restaurant Inventory-Linked Ordering)
-- =============================================================================
create or replace view public.v_menu_availability
with (security_invoker = true) as
select
  p.tenant_id,
  p.id as product_id,
  p.name,
  p.name_bn,
  p.default_sell_price as price,
  p.category_id,
  c.name as category_name,
  p.image_url,
  p.menu_available as manually_available,
  r.id as recipe_id,
  public.menu_item_max_servings(p.id, p.tenant_id) as max_servings,
  (
    p.menu_available
    and public.menu_item_max_servings(p.id, p.tenant_id) > 0
  ) as is_orderable,
  -- Which ingredient is the bottleneck, for the "why is this off?" tooltip
  (
    select ip.name
    from public.recipe_ingredients ri
    join public.products ip on ip.id = ri.ingredient_product_id
    where ri.recipe_id = r.id and not ri.is_optional
    order by public.available_qty(ri.ingredient_product_id, p.tenant_id) / nullif(ri.qty, 0) asc
    limit 1
  ) as limiting_ingredient
from public.products p
left join public.categories c on c.id = p.category_id
left join public.recipes r on r.menu_product_id = p.id and r.is_active
where p.product_kind = 'menu_item' and p.is_active;

-- =============================================================================
-- DASHBOARD ROLL-UP (single round-trip for the executive dashboard)
-- =============================================================================
create or replace function public.dashboard_summary(p_tenant uuid default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_tenant uuid := coalesce(p_tenant, app.current_tenant_id());
  v_result jsonb;
begin
  if v_tenant is null then
    return '{}'::jsonb;
  end if;

  select jsonb_build_object(
    'inventory', (
      select jsonb_build_object(
        'total_skus', count(*),
        'stock_value_cost', coalesce(sum(stock_value_cost), 0),
        'stock_value_retail', coalesce(sum(stock_value_retail), 0),
        'low_stock_count', count(*) filter (where stock_status = 'low'),
        'out_of_stock_count', count(*) filter (where stock_status = 'out_of_stock'),
        'expired_qty', coalesce(sum(qty_expired), 0)
      )
      from public.v_product_stock where tenant_id = v_tenant and is_active
    ),
    'expiry', (
      select jsonb_build_object(
        'expired', count(*) filter (where expiry_bucket = 'expired'),
        'days_30', count(*) filter (where expiry_bucket = 'critical_30'),
        'days_60', count(*) filter (where expiry_bucket = 'warning_60'),
        'days_90', count(*) filter (where expiry_bucket = 'notice_90'),
        'value_at_risk', coalesce(sum(value_at_cost) filter (
          where expiry_bucket in ('expired', 'critical_30')), 0)
      )
      from public.v_expiry_watch where tenant_id = v_tenant
    ),
    'today', (
      select jsonb_build_object(
        'invoice_count', coalesce(invoice_count, 0),
        'gross_sales', coalesce(gross_sales, 0),
        'gross_profit', coalesce(gross_profit, 0),
        'cash_collected', coalesce(cash_collected, 0),
        'credit_given', coalesce(credit_given, 0),
        'avg_basket', coalesce(avg_basket, 0)
      )
      from public.v_sales_daily
      where tenant_id = v_tenant and sale_date = current_date
    ),
    'month', (
      select jsonb_build_object(
        'revenue_net', coalesce(revenue_net, 0),
        'cogs', coalesce(cogs, 0),
        'gross_profit', coalesce(gross_profit, 0),
        'gross_margin_pct', coalesce(gross_margin_pct, 0),
        'invoice_count', coalesce(invoice_count, 0)
      )
      from public.v_pnl_monthly
      where tenant_id = v_tenant and period = date_trunc('month', current_date)::date
    ),
    'baki', (
      select jsonb_build_object(
        'total_receivable', coalesce(sum(total_due), 0),
        'customer_count', count(*),
        'bucket_0_30', coalesce(sum(bucket_0_30), 0),
        'bucket_31_60', coalesce(sum(bucket_31_60), 0),
        'bucket_61_90', coalesce(sum(bucket_61_90), 0),
        'bucket_90_plus', coalesce(sum(bucket_90_plus), 0),
        'overdue_count', count(*) filter (where days_since_payment > 30)
      )
      from public.v_baki_aging where tenant_id = v_tenant
    ),
    'baki_today', (
      select jsonb_build_object(
        'collected', coalesce(collected, 0),
        'new_credit', coalesce(new_credit, 0),
        'payment_count', coalesce(payment_count, 0)
      )
      from public.v_baki_collection_daily
      where tenant_id = v_tenant and collection_date = current_date
    ),
    'alerts', (
      select jsonb_build_object(
        'total', count(*),
        'critical', count(*) filter (where severity = 'critical'),
        'warning', count(*) filter (where severity = 'warning'),
        'unread', count(*) filter (where not is_read)
      )
      from public.alerts where tenant_id = v_tenant and resolved_at is null
    ),
    'vendors', (
      select jsonb_build_object(
        'total_due', coalesce(sum(current_due), 0),
        'vendor_count', count(*) filter (where current_due > 0)
      )
      from public.vendors where tenant_id = v_tenant and is_active
    )
  ) into v_result;

  return v_result;
end$$;

-- =============================================================================
-- SUPER ADMIN PLATFORM METRICS
-- -----------------------------------------------------------------------------
-- SECURITY DEFINER with an explicit is_super_admin() guard: this is the one
-- place that is allowed to read across every tenant.
-- =============================================================================
create or replace function public.platform_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not app.is_super_admin() then
    raise exception 'Platform metrics are restricted to the platform administrator'
      using errcode = 'insufficient_privilege';
  end if;

  select jsonb_build_object(
    'tenants', (
      select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where is_active),
        'trialing', count(*) filter (where subscription_status = 'trialing'),
        'paid', count(*) filter (where subscription_status = 'active'),
        'demo', count(*) filter (where is_demo),
        'by_type', jsonb_build_object(
          'grocery', count(*) filter (where business_type = 'grocery'),
          'pharmacy', count(*) filter (where business_type = 'pharmacy'),
          'restaurant', count(*) filter (where business_type = 'restaurant')
        ),
        'trial_expiring_7d', count(*) filter (
          where subscription_status = 'trialing'
            and trial_ends_at between now() and now() + interval '7 days')
      ) from public.tenants
    ),
    'users', (
      select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where is_active),
        'active_7d', count(*) filter (where last_login_at > now() - interval '7 days')
      ) from public.profiles
    ),
    'gmv', (
      select jsonb_build_object(
        'all_time', coalesce(sum(total), 0),
        'this_month', coalesce(sum(total) filter (
          where sold_at >= date_trunc('month', now())), 0),
        'today', coalesce(sum(total) filter (
          where sold_at >= date_trunc('day', now())), 0),
        'invoice_count', count(*)
      ) from public.sales where status = 'completed'
    ),
    'baki', (
      select jsonb_build_object(
        'outstanding', coalesce(sum(baki_balance), 0),
        'customers_with_due', count(*) filter (where baki_balance > 0),
        'total_customers', count(*)
      ) from public.customers
    ),
    'baki_volume', (
      select jsonb_build_object(
        'credit_issued', coalesce(sum(amount) filter (where amount > 0), 0),
        'collected', coalesce(sum(-amount) filter (where amount < 0), 0),
        'txn_count', count(*)
      ) from public.baki_transactions
    ),
    'addons', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'code', a.code,
        'name', a.name_en,
        'price_bdt', a.price_bdt,
        'pending', (select count(*) from public.tenant_addons ta
                    where ta.addon_id = a.id and ta.status = 'pending'),
        'active', (select count(*) from public.tenant_addons ta
                   where ta.addon_id = a.id and ta.status = 'active'),
        'mrr_bdt', (select coalesce(sum(coalesce(ta.price_override_bdt, a.price_bdt)), 0)
                    from public.tenant_addons ta
                    where ta.addon_id = a.id and ta.status = 'active')
      )), '[]'::jsonb) from public.addons a
    ),
    'plans', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'code', p.code,
        'name', p.name_en,
        'price_bdt', p.price_bdt,
        'is_public', p.is_public,
        'is_active', p.is_active,
        'tenant_count', (select count(*) from public.tenants t where t.plan_id = p.id)
      ) order by p.sort_order), '[]'::jsonb) from public.plans p
    ),
    'notifications', (
      select jsonb_build_object(
        'sent', count(*) filter (where status = 'sent'),
        'preview_only', count(*) filter (where status = 'preview'),
        'blocked_unpaid', count(*) filter (where status = 'blocked_unpaid'),
        'failed', count(*) filter (where status = 'failed')
      ) from public.baki_reminders
    ),
    'ocr', (
      select jsonb_build_object(
        'total', count(*),
        'parsed', count(*) filter (where status in ('parsed', 'committed')),
        'failed', count(*) filter (where status = 'failed')
      ) from public.ocr_documents
    )
  ) into v_result;

  return v_result;
end$$;

-- Per-tenant rows for the Super Admin tenant table.
create or replace function public.platform_tenants()
returns table (
  id uuid,
  name text,
  slug text,
  business_type public.business_type,
  subscription_status public.subscription_status,
  plan_code text,
  plan_name text,
  trial_ends_at timestamptz,
  is_demo boolean,
  is_active boolean,
  owner_email text,
  user_count bigint,
  product_count bigint,
  sales_total numeric,
  sales_count bigint,
  baki_outstanding numeric,
  addon_status text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_super_admin() then
    raise exception 'Restricted to the platform administrator'
      using errcode = 'insufficient_privilege';
  end if;

  return query
  select
    t.id, t.name, t.slug, t.business_type, t.subscription_status,
    pl.code, pl.name_en, t.trial_ends_at, t.is_demo, t.is_active,
    (select pr.email from public.profiles pr
     where pr.tenant_id = t.id and pr.role = 'owner'
     order by pr.created_at limit 1),
    (select count(*) from public.profiles pr where pr.tenant_id = t.id),
    (select count(*) from public.products p where p.tenant_id = t.id),
    (select coalesce(sum(s.total), 0) from public.sales s
     where s.tenant_id = t.id and s.status = 'completed'),
    (select count(*) from public.sales s
     where s.tenant_id = t.id and s.status = 'completed'),
    (select coalesce(sum(c.baki_balance), 0) from public.customers c
     where c.tenant_id = t.id),
    (select ta.status::text from public.tenant_addons ta
     join public.addons a on a.id = ta.addon_id
     where ta.tenant_id = t.id and a.code = 'baki_notifications' limit 1),
    t.created_at
  from public.tenants t
  left join public.plans pl on pl.id = t.plan_id
  order by t.created_at desc;
end$$;

-- RLS isolation self-test, surfaced in the QA Test Panel.
create or replace function public.rls_isolation_report()
returns table (
  table_name    text,
  rls_enabled   boolean,
  rls_forced    boolean,
  policy_count  bigint,
  has_tenant_col boolean,
  verdict       text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_super_admin() then
    raise exception 'Restricted to the platform administrator'
      using errcode = 'insufficient_privilege';
  end if;

  return query
  select
    c.relname::text,
    c.relrowsecurity,
    c.relforcerowsecurity,
    (select count(*) from pg_policy p where p.polrelid = c.oid),
    exists (
      select 1 from pg_attribute a
      where a.attrelid = c.oid and a.attname = 'tenant_id' and a.attnum > 0
        and not a.attisdropped
    ),
    case
      when not c.relrowsecurity then 'FAIL: RLS disabled'
      when (select count(*) from pg_policy p where p.polrelid = c.oid) = 0
        then 'FAIL: RLS on but no policies (table is unreachable)'
      when exists (
        select 1 from pg_attribute a
        where a.attrelid = c.oid and a.attname = 'tenant_id' and a.attnum > 0
          and not a.attisdropped
      ) and not c.relforcerowsecurity then 'WARN: RLS not forced'
      else 'PASS'
    end
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
  order by c.relname;
end$$;

grant execute on function
  public.dashboard_summary(uuid),
  public.platform_metrics(),
  public.platform_tenants(),
  public.rls_isolation_report()
to authenticated, service_role;

grant select on
  public.v_product_stock, public.v_expiry_watch, public.v_reorder_list,
  public.v_dead_stock, public.v_baki_aging, public.v_baki_collection_daily,
  public.v_sales_daily, public.v_pnl_monthly, public.v_top_products,
  public.v_purchase_summary, public.v_menu_availability
to authenticated;
