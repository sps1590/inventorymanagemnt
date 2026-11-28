import {
  PERMISSION_KEYS,
  type PermissionKey,
  type Permissions,
  type UserRole,
} from '@/lib/types/database';

/**
 * Role defaults, mirroring `app.default_permissions()` in migration 0018.
 *
 * The DATABASE is the source of truth — RLS calls that function directly, so a
 * cashier cannot write an expense however this file is edited. This copy exists
 * only so the UI can show what a role grants before anything is saved, and to
 * grey out controls the user would be refused anyway.
 *
 * Keep the two in step. If they drift, the symptom is a button that looks
 * available and then fails, which is worse than one that looks unavailable.
 */
export const ROLE_DEFAULTS: Record<UserRole, Permissions> = {
  super_admin: Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true])) as Permissions,
  owner: Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true])) as Permissions,
  manager: {
    'pos.sell': true, 'pos.discount': true, 'pos.void': true,
    'inventory.view': true, 'inventory.edit': true, 'inventory.adjust': true,
    'purchase.receive': true, 'purchase.scan': true,
    'baki.view': true, 'baki.collect': true, 'baki.waive': false,
    'customers.manage': true, 'vendors.manage': true,
    'reports.view': true, 'reports.pnl': true,
    'expenses.view': true, 'expenses.manage': true,
    'employees.manage': false, 'settings.manage': false,
  },
  cashier: {
    'pos.sell': true, 'pos.discount': false, 'pos.void': false,
    'inventory.view': true, 'inventory.edit': false, 'inventory.adjust': false,
    'purchase.receive': false, 'purchase.scan': false,
    'baki.view': true, 'baki.collect': true, 'baki.waive': false,
    'customers.manage': true, 'vendors.manage': false,
    'reports.view': false, 'reports.pnl': false,
    'expenses.view': false, 'expenses.manage': false,
    'employees.manage': false, 'settings.manage': false,
  },
  staff: {
    'pos.sell': true, 'pos.discount': false, 'pos.void': false,
    'inventory.view': true, 'inventory.edit': false, 'inventory.adjust': false,
    'purchase.receive': true, 'purchase.scan': true,
    'baki.view': false, 'baki.collect': false, 'baki.waive': false,
    'customers.manage': false, 'vendors.manage': false,
    'reports.view': false, 'reports.pnl': false,
    'expenses.view': false, 'expenses.manage': false,
    'employees.manage': false, 'settings.manage': false,
  },
};

/** What this person can actually do: role defaults, their overrides on top. */
export function effectivePermissions(
  role: UserRole,
  overrides: Permissions | null | undefined,
): Record<PermissionKey, boolean> {
  const base = ROLE_DEFAULTS[role] ?? ROLE_DEFAULTS.staff;
  const out = {} as Record<PermissionKey, boolean>;
  for (const key of PERMISSION_KEYS) {
    out[key] = overrides?.[key] ?? base[key] ?? false;
  }
  return out;
}

export function can(
  role: UserRole,
  overrides: Permissions | null | undefined,
  key: PermissionKey,
): boolean {
  return effectivePermissions(role, overrides)[key];
}

/**
 * Only the differences from the role are stored, so changing someone's role
 * later moves their whole baseline with it instead of leaving them pinned to
 * capabilities the old role happened to include.
 */
export function overridesOnly(
  role: UserRole,
  chosen: Record<PermissionKey, boolean>,
): Permissions {
  const base = ROLE_DEFAULTS[role] ?? ROLE_DEFAULTS.staff;
  const out: Permissions = {};
  for (const key of PERMISSION_KEYS) {
    if (chosen[key] !== (base[key] ?? false)) out[key] = chosen[key];
  }
  return out;
}

/** Grouped for display, so the editor reads as a shop rather than an ACL. */
export const PERMISSION_GROUPS: { labelKey: string; keys: PermissionKey[] }[] = [
  { labelKey: 'pos', keys: ['pos.sell', 'pos.discount', 'pos.void'] },
  {
    labelKey: 'inventory',
    keys: ['inventory.view', 'inventory.edit', 'inventory.adjust',
           'purchase.receive', 'purchase.scan'],
  },
  { labelKey: 'baki', keys: ['baki.view', 'baki.collect', 'baki.waive'] },
  { labelKey: 'customers', keys: ['customers.manage', 'vendors.manage'] },
  {
    labelKey: 'reports',
    keys: ['reports.view', 'reports.pnl', 'expenses.view', 'expenses.manage'],
  },
  { labelKey: 'settings', keys: ['employees.manage', 'settings.manage'] },
];
