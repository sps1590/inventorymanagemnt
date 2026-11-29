'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, Pencil, Plus, Tags, Trash2, TrendingDown, Wallet } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/misc';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, InlineNotice, Money, PageHeader, StatTile } from '@/components/app/common';
import { can } from '@/lib/auth/permissions';
import { dateLocale } from '@/lib/i18n/locales';
import type {
  Employee,
  Expense,
  ExpenseCategory,
  Permissions,
  UserRole,
} from '@/lib/types/database';

const PAYMENT_METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'card', 'bank'] as const;

function monthKey(d: string | Date): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function ExpensesView({
  expenses,
  categories,
  employees,
  myRole,
  myPermissions,
}: {
  expenses: Expense[];
  categories: ExpenseCategory[];
  employees: Employee[];
  myRole: UserRole;
  myPermissions: Record<string, boolean>;
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const perms = myPermissions as Permissions;
  const mayView = can(myRole, perms, 'expenses.view');
  const mayManage = can(myRole, perms, 'expenses.manage');

  const [editing, setEditing] = React.useState<Expense | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [categoriesOpen, setCategoriesOpen] = React.useState(false);

  const byId = React.useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const now = new Date();
  const thisMonth = monthKey(now);
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonth = monthKey(prev);

  const totals = React.useMemo(() => {
    let current = 0;
    let previous = 0;
    const perCategory = new Map<string, number>();

    for (const e of expenses) {
      const amount = Number(e.amount) || 0;
      const key = monthKey(e.spent_at);
      if (key === thisMonth) {
        current += amount;
        const cid = e.category_id ?? 'none';
        perCategory.set(cid, (perCategory.get(cid) ?? 0) + amount);
      } else if (key === lastMonth) {
        previous += amount;
      }
    }

    const ranked = [...perCategory.entries()].sort((a, b) => b[1] - a[1]);
    return { current, previous, ranked };
  }, [expenses, thisMonth, lastMonth]);

  function categoryName(id: string | null): string {
    if (!id) return t.common.none;
    const c = byId.get(id);
    if (!c) return t.common.none;
    return locale === 'bn' ? c.name_bn : c.name_en;
  }

  if (!mayView) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.expenses.title} description={t.expenses.subtitle} />
        <InlineNotice tone="info">{t.common.noPermission}</InlineNotice>
      </div>
    );
  }

  const biggest = totals.ranked[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.expenses.title}
        description={t.expenses.subtitle}
        actions={
          mayManage ? (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setCategoriesOpen(true)}>
                <Tags className="size-4" />
                {t.expenses.manageCategories}
              </Button>
              <Button onClick={() => setAdding(true)}>
                <Plus className="size-4" />
                {t.expenses.add}
              </Button>
            </div>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={t.expenses.thisMonth}
          value={money(totals.current)}
          icon={Wallet}
          tone={totals.current > totals.previous ? 'warn' : 'default'}
        />
        <StatTile
          label={t.expenses.lastMonth}
          value={money(totals.previous)}
          icon={CalendarDays}
        />
        <StatTile
          label={t.expenses.biggest}
          value={biggest ? categoryName(biggest[0] === 'none' ? null : biggest[0]) : '—'}
          hint={biggest ? money(biggest[1]) : undefined}
          icon={TrendingDown}
        />
      </div>

      <InlineNotice tone="info">{t.expenses.notStock}</InlineNotice>

      {totals.ranked.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t.expenses.byCategory}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {totals.ranked.slice(0, 8).map(([cid, amount]) => {
              const share = totals.current > 0 ? (amount / totals.current) * 100 : 0;
              return (
                <div key={cid} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span>{categoryName(cid === 'none' ? null : cid)}</span>
                    <span className="tabular font-medium">
                      <Money value={amount} />
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(share, 2)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {expenses.length === 0 ? (
            <EmptyState icon={Wallet} title={t.expenses.noExpenses} />
          ) : (
            <Table stacked>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.expenses.spentAt}</TableHead>
                  <TableHead>{t.expenses.category}</TableHead>
                  <TableHead>{t.expenses.paidTo}</TableHead>
                  <TableHead className="text-end">{t.common.amount}</TableHead>
                  <TableHead className="text-end">{t.common.actions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap" data-label={t.expenses.spentAt}>
                      {new Date(e.spent_at).toLocaleDateString(dateLocale(locale), {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </TableCell>
                    <TableCell data-label={t.expenses.category}>
                      <Badge variant="secondary">{categoryName(e.category_id)}</Badge>
                    </TableCell>
                    <TableCell data-label={t.expenses.paidTo}>
                      <div>{e.paid_to || '—'}</div>
                      {e.note ? (
                        <div className="text-xs text-muted-foreground">{e.note}</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-end tabular font-medium" data-label={t.common.amount}>
                      <Money value={Number(e.amount)} />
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

      <ExpenseDialog
        key={editing?.id ?? (adding ? 'new' : 'closed')}
        open={adding || editing !== null}
        expense={editing}
        categories={categories.filter((c) => c.is_active)}
        employees={employees}
        onOpenChange={(v) => {
          if (!v) {
            setAdding(false);
            setEditing(null);
          }
        }}
        onSaved={(message) => {
          setAdding(false);
          setEditing(null);
          router.refresh();
          toast.success(message);
        }}
      />

      <CategoriesDialog
        open={categoriesOpen}
        categories={categories}
        onOpenChange={setCategoriesOpen}
        onChanged={() => router.refresh()}
      />
    </div>
  );
}

function ExpenseDialog({
  open,
  expense,
  categories,
  employees,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  expense: Expense | null;
  categories: ExpenseCategory[];
  employees: Employee[];
  onOpenChange: (v: boolean) => void;
  onSaved: (message: string) => void;
}) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const isEdit = expense !== null;

  const today = new Date().toISOString().slice(0, 10);
  const salaryCategory = categories.find((c) => c.code === 'salary');

  const [amount, setAmount] = React.useState(
    expense ? String(expense.amount) : '',
  );
  const [spentAt, setSpentAt] = React.useState(expense?.spent_at ?? today);
  const [categoryId, setCategoryId] = React.useState(
    expense?.category_id ?? categories[0]?.id ?? '',
  );
  const [method, setMethod] = React.useState(expense?.payment_method ?? 'cash');
  const [paidTo, setPaidTo] = React.useState(expense?.paid_to ?? '');
  const [reference, setReference] = React.useState(expense?.reference_no ?? '');
  const [note, setNote] = React.useState(expense?.note ?? '');
  const [employeeId, setEmployeeId] = React.useState(expense?.employee_id ?? '');
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const isSalary = Boolean(salaryCategory && categoryId === salaryCategory.id);

  async function save() {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return;
    setSaving(true);

    const supabase = createClient();
    const payload = {
      amount: value,
      spent_at: spentAt,
      category_id: categoryId || null,
      payment_method: method,
      paid_to: paidTo.trim() || null,
      reference_no: reference.trim() || null,
      note: note.trim() || null,
      employee_id: isSalary && employeeId ? employeeId : null,
    };

    const { error } = isEdit
      ? await supabase.from('expenses').update(payload as never).eq('id', expense.id)
      : await supabase.from('expenses').insert(payload as never);

    setSaving(false);
    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    onSaved(isEdit ? t.common.updated : t.common.created);
  }

  async function remove() {
    if (!expense) return;
    setDeleting(true);
    const { error } = await createClient().from('expenses').delete().eq('id', expense.id);
    setDeleting(false);
    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    onSaved(t.common.deleted);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? t.expenses.edit : t.expenses.add}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.common.amount} required>
            <Input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
              dir="ltr"
            />
          </Field>

          <Field label={t.expenses.spentAt} required>
            <Input
              type="date"
              value={spentAt}
              max={today}
              onChange={(e) => setSpentAt(e.target.value)}
            />
          </Field>

          <Field label={t.expenses.category} required className="sm:col-span-2">
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {locale === 'bn' ? c.name_bn : c.name_en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {isSalary ? (
            <Field label={t.expenses.linkEmployee} className="sm:col-span-2">
              <Select
                value={employeeId || 'none'}
                onValueChange={(v) => setEmployeeId(v === 'none' ? '' : v)}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t.common.none}</SelectItem>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}

          <Field label={t.pos.paymentMethod}>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m} value={m}>{t.pos[m]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label={t.expenses.paidTo}>
            <Input value={paidTo} onChange={(e) => setPaidTo(e.target.value)} />
          </Field>

          <Field label={t.expenses.reference} className="sm:col-span-2">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} dir="ltr" />
          </Field>

          <Field label={t.common.note} className="sm:col-span-2">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
          </Field>
        </div>

        <DialogFooter className="sm:justify-between">
          {isEdit ? (
            <Button variant="ghost" onClick={remove} disabled={deleting}>
              <Trash2 className="size-4" />
              {t.common.delete}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button onClick={save} disabled={saving || !(Number(amount) > 0)}>
              {saving ? t.common.saving : isEdit ? t.common.saveChanges : t.common.save}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CategoriesDialog({
  open,
  categories,
  onOpenChange,
  onChanged,
}: {
  open: boolean;
  categories: ExpenseCategory[];
  onOpenChange: (v: boolean) => void;
  onChanged: () => void;
}) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [nameEn, setNameEn] = React.useState('');
  const [nameBn, setNameBn] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  async function add() {
    const label = nameEn.trim();
    if (label.length < 2) return;
    setSaving(true);

    const code = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const { error } = await createClient().from('expense_categories').insert({
      code: code || `cat_${Date.now()}`,
      name_en: label,
      name_bn: nameBn.trim() || label,
      is_system: false,
      sort_order: 500,
    } as never);

    setSaving(false);
    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    setNameEn('');
    setNameBn('');
    onChanged();
  }

  async function toggle(category: ExpenseCategory, active: boolean) {
    const { error } = await createClient()
      .from('expense_categories')
      .update({ is_active: active } as never)
      .eq('id', category.id);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    onChanged();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{t.expenses.manageCategories}</DialogTitle>
        </DialogHeader>

        <InlineNotice tone="info">{t.expenses.categoryHelp}</InlineNotice>

        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label={t.common.name}>
            <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </Field>
          <Field label={`${t.common.name} (বাংলা)`}>
            <Input value={nameBn} onChange={(e) => setNameBn(e.target.value)} />
          </Field>
          <Button onClick={add} disabled={saving || nameEn.trim().length < 2}>
            <Plus className="size-4" />
            {t.expenses.addCategory}
          </Button>
        </div>

        <div className="max-h-80 space-y-1 overflow-y-auto">
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
            >
              <div>
                <div className="text-sm font-medium">
                  {locale === 'bn' ? c.name_bn : c.name_en}
                </div>
                <div className="text-xs text-muted-foreground" dir="ltr">{c.code}</div>
              </div>
              <Switch
                checked={c.is_active}
                onCheckedChange={(v) => toggle(c, Boolean(v))}
              />
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>{t.common.close}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
