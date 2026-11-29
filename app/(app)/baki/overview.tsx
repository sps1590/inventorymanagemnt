'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Banknote,
  BellRing,
  CreditCard,
  Download,
  Search,
  TrendingDown,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '@/lib/i18n/provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, Money, PageHeader, StatTile } from '@/components/app/common';
import { downloadCsv, toCsv, cn } from '@/lib/utils';
import type { Customer, VBakiAging, VBakiCollectionDaily } from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

export function BakiOverview({
  aging,
  collections,
  customers,
  notificationsEnabled,
}: {
  aging: VBakiAging[];
  collections: VBakiCollectionDaily[];
  customers: Customer[];
  notificationsEnabled: boolean;
}) {
  const { t, locale, n, money } = useI18n();
  const [query, setQuery] = React.useState('');

  const totals = React.useMemo(
    () =>
      aging.reduce(
        (acc, r) => ({
          due: acc.due + Number(r.total_due ?? 0),
          b0: acc.b0 + Number(r.bucket_0_30 ?? 0),
          b1: acc.b1 + Number(r.bucket_31_60 ?? 0),
          b2: acc.b2 + Number(r.bucket_61_90 ?? 0),
          b3: acc.b3 + Number(r.bucket_90_plus ?? 0),
        }),
        { due: 0, b0: 0, b1: 0, b2: 0, b3: 0 },
      ),
    [aging],
  );

  const todayRow = collections.find(
    (c) => c.collection_date === new Date().toISOString().slice(0, 10),
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return aging;
    return aging.filter((r) =>
      [r.customer_name, r.customer_name_bn, r.phone]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q)),
    );
  }, [aging, query]);

  const chartData = collections.map((c) => ({
    date: c.collection_date
      ? new Date(c.collection_date).toLocaleDateString(dateLocale(locale), {
          day: '2-digit',
          month: 'short',
        })
      : '—',
    [t.baki.joma]: Number(c.collected ?? 0),
    [t.baki.bakiLabel]: Number(c.new_credit ?? 0),
  }));

  const settledCount = customers.filter((c) => Number(c.baki_balance) <= 0).length;

  function exportAging() {
    downloadCsv(
      `baki-aging-${new Date().toISOString().slice(0, 10)}`,
      toCsv(
        aging.map((r) => ({
          customer: r.customer_name,
          phone: r.phone ?? '',
          total_due: r.total_due,
          '0_30': r.bucket_0_30,
          '31_60': r.bucket_31_60,
          '61_90': r.bucket_61_90,
          '90_plus': r.bucket_90_plus,
          oldest_due_days: r.oldest_due_days ?? '',
          days_since_payment: r.days_since_payment ?? '',
        })),
      ),
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.baki.title}
        description={t.baki.subtitle}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportAging} disabled={aging.length === 0}>
              <Download className="size-4" />
              {t.common.export}
            </Button>
            <Button asChild size="sm">
              <Link href="/pos">
                <CreditCard className="size-4" />
                {t.dashboard.newSale}
              </Link>
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.baki.totalDue}
          value={money(totals.due)}
          icon={CreditCard}
          tone={totals.b3 > 0 ? 'danger' : 'warn'}
        />
        <StatTile
          label={t.baki.customerCount}
          value={n(aging.length)}
          hint={`${n(settledCount)} ${t.baki.settled}`}
          icon={Users}
        />
        <StatTile
          label={t.baki.collectedToday}
          value={money(Number(todayRow?.collected ?? 0))}
          hint={`${n(Number(todayRow?.payment_count ?? 0))} ${t.baki.joma}`}
          icon={Banknote}
          tone="ok"
        />
        <StatTile
          label={t.baki.aging90plus}
          value={money(totals.b3)}
          icon={TrendingDown}
          tone={totals.b3 > 0 ? 'danger' : 'default'}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t.baki.collectionLog}</CardTitle>
          </CardHeader>
          <CardContent className="ps-0 pe-3">
            {chartData.length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={16}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={false}
                      width={56}
                      tickFormatter={(v) => `৳${n(Number(v))}`}
                    />
                    <RTooltip
                      formatter={(v: number | string) => money(Number(v))}
                      contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey={t.baki.joma} fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey={t.baki.bakiLabel} fill="#D97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="px-5">
                <EmptyState title={t.baki.ledgerEmpty} icon={Banknote} />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t.baki.aging}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(
              [
                { label: t.baki.aging0_30, value: totals.b0, color: 'bg-ok' },
                { label: t.baki.aging31_60, value: totals.b1, color: 'bg-amber-400' },
                { label: t.baki.aging61_90, value: totals.b2, color: 'bg-warn' },
                { label: t.baki.aging90plus, value: totals.b3, color: 'bg-danger' },
              ] as const
            ).map((bucket) => {
              const pct = totals.due > 0 ? (bucket.value / totals.due) * 100 : 0;
              return (
                <div key={bucket.label}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-muted-foreground">{bucket.label}</span>
                    <span className="font-medium tabular">{money(bucket.value)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full transition-all', bucket.color)}
                      style={{ width: `${Math.max(pct, bucket.value > 0 ? 2 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle>{t.baki.agingReport}</CardTitle>
          <div className="relative w-full max-w-xs">
            <Search
              className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.common.search}
              className="h-9 ps-8"
            />
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {filtered.length === 0 ? (
            <div className="px-5 pb-5">
              <EmptyState title={aging.length === 0 ? t.baki.noDues : t.common.noResults} />
            </div>
          ) : (
            <Table stacked>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.customers.customerName}</TableHead>
                  <TableHead className="text-end">{t.baki.totalDue}</TableHead>
                  <TableHead className="hidden text-end sm:table-cell">
                    {t.baki.aging0_30}
                  </TableHead>
                  <TableHead className="hidden text-end md:table-cell">
                    {t.baki.aging31_60}
                  </TableHead>
                  <TableHead className="hidden text-end md:table-cell">
                    {t.baki.aging61_90}
                  </TableHead>
                  <TableHead className="text-end">{t.baki.aging90plus}</TableHead>
                  <TableHead className="hidden text-end lg:table-cell">
                    {t.baki.lastPayment}
                  </TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => {
                  const overdue = Number(row.bucket_90_plus ?? 0) > 0;
                  return (
                    <TableRow key={row.customer_id} className={cn(overdue && 'bg-danger-soft/30')}>
                      <TableCell>
                        <Link
                          href={`/baki/${row.customer_id}`}
                          className="font-medium hover:underline"
                        >
                          {locale === 'bn' && row.customer_name_bn
                            ? row.customer_name_bn
                            : row.customer_name}
                        </Link>
                        <span className="block text-xs text-muted-foreground">
                          {row.phone ?? '—'}
                        </span>
                      </TableCell>
                      <TableCell className="text-end" data-label={t.baki.totalDue}>
                        <Money value={Number(row.total_due)} className="font-semibold" />
                      </TableCell>
                      <TableCell className="hidden text-end tabular sm:table-cell" data-label={t.baki.aging0_30}>
                        {Number(row.bucket_0_30) > 0 ? money(Number(row.bucket_0_30)) : '—'}
                      </TableCell>
                      <TableCell className="hidden text-end tabular md:table-cell" data-label={t.baki.aging31_60}>
                        {Number(row.bucket_31_60) > 0 ? money(Number(row.bucket_31_60)) : '—'}
                      </TableCell>
                      <TableCell className="hidden text-end tabular md:table-cell" data-label={t.baki.aging61_90}>
                        {Number(row.bucket_61_90) > 0 ? money(Number(row.bucket_61_90)) : '—'}
                      </TableCell>
                      <TableCell className="text-end" data-label={t.baki.aging90plus}>
                        {Number(row.bucket_90_plus) > 0 ? (
                          <Badge variant="danger" size="sm">
                            {money(Number(row.bucket_90_plus))}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-end text-xs text-muted-foreground lg:table-cell" data-label={t.baki.lastPayment}>
                        {row.last_payment_at
                          ? new Date(row.last_payment_at).toLocaleDateString(
                              dateLocale(locale),
                              { day: '2-digit', month: 'short', year: '2-digit' },
                            )
                          : t.baki.never}
                      </TableCell>
                      <TableCell className="text-end">
                        <div className="flex justify-end gap-1">
                          {notificationsEnabled ? (
                            <Button asChild variant="ghost" size="icon-sm" title={t.baki.sendReminder}>
                              <Link href={`/baki/${row.customer_id}?remind=1`}>
                                <BellRing className="size-4" />
                              </Link>
                            </Button>
                          ) : null}
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/baki/${row.customer_id}`}>{t.baki.openLedger}</Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
