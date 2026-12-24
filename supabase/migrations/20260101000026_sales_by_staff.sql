-- ---------------------------------------------------------------------------
-- 0026 — who sold what
--
-- `sales.sold_by` has been filled in from the beginning and shown nowhere, so
-- a shop that let three people use the till had the answer in the database and
-- no way to read it. That is the single thing an owner most wants from staff
-- logins: not surveillance, but the ordinary question of who was on the till
-- when the drawer was light, and which of them is actually selling.
--
-- security_invoker like every other view here, so a cashier querying it sees
-- their own shop and nothing else, exactly as RLS on `sales` decides.
--
-- Sales made before anyone had a login, or by somebody whose account has since
-- been removed, come back with a null profile and a null name rather than
-- being dropped: the money was taken either way, and a report whose rows do
-- not add up to the day's takings is worse than one with an unnamed row.
-- ---------------------------------------------------------------------------

create or replace view public.v_sales_by_staff
with (security_invoker = true) as
select
  s.tenant_id,
  s.sold_by                                             as profile_id,
  p.full_name                                           as person_name,
  p.role                                                as person_role,
  count(*)                                              as invoice_count,
  coalesce(sum(s.total), 0)                             as gross_sales,
  coalesce(sum(s.discount), 0)                          as total_discount,
  coalesce(sum(s.paid_amount), 0)                       as cash_collected,
  coalesce(sum(s.total - s.paid_amount), 0)             as credit_given,
  coalesce(avg(s.total), 0)                             as avg_basket,
  count(*) filter (where s.sold_at >= now() - interval '30 days') as invoices_30d,
  coalesce(sum(s.total) filter (where s.sold_at >= now() - interval '30 days'), 0)
                                                        as gross_sales_30d,
  max(s.sold_at)                                        as last_sale_at
from public.sales s
left join public.profiles p on p.id = s.sold_by
where s.status = 'completed'
group by s.tenant_id, s.sold_by, p.full_name, p.role;

comment on view public.v_sales_by_staff is
  'Completed sales grouped by who rang them up. Sales with no seller recorded appear as one unnamed row rather than being dropped.';
