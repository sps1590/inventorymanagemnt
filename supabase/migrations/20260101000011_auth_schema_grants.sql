-- =============================================================================
-- InvoSmart :: 0011 :: Grants required by GoTrue (Supabase Auth)
-- -----------------------------------------------------------------------------
-- Migration 0006 puts a trigger on auth.users:
--
--     trg_auth_user_created -> app.handle_new_user()
--
-- GoTrue connects as the role `supabase_auth_admin`, NOT as `postgres`. To
-- reach that trigger it needs USAGE on the schema holding the function and
-- EXECUTE on the function itself. Migration 0001 granted `app` schema usage to
-- anon, authenticated and service_role — but not to supabase_auth_admin.
--
-- On a local stack this goes unnoticed, because migrations and the auth
-- container both end up with permissive access. On a hosted project it breaks
-- authentication outright:
--
--     POST /auth/v1/token -> 500
--     {"error_code":"unexpected_failure","msg":"Database error querying schema"}
--
-- which is GoTrue's generic message for "I could not read something I needed".
--
-- `app.handle_new_user()` is SECURITY DEFINER, so its body still runs as its
-- owner and writes to public.profiles with the owner's rights; supabase_auth_admin
-- only needs to be able to *reach* it. The profiles grants below are belt-and-
-- braces for the same path.
-- =============================================================================

do $$
begin
  -- The role exists on hosted Supabase; on a bare Postgres it may not, and
  -- this migration should stay replayable either way.
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    raise notice 'supabase_auth_admin not present; skipping GoTrue grants';
    return;
  end if;

  grant usage on schema app to supabase_auth_admin;
  grant execute on function app.handle_new_user() to supabase_auth_admin;

  -- The signup path writes exactly one row, into public.profiles.
  grant usage on schema public to supabase_auth_admin;
  grant select, insert, update on public.profiles to supabase_auth_admin;
end$$;

-- Keep future functions in `app` reachable by the auth role, so a later
-- migration adding another auth.users trigger does not reintroduce this bug.
alter default privileges in schema app
  grant execute on functions to supabase_auth_admin;
