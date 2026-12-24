-- ---------------------------------------------------------------------------
-- 0025 — "you are still on the password somebody handed you"
--
-- Every account was given the same starting password so the shops could be
-- handed out and demonstrated without a password reset per person. That is a
-- reasonable way to start and a bad way to stay, so the app has to be able to
-- tell the difference between a password its owner chose and one they were
-- given.
--
-- It cannot read the password to find out — Supabase stores a bcrypt hash and
-- nothing can reverse it — so the fact is recorded here instead, at the moment
-- the password is set for them. The app asks once per sign-in, and taking the
-- offer is what clears the flag. Declining costs nothing and changes nothing:
-- a shopkeeper in the middle of a sale should not be held up by a password
-- they can perfectly well change tonight.
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

comment on column public.profiles.must_change_password is
  'True while the account is still on a password someone else set. Cleared when the user changes it. A prompt, never a block: the app does not refuse anything on account of it.';
