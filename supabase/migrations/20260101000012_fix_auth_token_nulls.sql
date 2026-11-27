-- =============================================================================
-- InvoSmart :: 0012 :: Make seeded auth.users rows readable by GoTrue
-- -----------------------------------------------------------------------------
-- Migration 0009 seeds demo users by inserting into auth.users directly, which
-- is the only way to ship working demo logins with the schema. Doing so leaves
-- several token columns NULL, because they have no database default:
--
--     confirmation_token, recovery_token, email_change, email_change_token_new
--
-- GoTrue scans those columns into non-nullable Go strings. A NULL therefore
-- fails the row scan, and every sign-in — not just signup — returns:
--
--     POST /auth/v1/token -> 500
--     {"error_code":"unexpected_failure","msg":"Database error querying schema"}
--
-- The message points at the schema, but the schema is fine; the row is simply
-- unreadable. GoTrue's convention is EMPTY STRING for "no token outstanding",
-- never NULL.
--
-- A local stack can tolerate this (its GoTrue build and the way local seeding
-- runs differ), which is exactly why it only appeared on the hosted project.
--
-- This migration does two things:
--   1. repairs the rows already seeded, and
--   2. fixes app.seed_user() so re-seeding never reintroduces it.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Repair existing rows.
--    Every nullable text column on auth.users that GoTrue treats as a
--    non-nullable string is normalised to ''. Driven off the catalog rather
--    than a hard-coded list, so it stays correct as GoTrue's schema evolves.
-- ---------------------------------------------------------------------------
do $$
declare
  col text;
begin
  for col in
    select a.attname
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth'
      and c.relname = 'users'
      and a.attnum > 0
      and not a.attisdropped
      and not a.attnotnull
      and format_type(a.atttypid, a.atttypmod) in ('text', 'character varying')
      and a.attname in (
        'confirmation_token', 'recovery_token', 'email_change',
        'email_change_token_new', 'email_change_token_current',
        'phone_change', 'phone_change_token', 'reauthentication_token'
      )
  loop
    execute format(
      'update auth.users set %I = '''' where %I is null', col, col
    );
  end loop;
end$$;

-- ---------------------------------------------------------------------------
-- 2. Fix the seeding helper so a fresh `db reset` produces valid rows.
--    Same signature as 0009; only the auth.users INSERT changes.
-- ---------------------------------------------------------------------------
create or replace function app.seed_user(
  p_id       uuid,
  p_email    text,
  p_password text,
  p_name     text,
  p_phone    text default null,
  p_locale   text default 'bn'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_has_provider_id boolean;
begin
  select id into v_id from auth.users where email = p_email;
  if v_id is not null then
    return v_id;
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data,
    is_super_admin, is_sso_user, is_anonymous,
    -- GoTrue reads these as non-nullable strings: '' means "nothing pending".
    confirmation_token, recovery_token, email_change,
    email_change_token_new, email_change_token_current,
    phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000',
    p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')),
    now(), now(), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    jsonb_build_object('full_name', p_name, 'phone', p_phone, 'locale', p_locale),
    false, false, false,
    '', '', '',
    '', '',
    '', '', ''
  );

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'auth' and table_name = 'identities'
      and column_name = 'provider_id'
  ) into v_has_provider_id;

  if v_has_provider_id then
    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      extensions.gen_random_uuid(), p_id, p_id::text,
      jsonb_build_object(
        'sub', p_id::text, 'email', p_email,
        'email_verified', true, 'phone_verified', false
      ),
      'email', now(), now(), now()
    );
  else
    insert into auth.identities (
      id, user_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      extensions.gen_random_uuid(), p_id,
      jsonb_build_object(
        'sub', p_id::text, 'email', p_email,
        'email_verified', true, 'phone_verified', false
      ),
      'email', now(), now(), now()
    );
  end if;

  return p_id;
end$$;

revoke all on function app.seed_user(uuid, text, text, text, text, text) from public;
revoke all on function app.seed_user(uuid, text, text, text, text, text) from anon, authenticated;
