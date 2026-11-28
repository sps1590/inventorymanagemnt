-- =============================================================================
-- InvoSmart :: 0015 :: Let a new owner see the shop they just created
-- -----------------------------------------------------------------------------
-- Registration was impossible. Finishing onboarding returned:
--
--     new row violates row-level security policy for table "tenants"
--
-- The INSERT policy was not the problem. `tenants_insert` allows any signed-in
-- user whose profile has no tenant yet, and that check passed — verified by
-- running the exact insert under the user's own JWT, where
-- app.current_tenant_id() returned NULL as expected.
--
-- The failure came from the RETURNING clause. `app/api/onboarding/provision`
-- creates the shop with
--
--     .insert({ ... }).select('id').single()
--
-- which PostgREST compiles to INSERT ... RETURNING id, and PostgreSQL applies
-- the table's SELECT policy to any row an INSERT returns. That policy was:
--
--     app.is_super_admin() or id = app.current_tenant_id()
--
-- At that moment the owner's profile still has tenant_id = NULL, because it can
-- only be linked AFTER the tenant row exists. So current_tenant_id() is NULL,
-- `id = NULL` is NULL rather than true, the new row is invisible to its own
-- creator, and the statement is rejected. A chicken-and-egg deadlock: the
-- policy assumed a link that onboarding cannot make until the insert returns.
--
-- The fix is to recognise ownership directly, independently of the profile
-- link. Whoever is recorded as a tenant's owner may read that tenant's row.
-- This grants nothing new once onboarding has finished (`id =
-- current_tenant_id()` already covers it); it only opens the window between
-- the tenant being created and the profile being attached to it.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. SELECT: the owner can always see their own shop.
-- ---------------------------------------------------------------------------
drop policy if exists tenants_select on public.tenants;
create policy tenants_select on public.tenants
  for select to authenticated
  using (
    app.is_super_admin()
    or id = app.current_tenant_id()
    or owner_user_id = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- 2. INSERT: tighten it while we are here.
--
--    The old check only asked "do you have no tenant yet?", which let a
--    tenantless user create a shop owned by somebody else's user id. Nothing
--    useful could be done with such a row, but there is no reason to permit
--    it: a new shop must be owned by its creator.
-- ---------------------------------------------------------------------------
drop policy if exists tenants_insert on public.tenants;
create policy tenants_insert on public.tenants
  for insert to authenticated
  with check (
    app.is_super_admin()
    or (app.current_tenant_id() is null and owner_user_id = auth.uid())
  );

comment on policy tenants_select on public.tenants is
  'Super admins see every shop; members see theirs; an owner always sees the '
  'shop they own, which is what lets INSERT ... RETURNING work during '
  'onboarding before the profile link exists.';
