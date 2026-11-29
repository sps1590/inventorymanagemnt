'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CreditCard, Pencil, Phone, Plus, Search, Users } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/misc';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, Money, PageHeader, StatTile } from '@/components/app/common';
import type { Customer } from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

export function CustomersView({
  customers,
  defaultCreditLimit,
}: {
  customers: Customer[];
  defaultCreditLimit: number;
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(false);
  // null while adding; the row being changed while editing.
  const [editing, setEditing] = React.useState<Customer | null>(null);

  const [name, setName] = React.useState('');
  const [nameBn, setNameBn] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [limit, setLimit] = React.useState(String(defaultCreditLimit || ''));
  const [allowCredit, setAllowCredit] = React.useState(true);
  const [notes, setNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      [c.name, c.name_bn, c.phone, c.email]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q)),
    );
  }, [customers, query]);

  const totalDue = customers.reduce((s, c) => s + Number(c.baki_balance ?? 0), 0);
  const withDue = customers.filter((c) => Number(c.baki_balance) > 0).length;

  function openAdd() {
    setEditing(null);
    setName('');
    setNameBn('');
    setPhone('');
    setEmail('');
    setAddress('');
    setLimit(String(defaultCreditLimit || ''));
    setAllowCredit(true);
    setNotes('');
    setOpen(true);
  }

  function openEdit(c: Customer) {
    setEditing(c);
    setName(c.name ?? '');
    setNameBn(c.name_bn ?? '');
    setPhone(c.phone ?? '');
    setEmail(c.email ?? '');
    setAddress(c.address ?? '');
    setLimit(Number(c.credit_limit) > 0 ? String(c.credit_limit) : '');
    setAllowCredit(c.allow_credit);
    setNotes(c.notes ?? '');
    setOpen(true);
  }

  async function save() {
    if (name.trim().length < 2) return;
    setSaving(true);

    const supabase = createClient();
    const payload = {
      name: name.trim(),
      name_bn: nameBn.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      address: address.trim() || null,
      credit_limit: Number(limit) || 0,
      allow_credit: allowCredit,
      notes: notes.trim() || null,
    };

    const { error } = editing
      ? await supabase.from('customers').update(payload as never).eq('id', editing.id)
      : await supabase.from('customers').insert(payload as never);

    setSaving(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    setOpen(false);
    toast.success(editing ? t.common.updated : t.common.created);
    setEditing(null);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.customers.title}
        actions={
          <Button size="sm" onClick={openAdd}>
            <Plus className="size-4" />
            {t.customers.addCustomer}
          </Button>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.customers.title} value={n(customers.length)} icon={Users} />
        <StatTile
          label={t.baki.totalDue}
          value={money(totalDue)}
          icon={CreditCard}
          tone={totalDue > 0 ? 'warn' : 'ok'}
          href="/baki"
        />
        <StatTile label={t.dashboard.bakiCustomers} value={n(withDue)} />
        <StatTile label={t.baki.settled} value={n(customers.length - withDue)} tone="ok" />
      </section>

      <div className="relative max-w-md">
        <Search
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.common.search}
          className="ps-9"
        />
      </div>

      <Card>
        <CardContent className="px-0 py-0">
          {filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={customers.length === 0 ? t.customers.noCustomers : t.common.noResults}
                icon={Users}
                action={
                  customers.length === 0 ? (
                    <Button size="sm" onClick={openAdd}>
                      <Plus className="size-4" />
                      {t.customers.addCustomer}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <Table stacked>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.customers.customerName}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t.common.phone}</TableHead>
                  <TableHead className="text-end">{t.customers.bakiBalance}</TableHead>
                  <TableHead className="hidden text-end md:table-cell">
                    {t.baki.creditLimit}
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">{t.baki.lastPayment}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <span className="block font-medium">
                        {locale === 'bn' && c.name_bn ? c.name_bn : c.name}
                      </span>
                      {!c.allow_credit ? (
                        <Badge variant="danger" size="sm">
                          {t.pos.creditBlocked}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell" data-label={t.common.phone}>
                      {c.phone ? (
                        <a
                          href={`tel:${c.phone}`}
                          className="inline-flex items-center gap-1 text-sm hover:underline"
                        >
                          <Phone className="size-3" aria-hidden />
                          {c.phone}
                        </a>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-end" data-label={t.customers.bakiBalance}>
                      <Money value={Number(c.baki_balance)} className="font-semibold" />
                    </TableCell>
                    <TableCell className="hidden text-end tabular md:table-cell" data-label={t.baki.creditLimit}>
                      {Number(c.credit_limit) > 0 ? money(Number(c.credit_limit)) : t.baki.noLimit}
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground lg:table-cell" data-label={t.baki.lastPayment}>
                      {c.last_payment_at
                        ? new Date(c.last_payment_at).toLocaleDateString(
                            dateLocale(locale),
                            { day: '2-digit', month: 'short', year: '2-digit' },
                          )
                        : t.baki.never}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                          <Pencil className="size-4" />
                          <span className="sr-only">{t.common.edit}</span>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/baki/${c.id}`}>{t.baki.openLedger}</Link>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t.customers.editCustomer : t.customers.addCustomer}</DialogTitle>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.customers.customerName} required className="sm:col-span-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </Field>
            <Field label={`${t.common.name} (বাংলা)`}>
              <Input value={nameBn} onChange={(e) => setNameBn(e.target.value)} />
            </Field>
            <Field label={t.common.phone}>
              <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label={t.common.email}>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t.baki.creditLimit} help={t.baki.noLimit}>
              <Input
                type="number"
                inputMode="decimal"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
                className="text-end tabular"
              />
            </Field>
          </div>

          <Field label={t.common.address}>
            <Textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>

          <label className="flex items-center gap-2.5 text-sm">
            <Checkbox
              checked={allowCredit}
              onCheckedChange={(c) => setAllowCredit(c === true)}
            />
            {t.baki.allowCredit}
          </label>

          <Textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t.common.notes}
          />

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              {t.common.cancel}
            </Button>
            <Button onClick={save} loading={saving} disabled={name.trim().length < 2}>
              {editing ? t.common.saveChanges : t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
