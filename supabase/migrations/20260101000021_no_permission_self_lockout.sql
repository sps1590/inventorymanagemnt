-- =============================================================================
-- InvoSmart :: 0021 :: You cannot lock yourself out
-- -----------------------------------------------------------------------------
-- `app.profiles_guard_permissions` (migration 0018) checks that whoever is
-- EDITING holds `employees.manage`. It never asks whose row is being edited.
--
-- So an owner could open their own Access tab, untick "Manage employees", save,
-- and immediately lose the ability to undo it. In a one-person shop — which is
-- most shops using this — nobody else holds the capability, so there is no
-- route back through the interface at all. The same applies to
-- `settings.manage`.
--
-- Removing these two from YOURSELF is now refused. Removing them from somebody
-- else is still allowed: that is ordinary administration, and the person doing
-- it keeps the power to reverse it.
-- =============================================================================

create or replace function app.profiles_guard_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Capabilities that can only be restored by someone who already holds them.
  -- Losing one of these on your own row is unrecoverable from the UI.
  self_critical constant text[] := array['employees.manage', 'settings.manage'];
  key           text;
  had           boolean;
  has           boolean;
begin
  if auth.uid() is null or app.is_super_admin() then
    return new;
  end if;

  if new.permissions is distinct from old.permissions
     and not app.has_permission('employees.manage') then
    raise exception
      'Only someone who can manage employees may change permissions'
      using errcode = 'insufficient_privilege';
  end if;

  if new.id = auth.uid() and new.permissions is distinct from old.permissions then
    foreach key in array self_critical
    loop
      had := coalesce(
        (coalesce(old.permissions, '{}'::jsonb) ->> key)::boolean,
        (app.default_permissions(old.role) ->> key)::boolean,
        false
      );
      has := coalesce(
        (coalesce(new.permissions, '{}'::jsonb) ->> key)::boolean,
        (app.default_permissions(new.role) ->> key)::boolean,
        false
      );

      if had and not has then
        raise exception
          'You cannot remove "%" from your own account — nobody else could give it back', key
          using errcode = 'insufficient_privilege';
      end if;
    end loop;
  end if;

  return new;
end$$;

comment on function app.profiles_guard_permissions() is
  'Blocks privilege changes by users who cannot manage employees, and blocks '
  'anyone from stripping employees.manage or settings.manage from their own '
  'account, which would be unrecoverable without database access.';
