'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { IdCard, Pencil, Phone, Plus, Search, Wallet } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Checkbox, Switch } from '@/components/ui/misc';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, InlineNotice, Money, PageHeader, StatTile } from '@/components/app/common';
import { StaffLoginPanel } from '@/components/app/staff-login-panel';
import { cn } from '@/lib/utils';
import {
  PERMISSION_GROUPS,
  can,
  effectivePermissions,
  overridesOnly,
} from '@/lib/auth/permissions';
import {
  PERMISSION_KEYS,
  type Employee,
  type EmploymentType,
  type PermissionKey,
  type Permissions,
  type Profile,
  type SalaryCycle,
  type UserRole,
} from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

const EMPLOYMENT_TYPES: EmploymentType[] = [
  'full_time', 'part_time', 'contract', 'daily_wage', 'intern',
];
const SALARY_CYCLES: SalaryCycle[] = [
  'monthly', 'weekly', 'daily', 'hourly', 'commission',
];
const ROLES: UserRole[] = ['owner', 'manager', 'cashier', 'staff'];

/** Monthly-equivalent pay, so the payroll tile compares like with like. */
function monthlyEquivalent(amount: number, cycle: SalaryCycle): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  switch (cycle) {
    case 'monthly': return amount;
    case 'weekly': return amount * 4.33;
    case 'daily': return amount * 26;      // a six-day shop week
    case 'hourly': return amount * 8 * 26;
    default: return 0;                      // commission: not a fixed cost
  }
}

export function EmployeesView({
  employees,
  profiles,
  myProfileId,
  myRole,
  myPermissions,
  shopName,
}: {
  employees: Employee[];
  profiles: Profile[];
  myProfileId: string;
  myRole: UserRole;
  myPermissions: Record<string, boolean>;
  shopName: string;
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const mayManage = can(myRole, myPermissions as Permissions, 'employees.manage');

  const [query, setQuery] = React.useState('');
  const [showFormer, setShowFormer] = React.useState(false);
  const [editing, setEditing] = React.useState<Employee | null>(null);
  const [adding, setAdding] = React.useState(false);

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter((e) => {
      if (e.is_active === showFormer) return false;
      if (!q) return true;
      return [e.full_name, e.full_name_bn, e.phone, e.designation, e.employee_code]
        .some((v) => v?.toLowerCase().includes(q));
    });
  }, [employees, query, showFormer]);

  const activeCount = employees.filter((e) => e.is_active).length;
  const payroll = employees
    .filter((e) => e.is_active)
    .reduce((sum, e) => sum + monthlyEquivalent(Number(e.salary_amount ?? 0), e.salary_cycle), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.employees.title}
        description={t.employees.subtitle}
        actions={
          mayManage ? (
            <Button onClick={() => setAdding(true)}>
              <Plus className="size-4" />
              {t.employees.add}
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatTile label={t.employees.title} value={n(activeCount)} icon={IdCard} />
        <StatTile
          label={t.employees.monthlyPayroll}
          value={money(payroll)}
          icon={Wallet}
        />
      </div>

      {!mayManage ? (
        <InlineNotice tone="info">{t.common.noPermission}</InlineNotice>
      ) : null}

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.common.search}
                className="ps-9"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={showFormer} onCheckedChange={setShowFormer} />
              {t.employees.former}
            </label>
          </div>

          {visible.length === 0 ? (
            <EmptyState icon={IdCard} title={t.employees.noEmployees} />
          ) : (
            <Table stacked>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.common.name}</TableHead>
                  <TableHead>{t.employees.designation}</TableHead>
                  <TableHead>{t.settings.role}</TableHead>
                  <TableHead>{t.common.phone}</TableHead>
                  <TableHead className="text-end">{t.employees.salary}</TableHead>
                  <TableHead className="text-end">{t.common.actions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <div className="font-medium">
                        {locale === 'bn' && e.full_name_bn ? e.full_name_bn : e.full_name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {e.employee_code ? `${e.employee_code} · ` : ''}
                        {/* Three states — see StaffLoginPanel for why a
                            switched-off login still has an account. */}
                        {!e.profile_id
                          ? t.employees.noLogin
                          : profiles.find((p) => p.id === e.profile_id)?.is_active === false
                            ? t.employees.loginOff
                            : t.employees.hasLogin}
                      </div>
                    </TableCell>
                    <TableCell data-label={t.employees.designation}>
                      <div>{e.designation || '—'}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.employees.types[e.employment_type]}
                      </div>
                    </TableCell>
                    <TableCell data-label={t.settings.role}>
                      <Badge variant={e.role === 'owner' ? 'default' : 'secondary'}>
                        {t.settings.roles[e.role]}
                      </Badge>
                    </TableCell>
                    <TableCell data-label={t.common.phone}>
                      {e.phone ? (
                        <a
                          href={`tel:${e.phone}`}
                          className="inline-flex items-center gap-1.5 hover:underline"
                          dir="ltr"
                        >
                          <Phone className="size-3.5" aria-hidden />
                          {e.phone}
                        </a>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="text-end tabular" data-label={t.employees.salary}>
                      {Number(e.salary_amount) > 0 ? (
                        <>
                          <Money value={Number(e.salary_amount)} />
                          <div className="text-xs text-muted-foreground">
                            {t.employees.cycles[e.salary_cycle]}
                          </div>
                        </>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="text-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!mayManage}
                        onClick={() => setEditing(e)}
                      >
                        <Pencil className="size-4" />
                        <span className="sr-only">{t.common.edit}</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <EmployeeDialog
        key={editing?.id ?? (adding ? 'new' : 'closed')}
        open={adding || editing !== null}
        employee={editing}
        profiles={profiles}
        myProfileId={myProfileId}
        shopName={shopName}
        onOpenChange={(v) => {
          if (!v) {
            setAdding(false);
            setEditing(null);
          }
        }}
        onSaved={() => {
          setAdding(false);
          setEditing(null);
          router.refresh();
          toast.success(t.common.updated);
        }}
      />
    </div>
  );
}

/** Capabilities nobody can take from their own account — see migration 0021. */
const SELF_CRITICAL: PermissionKey[] = ['employees.manage', 'settings.manage'];

function EmployeeDialog({
  open,
  employee,
  profiles,
  myProfileId,
  shopName,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  employee: Employee | null;
  profiles: Profile[];
  myProfileId: string;
  shopName: string;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const isEdit = employee !== null;

  const [fullName, setFullName] = React.useState(employee?.full_name ?? '');
  const [fullNameBn, setFullNameBn] = React.useState(employee?.full_name_bn ?? '');
  const [code, setCode] = React.useState(employee?.employee_code ?? '');
  const [phone, setPhone] = React.useState(employee?.phone ?? '');
  const [email, setEmail] = React.useState(employee?.email ?? '');
  const [designation, setDesignation] = React.useState(employee?.designation ?? '');
  const [department, setDepartment] = React.useState(employee?.department ?? '');
  const [role, setRole] = React.useState<UserRole>(employee?.role ?? 'staff');
  const [empType, setEmpType] = React.useState<EmploymentType>(
    employee?.employment_type ?? 'full_time',
  );
  const [joinedAt, setJoinedAt] = React.useState(employee?.joined_at ?? '');
  const [leftAt, setLeftAt] = React.useState(employee?.left_at ?? '');
  const [isActive, setIsActive] = React.useState(employee?.is_active ?? true);
  const [salary, setSalary] = React.useState(
    employee && Number(employee.salary_amount) > 0 ? String(employee.salary_amount) : '',
  );
  const [cycle, setCycle] = React.useState<SalaryCycle>(employee?.salary_cycle ?? 'monthly');
  const [payAccount, setPayAccount] = React.useState(employee?.payment_account ?? '');
  const [nid, setNid] = React.useState(employee?.national_id ?? '');
  const [dob, setDob] = React.useState(employee?.date_of_birth ?? '');
  const [blood, setBlood] = React.useState(employee?.blood_group ?? '');
  const [address, setAddress] = React.useState(employee?.address ?? '');
  const [emName, setEmName] = React.useState(employee?.emergency_contact_name ?? '');
  const [emPhone, setEmPhone] = React.useState(employee?.emergency_contact_phone ?? '');
  const [notes, setNotes] = React.useState(employee?.notes ?? '');
  // The login is created and removed by the panel below, which reloads the
  // list on either — so this is read, never set, from here.
  const profileId = employee?.profile_id ?? '';
  const [saving, setSaving] = React.useState(false);

  const linkedProfile = profiles.find((p) => p.id === profileId) ?? null;
  const [perms, setPerms] = React.useState<Record<PermissionKey, boolean>>(() =>
    effectivePermissions(
      (linkedProfile?.role ?? role) as UserRole,
      (linkedProfile?.permissions ?? {}) as Permissions,
    ),
  );

  // Changing the role moves the whole baseline, which is the point of roles.
  React.useEffect(() => {
    setPerms(effectivePermissions(role, (linkedProfile?.permissions ?? {}) as Permissions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  async function save() {
    if (fullName.trim().length < 2) return;
    setSaving(true);
    const supabase = createClient();

    const payload = {
      full_name: fullName.trim(),
      full_name_bn: fullNameBn.trim() || null,
      employee_code: code.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      designation: designation.trim() || null,
      department: department.trim() || null,
      role,
      employment_type: empType,
      joined_at: joinedAt || null,
      left_at: leftAt || null,
      is_active: isActive,
      salary_amount: Number(salary) || 0,
      salary_cycle: cycle,
      payment_account: payAccount.trim() || null,
      national_id: nid.trim() || null,
      date_of_birth: dob || null,
      blood_group: blood.trim() || null,
      address: address.trim() || null,
      emergency_contact_name: emName.trim() || null,
      emergency_contact_phone: emPhone.trim() || null,
      notes: notes.trim() || null,
      profile_id: profileId || null,
    };

    const { error } = isEdit
      ? await supabase.from('employees').update(payload as never).eq('id', employee.id)
      : await supabase.from('employees').insert(payload as never);

    if (error) {
      setSaving(false);
      toast.error(t.errors.generic, error.message);
      return;
    }

    // Permissions live on the login, not the HR record.
    if (profileId) {
      const { error: permError } = await supabase
        .from('profiles')
        .update({ role, permissions: overridesOnly(role, perms) } as never)
        .eq('id', profileId);

      if (permError) {
        setSaving(false);
        toast.error(t.errors.generic, permError.message);
        return;
      }
    }

    setSaving(false);
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? t.employees.edit : t.employees.add}</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="person">
          <TabsList>
            <TabsTrigger value="person">{t.employees.tabPerson}</TabsTrigger>
            <TabsTrigger value="job">{t.employees.tabJob}</TabsTrigger>
            <TabsTrigger value="access">{t.employees.tabAccess}</TabsTrigger>
          </TabsList>

          <TabsContent value="person" className="grid gap-4 pt-4 sm:grid-cols-2">
            <Field label={t.common.name} required className="sm:col-span-2">
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus />
            </Field>
            <Field label={`${t.common.name} (বাংলা)`}>
              <Input value={fullNameBn} onChange={(e) => setFullNameBn(e.target.value)} />
            </Field>
            <Field label={t.employees.code}>
              <Input value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
            <Field label={t.common.phone}>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" />
            </Field>
            <Field label={t.common.email}>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
            </Field>
            <Field label={t.employees.nationalId}>
              <Input value={nid} onChange={(e) => setNid(e.target.value)} dir="ltr" />
            </Field>
            <Field label={t.employees.dateOfBirth}>
              <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
            </Field>
            <Field label={t.employees.bloodGroup}>
              <Input value={blood} onChange={(e) => setBlood(e.target.value)} dir="ltr" />
            </Field>
            <Field label={t.employees.emergencyContact}>
              <Input value={emName} onChange={(e) => setEmName(e.target.value)} />
            </Field>
            <Field label={t.employees.emergencyPhone}>
              <Input value={emPhone} onChange={(e) => setEmPhone(e.target.value)} dir="ltr" />
            </Field>
            <Field label={t.common.address} className="sm:col-span-2">
              <Textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} />
            </Field>
          </TabsContent>

          <TabsContent value="job" className="grid gap-4 pt-4 sm:grid-cols-2">
            <Field label={t.employees.designation}>
              <Input value={designation} onChange={(e) => setDesignation(e.target.value)} />
            </Field>
            <Field label={t.employees.department}>
              <Input value={department} onChange={(e) => setDepartment(e.target.value)} />
            </Field>

            <Field label={t.employees.employmentType}>
              <Select value={empType} onValueChange={(v) => setEmpType(v as EmploymentType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EMPLOYMENT_TYPES.map((v) => (
                    <SelectItem key={v} value={v}>{t.employees.types[v]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label={t.employees.joinedAt}>
              <Input type="date" value={joinedAt} onChange={(e) => setJoinedAt(e.target.value)} />
            </Field>
            <Field label={t.employees.leftAt}>
              <Input type="date" value={leftAt} onChange={(e) => setLeftAt(e.target.value)} />
            </Field>

            <Field label={t.employees.salary}>
              <Input
                type="number"
                inputMode="decimal"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                dir="ltr"
              />
            </Field>
            <Field label={t.employees.salaryCycle}>
              <Select value={cycle} onValueChange={(v) => setCycle(v as SalaryCycle)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SALARY_CYCLES.map((v) => (
                    <SelectItem key={v} value={v}>{t.employees.cycles[v]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label={t.employees.paymentAccount} className="sm:col-span-2">
              <Input value={payAccount} onChange={(e) => setPayAccount(e.target.value)} dir="ltr" />
            </Field>

            <Field label={t.common.notes} className="sm:col-span-2">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </Field>

            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Switch checked={isActive} onCheckedChange={setIsActive} />
              {t.common.active}
            </label>
          </TabsContent>

          <TabsContent value="access" className="space-y-4 pt-4">
            {/*
              What this person may do, in the order a shop owner thinks about
              it: which job, then whether they can sign in, then — only if
              asked for — the nineteen individual switches.

              The role used to sit on the Job tab and the switches were always
              open, which meant the first thing an owner saw here was a wall of
              checkboxes. Nobody reads nineteen checkboxes. They pick a job
              title, and the sentence under it is the promise the app makes
              about what that title means.
            */}
            <Field label={t.settings.role}>
              <Select value={role} onValueChange={(v) => setRole(v as UserRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>{t.settings.roles[r]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <p className="-mt-2 text-sm text-muted-foreground">
              {t.permissions.roleSummary[role]}
            </p>

            <div className="rounded-lg border border-border p-3">
              <StaffLoginPanel
                employeeId={isEdit ? employee.id : null}
                employeeName={fullName}
                defaultPhone={phone}
                role={role}
                hasLogin={Boolean(profileId)}
                loginActive={linkedProfile?.is_active !== false}
                isSelf={profileId === myProfileId}
                shopName={shopName}

              />
            </div>

            {profileId ? (
              <details className="rounded-lg border border-border">
                <summary className="cursor-pointer px-3 py-2.5 text-sm font-medium">
                  {t.permissions.title}
                </summary>

                <div className="space-y-4 border-t border-border p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">{t.permissions.help}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPerms(effectivePermissions(role, {}))}
                    >
                      {t.permissions.resetToRole}
                    </Button>
                  </div>

                  {profileId === myProfileId ? (
                    <InlineNotice tone="info">{t.permissions.selfLock}</InlineNotice>
                  ) : null}

                  {PERMISSION_GROUPS.map((group) => (
                    <div key={group.labelKey} className="rounded-lg border border-border p-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t.nav[group.labelKey as keyof typeof t.nav] ?? group.labelKey}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {group.keys.map((key) => {
                          // Editing your own row: these two cannot be given
                          // back by anyone else, so the database refuses to
                          // remove them. Showing a checkbox that always fails
                          // would just look broken.
                          const locked =
                            profileId === myProfileId && SELF_CRITICAL.includes(key);

                          return (
                            <label
                              key={key}
                              className={cn(
                                'flex items-center gap-2 text-sm',
                                locked && 'text-muted-foreground',
                              )}
                              title={locked ? t.permissions.selfLock : undefined}
                            >
                              <Checkbox
                                checked={perms[key]}
                                disabled={locked}
                                onCheckedChange={(v) =>
                                  setPerms((prev) => ({ ...prev, [key]: Boolean(v) }))
                                }
                              />
                              {t.permissions.keys[key]}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            ) : null}
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button onClick={save} disabled={saving || fullName.trim().length < 2}>
            {saving ? t.common.saving : isEdit ? t.common.saveChanges : t.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
