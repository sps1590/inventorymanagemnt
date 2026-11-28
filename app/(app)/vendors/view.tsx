'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Banknote, CalendarDays, Pencil, Phone, Plus, Truck, UserRound } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/input';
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
import { EmptyState, Money, PageHeader, StatTile } from '@/components/app/common';
import type { PaymentMethod, PurchaseInvoice, Vendor } from '@/lib/types/database';

const METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'bank'] as const;

export function VendorsView({
  vendors,
  invoices,
}: {
  vendors: Vendor[];
  invoices: PurchaseInvoice[];
}) {
  const { t, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const [addOpen, setAddOpen] = React.useState(false);
  const [editVendor, setEditVendor] = React.useState<Vendor | null>(null);
  const [payFor, setPayFor] = React.useState<Vendor | null>(null);

  const totalDue = vendors.reduce((s, v) => s + Number(v.current_due ?? 0), 0);
  const purchased = invoices.reduce((s, i) => s + Number(i.total ?? 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.vendors.title}
        description={t.vendors.subtitle}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/vendors/orders">{t.vendors.orders}</Link>
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              {t.vendors.addVendor}
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.vendors.title} value={n(vendors.length)} icon={Truck} />
        <StatTile
          label={t.vendors.currentDue}
          value={money(totalDue)}
          icon={Banknote}
          tone={totalDue > 0 ? 'warn' : 'ok'}
        />
        <StatTile label={t.reports.purchased} value={money(purchased)} />
        <StatTile label={t.vendors.purchases} value={n(invoices.length)} />
      </section>

      {vendors.length === 0 ? (
        <Card>
          <CardContent className="p-5">
            <EmptyState
              title={t.common.noData}
              icon={Truck}
              action={
                <Button size="sm" onClick={() => setAddOpen(true)}>
                  <Plus className="size-4" />
                  {t.vendors.addVendor}
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {vendors.map((v) => {
            const schedule = (v.visit_schedule ?? {}) as { days?: string[]; time?: string };
            return (
              <Card key={v.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{v.company_name}</p>
                      {v.rep_name ? (
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                          <UserRound className="size-3" aria-hidden />
                          {v.rep_name}
                          {v.rep_designation ? (
                            <Badge variant="muted" size="sm">
                              {v.rep_designation}
                            </Badge>
                          ) : null}
                        </p>
                      ) : null}
                    </div>
                    {Number(v.current_due) > 0 ? (
                      <Badge variant="warn">{money(Number(v.current_due))}</Badge>
                    ) : (
                      <Badge variant="ok" size="sm">
                        {t.vendors.paymentStatus.paid}
                      </Badge>
                    )}
                  </div>

                  <dl className="space-y-1 text-xs">
                    {v.rep_phone || v.phone ? (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Phone className="size-3" aria-hidden />
                        <a href={`tel:${v.rep_phone ?? v.phone}`} className="hover:underline">
                          {v.rep_phone ?? v.phone}
                        </a>
                      </div>
                    ) : null}
                    {schedule.days?.length ? (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <CalendarDays className="size-3" aria-hidden />
                        {schedule.days.join(', ')}
                        {schedule.time ? ` · ${schedule.time}` : ''}
                      </div>
                    ) : null}
                  </dl>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setPayFor(v)}
                      disabled={Number(v.current_due) <= 0}
                    >
                      <Banknote className="size-4" />
                      {t.vendors.recordPayment}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditVendor(v)}>
                      <Pencil className="size-4" />
                      <span className="sr-only">{t.common.edit}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AddVendorDialog
        key={editVendor?.id ?? 'new'}
        vendor={editVendor}
        open={addOpen || editVendor !== null}
        onOpenChange={(o) => {
          if (!o) {
            setAddOpen(false);
            setEditVendor(null);
          }
        }}
        onSaved={() => {
          toast.success(editVendor ? t.common.updated : t.common.created);
          setAddOpen(false);
          setEditVendor(null);
          router.refresh();
        }}
      />

      <PayVendorDialog
        vendor={payFor}
        onClose={() => setPayFor(null)}
        onSaved={() => {
          toast.success(t.baki.paymentRecorded);
          setPayFor(null);
          router.refresh();
        }}
      />
    </div>
  );
}

function AddVendorDialog({
  vendor,
  open,
  onOpenChange,
  onSaved,
}: {
  vendor: Vendor | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const isEdit = vendor !== null;

  const [company, setCompany] = React.useState(vendor?.company_name ?? '');
  const [rep, setRep] = React.useState(vendor?.rep_name ?? '');
  const [repPhone, setRepPhone] = React.useState(vendor?.rep_phone ?? '');
  const [designation, setDesignation] = React.useState(vendor?.rep_designation ?? 'MR');
  const [phone, setPhone] = React.useState(vendor?.phone ?? '');
  const [address, setAddress] = React.useState(vendor?.address ?? '');
  const [terms, setTerms] = React.useState(String(vendor?.payment_terms_days ?? 0));
  const [visitNote, setVisitNote] = React.useState(vendor?.visit_note ?? '');
  const [saving, setSaving] = React.useState(false);

  async function save() {
    if (company.trim().length < 2) return;
    setSaving(true);

    const supabase = createClient();
    const payload = {
      company_name: company.trim(),
      rep_name: rep.trim() || null,
      rep_phone: repPhone.trim() || null,
      rep_designation: designation || null,
      phone: phone.trim() || null,
      address: address.trim() || null,
      payment_terms_days: Number(terms) || 0,
      visit_note: visitNote.trim() || null,
    };

    const { error } = isEdit
      ? await supabase.from('vendors').update(payload as never).eq('id', vendor.id)
      : await supabase.from('vendors').insert(payload as never);

    setSaving(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    onOpenChange(false);
    setCompany('');
    setRep('');
    setRepPhone('');
    setPhone('');
    setAddress('');
    setVisitNote('');
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? t.common.edit : t.vendors.addVendor}</DialogTitle>
        </DialogHeader>

        <Field label={t.vendors.companyName} required>
          <Input value={company} onChange={(e) => setCompany(e.target.value)} autoFocus />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t.vendors.repName}>
            <Input value={rep} onChange={(e) => setRep(e.target.value)} />
          </Field>
          <Field label={t.vendors.repDesignation}>
            <Select value={designation} onValueChange={setDesignation}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MR">MR</SelectItem>
                <SelectItem value="SR">SR</SelectItem>
                <SelectItem value="Agent">Agent</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={t.vendors.repPhone}>
            <Input value={repPhone} onChange={(e) => setRepPhone(e.target.value)} type="tel" />
          </Field>
          <Field label={t.common.phone}>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" />
          </Field>
          <Field label={t.vendors.paymentTerms}>
            <Input
              type="number"
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="text-end tabular"
            />
          </Field>
        </div>

        <Field label={t.common.address}>
          <Textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>

        <Field label={t.vendors.visitNote}>
          <Input
            value={visitNote}
            onChange={(e) => setVisitNote(e.target.value)}
            placeholder="Visits Saturday mornings"
          />
        </Field>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button onClick={save} loading={saving} disabled={company.trim().length < 2}>
            {t.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayVendorDialog({
  vendor,
  onClose,
  onSaved,
}: {
  vendor: Vendor | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const toast = useToast();

  const [amount, setAmount] = React.useState('');
  const [method, setMethod] = React.useState<PaymentMethod>('cash');
  const [reference, setReference] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (vendor) setAmount(String(vendor.current_due ?? ''));
  }, [vendor]);

  async function save() {
    if (!vendor) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return;

    setSaving(true);
    const { error } = await createClient()
      .from('vendor_payments')
      .insert({
        vendor_id: vendor.id,
        amount: value,
        method,
        reference: reference.trim() || null,
      } as never);
    setSaving(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    setAmount('');
    setReference('');
    onSaved();
  }

  return (
    <Dialog open={vendor !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t.vendors.recordPayment}</DialogTitle>
        </DialogHeader>

        {vendor ? (
          <p className="text-sm text-muted-foreground">
            {vendor.company_name} · {t.vendors.currentDue}:{' '}
            <Money value={Number(vendor.current_due)} className="font-medium" />
          </p>
        ) : null}

        <Field label={t.baki.paymentAmount} required>
          <Input
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="text-end text-lg tabular"
            autoFocus
          />
        </Field>

        <Field label={t.pos.paymentMethod}>
          <div className="grid grid-cols-3 gap-1.5">
            {METHODS.map((m) => (
              <Button
                key={m}
                type="button"
                variant={method === m ? 'default' : 'outline'}
                size="sm"
                onClick={() => setMethod(m)}
                className="text-xs"
              >
                {t.pos[m]}
              </Button>
            ))}
          </div>
        </Field>

        <Field label={`${t.common.note} (${t.common.optional})`}>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button onClick={save} loading={saving} disabled={!amount || Number(amount) <= 0}>
            {t.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
