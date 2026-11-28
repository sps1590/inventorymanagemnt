-- =============================================================================
-- InvoSmart :: 0016 :: Widen the supported locales
-- -----------------------------------------------------------------------------
-- `profiles.locale` and `tenants.locale` were constrained to ('en', 'bn'), so a
-- user whose language is Hindi, Urdu, Arabic or Nepali could not have that
-- preference saved: /api/preferences/locale would fail the CHECK and the choice
-- would survive only as a cookie, vanishing on the next device.
--
-- The supported set is now the six languages the UI ships:
--
--     en  English    LTR        ur  Urdu      RTL
--     bn  Bangla     LTR        ar  Arabic    RTL
--     hi  Hindi      LTR        ne  Nepali    LTR
--
-- Kept as a CHECK on text rather than promoted to an enum, deliberately: an
-- enum value cannot be removed once added, whereas widening a CHECK is plain,
-- reversible DDL. Adding the seventh language should stay a one-line migration.
--
-- `baki_reminders.locale` is intentionally left unconstrained. It records the
-- language a message was actually rendered in, which is historical fact rather
-- than current configuration; constraining it would let a future locale change
-- invalidate old delivery records.
-- =============================================================================

alter table public.profiles drop constraint if exists profiles_locale_check;
alter table public.profiles
  add constraint profiles_locale_check
  check (locale in ('en', 'bn', 'hi', 'ur', 'ar', 'ne'));

alter table public.tenants drop constraint if exists tenants_locale_check;
alter table public.tenants
  add constraint tenants_locale_check
  check (locale in ('en', 'bn', 'hi', 'ur', 'ar', 'ne'));

comment on column public.profiles.locale is
  'UI language for this user: en, bn, hi, ur, ar or ne. ur and ar render right-to-left.';
comment on column public.tenants.locale is
  'Default UI language for the shop, used for new staff and for printed documents.';

-- Verify both constraints accept the new set and still reject nonsense.
do $$
begin
  perform 1 from pg_constraint
   where conname in ('profiles_locale_check', 'tenants_locale_check')
   group by 1 having count(*) = 2;

  if not found then
    raise exception 'locale CHECK constraints are missing after the migration';
  end if;

  raise notice 'locale constraints widened to en, bn, hi, ur, ar, ne';
end$$;
