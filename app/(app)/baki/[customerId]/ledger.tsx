'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Banknote,
  BellRing,
  CreditCard,
  Phone,
  Printer,
  Receipt as ReceiptIcon,
  Wallet,
} from 'lucide-react';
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
  DialogDescription,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, InlineNotice, Money, PageHeader, StatTile } from '@/components/app/common';
import { ReminderDialog } from '@/components/baki/reminder-dialog';
import { BakiStatement } from '@/components/baki/statement';
import { cn, daysSince } from '@/lib/utils';
import type {
  BakiReminder,
  BakiTransaction,
  Customer,
  PaymentMethod,
  Sale,
} from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

/** Methods a Joma (payment) can be received by. */
const METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'card', 'bank'] as const;

export function CustomerLedger({
  customer,
  transactions,
  sales,
  reminders,
  notificationsEnabled,
  shop,
}: {
  customer: Customer;
  transactions: BakiTransaction[];
  sales: Sale[];
  reminders: BakiReminder[];
  notificationsEnabled: boolean;
  shop: { name: string; phone: string | null; address: string | null };
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();

  const [payOpen, setPayOpen] = React.useState(false);
  const [remindOpen, setRemindOpen] = React.useState(params.get('remind') === '1');
  const [statementOpen, setStatementOpen] = React.useState(false);
  const [amount, setAmount] = React.useState('');
  const [method, setMethod] = React.useState<PaymentMethod>('cash');
  const [reference, setReference] = React.useState('');
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const balance = Number(customer.baki_balance ?? 0);
  const displayName =
    locale === 'bn' && customer.name_bn ? customer.name_bn : customer.name;
  const sinceLastPayment = daysSince(customer.last_payment_at ?? customer.created_at);

  async function recordPayment() {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return;

    setSaving(true);
    const { error } = await createClient().rpc('record_baki_payment', {
      p_customer: customer.id,
      p_amount: value,
      p_method: method,
      p_reference: reference || undefined,
      p_note: note || undefined,
    });
    setSaving(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    toast.success(t.baki.paymentRecorded, money(value));
    setPayOpen(false);
    setAmount('');
    setReference('');
    setNote('');
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Button asChild variant="ghost" size="icon-sm" className="no-print">
              <Link href="/baki" aria-label={t.common.back}>
                <ArrowLeft className="size-4" />
              </Link>
            </Button>
            {displayName}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {customer.phone ? (
              <a
                href={`tel:${customer.phone}`}
                className="inline-flex items-center gap-1 hover:underline"
              >
                <Phone className="size-3.5" aria-hidden />
                {customer.phone}
              </a>
            ) : null}
            {customer.address ? <span>{customer.address}</span> : null}
            {!customer.allow_credit ? (
              <Badge variant="danger" size="sm">
                {t.pos.creditBlocked}
              </Badge>
            ) : null}
          </span>
        }
        actions={
          <>
            <Button
              size="sm"
              onClick={() => {
                setAmount(String(balance));
                setPayOpen(true);
              }}
              disabled={balance <= 0}
            >
              <Banknote className="size-4" />
              {t.baki.recordPayment}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setStatementOpen(true)}>
              <Printer className="size-4" />
              {t.baki.statement}
            </Button>
            <Button
              variant={notificationsEnabled ? 'outline' : 'warn'}
              size="sm"
              onClick={() => setRemindOpen(true)}
            >
              <BellRing className="size-4" />
              {notificationsEnabled ? t.baki.sendReminder : t.baki.previewReminder}
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.baki.totalDue}
          value={money(balance)}
          icon={CreditCard}
          tone={balance > 0 ? 'warn' : 'ok'}
        />
        <StatTile
          label={t.baki.creditLimit}
          value={
            Number(customer.credit_limit) > 0
              ? money(Number(customer.credit_limit))
              : t.baki.noLimit
          }
          icon={Wallet}
        />
        <StatTile
          label={t.baki.lastPayment}
          value={
            customer.last_payment_at
              ? new Date(customer.last_payment_at).toLocaleDateString(
                  dateLocale(locale),
                  { day: '2-digit', month: 'short', year: 'numeric' },
                )
              : t.baki.never
          }
          hint={
            sinceLastPayment !== null
              ? `${n(sinceLastPayment)} ${t.baki.daysSincePayment}`
              : undefined
          }
          icon={Banknote}
        />
        <StatTile
          label={t.customers.totalPurchases}
          value={money(sales.reduce((s, x) => s + Number(x.total ?? 0), 0))}
          hint={`${n(sales.length)} ${t.reports.invoiceCount}`}
          icon={ReceiptIcon}
        />
      </section>

      {balance > 0 && sinceLastPayment !== null && sinceLastPayment > 30 ? (
        <InlineNotice tone="warn" title={t.baki.overdue}>
          {n(sinceLastPayment)} {t.baki.daysSincePayment}
        </InlineNotice>
      ) : null}

      <Tabs defaultValue="ledger">
        <TabsList>
          <TabsTrigger value="ledger">{t.baki.customerLedger}</TabsTrigger>
          <TabsTrigger value="sales">{t.customers.purchaseHistory}</TabsTrigger>
          <TabsTrigger value="reminders">{t.notify.history}</TabsTrigger>
        </TabsList>

        {/* ---------------- Ledger ---------------- */}
        <TabsContent value="ledger">
          <Card>
            <CardContent className="px-0 py-0">
              {transactions.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.baki.ledgerEmpty} icon={CreditCard} />
                </div>
              ) : (
                <Table stacked>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.common.date}</TableHead>
                      <TableHead>{t.common.status}</TableHead>
                      <TableHead className="hidden sm:table-cell">{t.common.note}</TableHead>
                      <TableHead className="text-end">{t.baki.bakiLabel}</TableHead>
                      <TableHead className="text-end">{t.baki.joma}</TableHead>
                      <TableHead className="text-end">{t.baki.runningBalance}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.map((txn) => {
                      const amt = Number(txn.amount);
                      const isPayment = amt < 0;
                      return (
                        <TableRow key={txn.id}>
                          <TableCell className="whitespace-nowrap text-xs">
                            {new Date(txn.occurred_at).toLocaleDateString(
                              dateLocale(locale),
                              { day: '2-digit', month: 'short', year: 'numeric' },
                            )}
                          </TableCell>
                          <TableCell data-label={t.common.status}>
                            <Badge variant={isPayment ? 'ok' : 'warn'} size="sm">
                              {t.baki.txnType[txn.txn_type]}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden max-w-56 truncate text-xs text-muted-foreground sm:table-cell" data-label={t.common.note}>
                            {txn.reference ? (
                              <span className="font-medium">{txn.reference} </span>
                            ) : null}
                            {txn.note}
                          </TableCell>
                          <TableCell className="text-end tabular" data-label={t.baki.bakiLabel}>
                            {!isPayment ? (
                              <span className="font-medium text-warn-fg">{money(amt)}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-end tabular" data-label={t.baki.joma}>
                            {isPayment ? (
                              <span className="font-medium text-ok-fg">{money(-amt)}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-end font-semibold tabular" data-label={t.baki.runningBalance}>
                            {money(Number(txn.balance_after))}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------- Sales ---------------- */}
        <TabsContent value="sales">
          <Card>
            <CardContent className="px-0 py-0">
              {sales.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.common.noData} icon={ReceiptIcon} />
                </div>
              ) : (
                <Table stacked>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.pos.invoiceNo}</TableHead>
                      <TableHead>{t.common.date}</TableHead>
                      <TableHead className="text-end">{t.common.total}</TableHead>
                      <TableHead className="text-end">{t.baki.joma}</TableHead>
                      <TableHead className="text-end">{t.baki.bakiLabel}</TableHead>
                      <TableHead>{t.common.status}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sales.map((sale) => (
                      <TableRow key={sale.id} className={cn(sale.status === 'void' && 'opacity-50')}>
                        <TableCell className="font-mono text-xs">{sale.invoice_no}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs" data-label={t.common.date}>
                          {new Date(sale.sold_at).toLocaleDateString(
                            dateLocale(locale),
                            { day: '2-digit', month: 'short', year: 'numeric' },
                          )}
                        </TableCell>
                        <TableCell className="text-end tabular" data-label={t.common.total}>
                          {money(Number(sale.total))}
                        </TableCell>
                        <TableCell className="text-end tabular" data-label={t.baki.joma}>
                          {money(Number(sale.paid_amount))}
                        </TableCell>
                        <TableCell className="text-end" data-label={t.baki.bakiLabel}>
                          <Money value={Number(sale.due_amount)} className="font-medium" />
                        </TableCell>
                        <TableCell data-label={t.common.status}>
                          <Badge
                            variant={sale.sale_type === 'cash' ? 'ok' : 'warn'}
                            size="sm"
                          >
                            {sale.sale_type === 'cash' ? t.pos.cash : t.pos.credit}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------- Reminders ---------------- */}
        <TabsContent value="reminders">
          <Card>
            <CardContent className="px-0 py-0">
              {reminders.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.notify.noHistory} icon={BellRing} />
                </div>
              ) : (
                <Table stacked>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.common.date}</TableHead>
                      <TableHead>{t.notify.channel}</TableHead>
                      <TableHead>{t.common.status}</TableHead>
                      <TableHead className="hidden md:table-cell">
                        {t.notify.messagePreview}
                      </TableHead>
                      <TableHead className="text-end">{t.baki.totalDue}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reminders.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="whitespace-nowrap text-xs">
                          {new Date(r.created_at).toLocaleDateString(
                            dateLocale(locale),
                            { day: '2-digit', month: 'short' },
                          )}
                        </TableCell>
                        <TableCell className="text-xs capitalize" data-label={t.notify.channel}>{t.notify[r.channel]}</TableCell>
                        <TableCell data-label={t.common.status}>
                          <Badge
                            variant={
                              r.status === 'sent'
                                ? 'ok'
                                : r.status === 'failed'
                                  ? 'danger'
                                  : r.status === 'blocked_unpaid'
                                    ? 'warn'
                                    : 'muted'
                            }
                            size="sm"
                          >
                            {r.status === 'sent'
                              ? t.notify.sent
                              : r.status === 'failed'
                                ? t.notify.failed
                                : r.status === 'blocked_unpaid'
                                  ? t.notify.blockedUnpaid
                                  : r.status === 'queued'
                                    ? t.notify.queued
                                    : t.notify.preview}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden max-w-sm truncate text-xs text-muted-foreground md:table-cell" data-label={t.notify.messagePreview}>
                          {r.rendered_body}
                        </TableCell>
                        <TableCell className="text-end tabular" data-label={t.baki.totalDue}>
                          {money(Number(r.amount_due))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ---------------- Record payment ---------------- */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{t.baki.recordPayment}</DialogTitle>
            <DialogDescription>
              {displayName} · {t.baki.totalDue}: {money(balance)}
            </DialogDescription>
          </DialogHeader>

          <Field label={t.baki.paymentAmount} htmlFor="amount" required>
            <Input
              id="amount"
              type="number"
              inputMode="decimal"
              min={0}
              max={balance}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="text-end text-lg tabular"
              autoFocus
            />
          </Field>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAmount(String(balance))}
            >
              {t.baki.fullPayment}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAmount(String(Math.round(balance / 2)))}
            >
              50%
            </Button>
          </div>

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

          <Field label={`${t.common.note} (${t.common.optional})`} htmlFor="ref">
            <Input
              id="ref"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="TRX / bKash ref"
            />
          </Field>

          <Textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.common.note}
          />

          <DialogFooter>
            <Button variant="outline" onClick={() => setPayOpen(false)} disabled={saving}>
              {t.common.cancel}
            </Button>
            <Button
              onClick={recordPayment}
              loading={saving}
              disabled={!amount || Number(amount) <= 0 || Number(amount) > balance}
            >
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReminderDialog
        open={remindOpen}
        onOpenChange={setRemindOpen}
        customer={customer}
        enabled={notificationsEnabled}
        onSent={() => router.refresh()}
      />

      <Dialog open={statementOpen} onOpenChange={setStatementOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{t.baki.statement}</DialogTitle>
          </DialogHeader>
          <BakiStatement customer={customer} transactions={transactions} shop={shop} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatementOpen(false)}>
              {t.common.close}
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" />
              {t.baki.printStatement}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
