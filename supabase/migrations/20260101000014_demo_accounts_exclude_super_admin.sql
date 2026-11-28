-- =============================================================================
-- InvoSmart :: 0014 :: Keep the platform owner's password out of demo_accounts
-- -----------------------------------------------------------------------------
-- `public.demo_accounts` stores PLAINTEXT passwords on purpose: the Super Admin
-- and Test Panel UIs offer one-click sign-in to the seeded demo shops, which
-- hold nothing but generated sample data. That trade is fine for throwaway
-- shops. It is not fine for the platform administrator.
--
-- The original seed put a super_admin row in this table, and its `on conflict
-- (email) do update set password_plain = excluded.password_plain` meant any
-- re-seed would write a known password back over a rotated one. Migration 0009
-- no longer inserts that row; this migration removes it from projects that were
-- already deployed, and adds a constraint so no future seed, fixture or manual
-- insert can reintroduce it.
--
-- Note this does NOT change anyone's ability to sign in. Authentication reads
-- bcrypt hashes from auth.users; demo_accounts is a display convenience only.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Remove any administrator rows already present.
-- ---------------------------------------------------------------------------
do $$
declare
  removed integer;
begin
  delete from public.demo_accounts where role = 'super_admin';
  get diagnostics removed = row_count;

  if removed > 0 then
    raise notice
      'demo_accounts: removed % super_admin row(s); rotate that password if it was ever public',
      removed;
  else
    raise notice 'demo_accounts: no super_admin rows present';
  end if;
end$$;

-- ---------------------------------------------------------------------------
-- 2. Make it impossible to put one back.
--    Added NOT VALID then validated, so the failure mode is a clear constraint
--    error on the offending INSERT rather than a confusing migration failure.
-- ---------------------------------------------------------------------------
alter table public.demo_accounts
  drop constraint if exists demo_accounts_no_super_admin_chk;

alter table public.demo_accounts
  add constraint demo_accounts_no_super_admin_chk
  check (role <> 'super_admin') not valid;

alter table public.demo_accounts
  validate constraint demo_accounts_no_super_admin_chk;

comment on constraint demo_accounts_no_super_admin_chk on public.demo_accounts is
  'demo_accounts holds plaintext passwords for throwaway demo shops only. The '
  'platform administrator authenticates against auth.users like everyone else '
  'and must never have a row here.';

comment on column public.demo_accounts.password_plain is
  'Display-only plaintext password for a seeded DEMO shop, shown in the Super '
  'Admin and Test Panel UIs for one-click sign-in. Never a real user''s '
  'password: see constraint demo_accounts_no_super_admin_chk.';
