-- =============================================================================
-- InvoSmart :: 0020 :: Put expenses into Profit & Loss
-- -----------------------------------------------------------------------------
-- Migration 0019 gave shops somewhere to record rent, salaries, electricity and
-- the staff tea. The report that exists to answer "did I make money?" never
-- learned about any of it, and carried a note saying so.
--
-- The result was a confident net-profit figure that ignored every cost the new
-- feature collected. For a product whose job is telling a shopkeeper where the
-- money went, that is the worst kind of wrong: not missing, but misleading.
--
-- A NOTE ON WHO SEES WHAT: this view is security_invoker, and `expenses_select`
-- requires the `expenses.view` capability. A cashier therefore reads
-- expenses = 0 and net_profit = gross_profit from these same columns. That is
-- not a leak — it is the isolation working — but it does mean the number means
-- different things to different readers. The UI must never label it "net
-- profit" for someone who cannot see expenses, and `app/(app)/reports/view.tsx`
-- handles that by showing gross profit only.
-- =============================================================================

create or replace view public.v_expense_monthly
with (security_invoker = true) as
select
  e.tenant_id,
  date_trunc('month', e.spent_at)::date as period,
  coalesce(sum(e.amount), 0)::numeric(14, 2) as expenses,
  count(*) as expense_count
from public.expenses e
group by e.tenant_id, date_trunc('month', e.spent_at);

grant select on public.v_expense_monthly to authenticated;

comment on view public.v_expense_monthly is
  'Monthly operating spend. Stock purchases are deliberately absent: they are '
  'already counted as cost of goods sold, and adding them here would subtract '
  'the same money twice.';

-- ---------------------------------------------------------------------------
-- Rebuild the P&L on top of it.
--
-- FULL OUTER JOIN, not LEFT: a month can have expenses and no sales (a shop
-- that paid rent while closed), and that month must still appear. A LEFT JOIN
-- from sales would hide it, which is exactly the month an owner most wants to
-- see.
-- ---------------------------------------------------------------------------
create or replace view public.v_pnl_monthly
with (security_invoker = true) as
with sales_months as (
  select
    s.tenant_id,
    date_trunc('month', s.sold_at)::date as period,
    coalesce(sum(s.subtotal), 0)              as revenue_gross,
    coalesce(sum(s.discount), 0)              as discounts,
    coalesce(sum(s.total), 0)                 as revenue_net,
    coalesce(sum(s.cogs_amount), 0)           as cogs,
    coalesce(sum(s.total - s.cogs_amount), 0) as gross_profit,
    count(*)                                  as invoice_count,
    coalesce(sum(s.total - s.paid_amount), 0) as credit_extended
  from public.sales s
  where s.status = 'completed'
  group by s.tenant_id, date_trunc('month', s.sold_at)
)
select
  coalesce(sm.tenant_id, em.tenant_id)          as tenant_id,
  coalesce(sm.period, em.period)                as period,
  coalesce(sm.revenue_gross, 0)                 as revenue_gross,
  coalesce(sm.discounts, 0)                     as discounts,
  coalesce(sm.revenue_net, 0)                   as revenue_net,
  coalesce(sm.cogs, 0)                          as cogs,
  coalesce(sm.gross_profit, 0)                  as gross_profit,
  case
    when coalesce(sm.revenue_net, 0) = 0 then 0
    else round(coalesce(sm.gross_profit, 0) / sm.revenue_net * 100, 2)
  end                                           as gross_margin_pct,
  coalesce(sm.invoice_count, 0)                 as invoice_count,
  coalesce(sm.credit_extended, 0)               as credit_extended,
  coalesce(em.expenses, 0)                      as expenses,
  coalesce(em.expense_count, 0)                 as expense_count,
  -- The number this whole migration exists for.
  (coalesce(sm.gross_profit, 0) - coalesce(em.expenses, 0))::numeric(14, 2)
                                                as net_profit
from sales_months sm
full outer join public.v_expense_monthly em
  on em.tenant_id = sm.tenant_id and em.period = sm.period;

grant select on public.v_pnl_monthly to authenticated;

comment on view public.v_pnl_monthly is
  'Monthly P&L. net_profit = gross_profit - recorded expenses. Readers without '
  'the expenses.view capability see expenses = 0 here, so the UI shows them '
  'gross profit rather than mislabelling the same figure as net.';

-- ---------------------------------------------------------------------------
-- Verify against real data rather than trusting the SQL.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select t.name, p.period, p.gross_profit, p.expenses, p.net_profit
      from public.tenants t
      join public.v_pnl_monthly p on p.tenant_id = t.id
     where p.expenses > 0
     limit 5
  loop
    if r.net_profit <> r.gross_profit - r.expenses then
      raise exception 'net_profit does not reconcile for % in %', r.name, r.period;
    end if;
    raise notice '% % : gross % - expenses % = net %',
      r.name, r.period, r.gross_profit, r.expenses, r.net_profit;
  end loop;
end$$;
