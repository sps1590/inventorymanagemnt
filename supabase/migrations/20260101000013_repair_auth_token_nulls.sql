-- =============================================================================
-- InvoSmart :: 0013 :: Actually repair the NULL auth token columns
-- -----------------------------------------------------------------------------
-- Migration 0012 fixed app.seed_user() correctly, but its row-repair loop was a
-- no-op: it filtered columns with
--
--     format_type(a.atttypid, a.atttypmod) in ('text', 'character varying')
--
-- and these columns are `character varying(255)`, so format_type returns
-- 'character varying(255)' and nothing matched. The rows stayed NULL and
-- sign-in kept failing. GoTrue's own log said so precisely:
--
--     error finding user: sql: Scan error on column index 3,
--     name "confirmation_token": converting NULL to string is unsupported
--
-- This migration repairs the rows with plain UPDATEs against a known column
-- list, checking existence rather than type. No type matching, nothing to get
-- subtly wrong.
-- =============================================================================

do $$
declare
  col  text;
  cols constant text[] := array[
    'confirmation_token',
    'recovery_token',
    'email_change',
    'email_change_token_new',
    'email_change_token_current',
    'phone_change',
    'phone_change_token',
    'reauthentication_token'
  ];
  fixed integer;
begin
  foreach col in array cols
  loop
    -- Only touch columns this GoTrue version actually has, and only where the
    -- column permits NULL in the first place.
    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'auth'
        and table_name = 'users'
        and column_name = col
        and is_nullable = 'YES'
    ) then
      execute format('update auth.users set %I = '''' where %I is null', col, col);
      get diagnostics fixed = row_count;
      if fixed > 0 then
        raise notice 'auth.users.%: set % NULL row(s) to empty string', col, fixed;
      end if;
    end if;
  end loop;
end$$;

-- Verify: fail the migration loudly rather than leave authentication broken.
do $$
declare
  bad integer;
begin
  select count(*) into bad
  from auth.users
  where confirmation_token is null
     or recovery_token is null
     or email_change is null
     or email_change_token_new is null;

  if bad > 0 then
    raise exception
      'Still % auth.users row(s) with NULL token columns; sign-in would fail', bad;
  end if;

  raise notice 'auth.users token columns are clean';
end$$;
