-- =============================================================================
-- InvoSmart :: 0017 :: The whole product is free
-- -----------------------------------------------------------------------------
-- The original build sold tiers (Starter ৳500 / Pro ৳1,000 / Restaurant ৳1,500
-- / Max) and gated Baki notifications behind a ৳300-a-month add-on. That is now
-- withdrawn: every feature is available to every shop at no cost.
--
-- WHAT THIS DOES NOT DO: it does not drop `plans`, `addons`, `tenant_addons` or
-- `tenant_feature_flags`. Deleting the billing machinery would throw away the
-- Super Admin panel the product is built around, and make charging again a
-- rewrite rather than a decision. Instead everything is priced at zero and
-- `tenant_features()` grants every feature unconditionally — so the gate is
-- neutralised in ONE function, and restoring paid tiers later means restoring
-- that one function rather than rebuilding a subsystem.
--
-- Per-tenant overrides survive on purpose. A Super Admin can still switch a
-- feature off for a single shop, which is how you deal with abuse or a broken
-- integration. Free does not mean uncontrollable.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Nothing costs anything.
-- ---------------------------------------------------------------------------
update public.plans
   set price_bdt = 0,
       trial_days = 0,          -- a trial is meaningless when the product is free
       is_active = true
 where price_bdt <> 0 or trial_days <> 0 or not is_active;

update public.addons
   set price_bdt = 0,
       requires_manual_approval = false,
       is_active = true
 where price_bdt <> 0 or requires_manual_approval or not is_active;

-- Anyone who had requested the notification add-on and was waiting on payment
-- is simply switched on.
update public.tenant_addons
   set status = 'active',
       note = coalesce(note, '') ||
              case when coalesce(note, '') = '' then '' else ' | ' end ||
              'Activated automatically: the product is now free.'
 where status in ('pending', 'disabled', 'expired');

-- No shop is on a countdown any more.
update public.tenants
   set subscription_status = 'free'
 where subscription_status in ('trialing', 'past_due', 'canceled');

-- ---------------------------------------------------------------------------
-- 2. The gate itself.
--
--    Features are derived from what the plans and add-ons DEFINE rather than
--    from a hard-coded list, so a feature key added to a plan row later is
--    unlocked without touching this function.
-- ---------------------------------------------------------------------------
create or replace function public.tenant_features(p_tenant uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant   uuid := coalesce(p_tenant, app.current_tenant_id());
  v_features jsonb := '{}'::jsonb;
  v_key      text;
  r          record;
begin
  if v_tenant is null then
    return '{}'::jsonb;
  end if;

  if not exists (select 1 from public.tenants where id = v_tenant) then
    return '{}'::jsonb;
  end if;

  -- Every feature any plan or add-on describes, granted to everyone.
  for v_key in
    select distinct f.feature
    from (
      select jsonb_array_elements_text(coalesce(features, '[]'::jsonb)) as feature
        from public.plans
      union all
      select jsonb_array_elements_text(coalesce(features, '[]'::jsonb))
        from public.addons
    ) f
    where f.feature is not null and f.feature <> ''
  loop
    v_features := v_features || jsonb_build_object(v_key, true);
  end loop;

  -- Per-tenant overrides still win, so a platform administrator keeps a way to
  -- switch one shop's feature off without reintroducing billing.
  for r in
    select flag_key, enabled from public.tenant_feature_flags where tenant_id = v_tenant
  loop
    v_features := v_features || jsonb_build_object(r.flag_key, r.enabled);
  end loop;

  return v_features;
end$$;

comment on function public.tenant_features(uuid) is
  'Every feature is free. Returns all features defined by any plan or add-on, '
  'with per-tenant overrides applied last. Restoring paid tiers means '
  'restoring the plan/add-on logic in this one function.';

-- ---------------------------------------------------------------------------
-- 3. New shops start free, not on a trial.
-- ---------------------------------------------------------------------------
alter table public.tenants
  alter column subscription_status set default 'free';

-- ---------------------------------------------------------------------------
-- 4. Verify, rather than assume.
-- ---------------------------------------------------------------------------
do $$
declare
  priced   integer;
  gated    integer;
  features integer;
begin
  select count(*) into priced
    from (select price_bdt from public.plans
          union all
          select price_bdt from public.addons) p
   where price_bdt <> 0;

  if priced > 0 then
    raise exception '% plan/add-on row(s) still carry a price', priced;
  end if;

  select count(*) into gated
    from public.tenant_addons where status <> 'active';
  if gated > 0 then
    raise exception '% tenant add-on(s) still not active', gated;
  end if;

  -- Any real tenant should now see the notification feature that used to cost
  -- ৳300/month. Checked against a live row rather than in the abstract.
  select count(*) into features
    from public.tenants t
   where coalesce(
           (public.tenant_features(t.id) ->> 'baki_notifications')::boolean,
           false
         ) is not true;

  if features > 0 then
    raise exception
      '% tenant(s) still cannot see baki_notifications', features;
  end if;

  raise notice 'all plans and add-ons are free; every tenant has every feature';
end$$;
