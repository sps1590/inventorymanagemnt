'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Banknote,
  Boxes,
  CalendarClock,
  CreditCard,
  Package,
  PackageX,
  Receipt,
  ScanLine,
  ShoppingCart,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '@/lib/i18n/provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, InlineNotice, Money, PageHeader, StatTile } from '@/components/app/common';
import { cn } from '@/lib/utils';
import type {
  Alert,
  DashboardSummary,
  VBakiAging,
  VSalesDaily,
  VTopProducts,
} from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

/* Chart palette — emerald primary, amber warning, rose danger, slate neutral */
const C = {
  primary: '#0F766E',
  primarySoft: '#5EEAD4',
  emerald: '#059669',
  amber: '#D97706',
  amberSoft: '#FCD34D',
  rose: '#E11D48',
  roseSoft: '#FDA4AF',
  slate: '#94A3B8',
  sky: '#0EA5E9',
};

export function DashboardView({
  summary,
  sales,
  topProducts,
  aging,
  alerts,
  permissions,
}: {
  summary: DashboardSummary | null;
  sales: VSalesDaily[];
  topProducts: VTopProducts[];
  aging: VBakiAging[];
  alerts: Alert[];
  permissions: Record<string, boolean>;
}) {
  const { t, locale, n, money } = useI18n();

  /*
    The dashboard shows the shop's money, and not everyone who signs in is
    allowed to see it.

    Until staff could have their own logins this was moot — the only person
    on the dashboard was the owner. Now a salesman has one, and a salesman
    who can be shown the day's profit and the full Baki book has been told
    the two things his role explicitly withholds everywhere else. RLS still
    decides what the server will hand over; this decides what is put on
    screen, so the page does not go quiet in a way that looks broken.
  */
  const seeProfit = permissions['reports.pnl'] === true;
  const seeBaki = permissions['baki.view'] === true;
  const seeStock = permissions['inventory.view'] === true;

  const inv = summary?.inventory;
  const today = summary?.today;
  const month = summary?.month;
  const baki = summary?.baki;
  const bakiToday = summary?.baki_today;
  const expiry = summary?.expiry;
  const vendors = summary?.vendors;

  const dateFmt = (d: string | null) =>
    d
      ? new Date(d).toLocaleDateString(dateLocale(locale), {
          day: '2-digit',
          month: 'short',
        })
      : '—';

  const salesSeries = sales.map((row) => ({
    date: dateFmt(row.sale_date),
    [t.reports.revenue]: Number(row.gross_sales),
    [t.reports.grossProfit]: Number(row.gross_profit),
    [t.dashboard.creditGiven]: Number(row.credit_given),
  }));

  const agingSeries = [
    { name: t.baki.aging0_30, value: Number(baki?.bucket_0_30 ?? 0), fill: C.emerald },
    { name: t.baki.aging31_60, value: Number(baki?.bucket_31_60 ?? 0), fill: C.amberSoft },
    { name: t.baki.aging61_90, value: Number(baki?.bucket_61_90 ?? 0), fill: C.amber },
    { name: t.baki.aging90plus, value: Number(baki?.bucket_90_plus ?? 0), fill: C.rose },
  ].filter((s) => s.value > 0);

  const expirySeries = [
    { name: t.alerts.expiredAlert, value: Number(expiry?.expired ?? 0), fill: C.rose },
    { name: t.alerts.legend30, value: Number(expiry?.days_30 ?? 0), fill: C.roseSoft },
    { name: t.alerts.legend60, value: Number(expiry?.days_60 ?? 0), fill: C.amber },
    { name: t.alerts.legend90, value: Number(expiry?.days_90 ?? 0), fill: C.amberSoft },
  ];

  const topSeries = topProducts.map((p) => ({
    name: p.product_name.length > 16 ? `${p.product_name.slice(0, 15)}…` : p.product_name,
    [t.reports.revenue]: Number(p.revenue),
    [t.reports.profit]: Number(p.profit),
  }));

  const hasSales = sales.some((s) => Number(s.gross_sales) > 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.dashboard.title}
        description={t.dashboard.greeting}
        actions={
          <>
            <Button asChild size="sm">
              <Link href="/pos">
                <ShoppingCart className="size-4" />
                {t.dashboard.newSale}
              </Link>
            </Button>
            {seeBaki ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/baki">
                  <CreditCard className="size-4" />
                  {t.dashboard.collectBaki}
                </Link>
              </Button>
            ) : null}
            <Button asChild size="sm" variant="outline">
              <Link href="/stock-in">
                <ScanLine className="size-4" />
                {t.dashboard.scanInvoice}
              </Link>
            </Button>
          </>
        }
      />

      {/* ---------------- Today ---------------- */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.dashboard.todaySales}
          value={money(Number(today?.gross_sales ?? 0))}
          hint={`${n(Number(today?.invoice_count ?? 0))} ${t.reports.invoiceCount}`}
          icon={Receipt}
          tone="ok"
        />
        {seeProfit ? (
        <StatTile
          label={t.dashboard.todayProfit}
          value={money(Number(today?.gross_profit ?? 0))}
          hint={`${t.dashboard.avgBasket}: ${money(Number(today?.avg_basket ?? 0))}`}
          icon={TrendingUp}
        />
        ) : null}
        {seeBaki ? (
        <>
        <StatTile
          label={t.dashboard.totalReceivable}
          value={money(Number(baki?.total_receivable ?? 0))}
          hint={`${n(Number(baki?.customer_count ?? 0))} ${t.dashboard.bakiCustomers}`}
          icon={CreditCard}
          tone={Number(baki?.bucket_90_plus ?? 0) > 0 ? 'danger' : 'warn'}
          href="/baki"
        />
        <StatTile
          label={t.dashboard.bakiCollectedToday}
          value={money(Number(bakiToday?.collected ?? 0))}
          hint={`${n(Number(bakiToday?.payment_count ?? 0))} ${t.baki.joma}`}
          icon={Banknote}
          tone="ok"
          href="/baki"
        />
        </>
        ) : null}
      </section>

      {/* ---------------- Inventory ---------------- */}
      {seeStock ? (
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.dashboard.stockValue}
          value={money(Number(inv?.stock_value_cost ?? 0))}
          hint={`${t.dashboard.stockValueRetail}: ${money(Number(inv?.stock_value_retail ?? 0))}`}
          icon={Boxes}
          href="/inventory/products"
        />
        <StatTile
          label={t.dashboard.totalSkus}
          value={n(Number(inv?.total_skus ?? 0))}
          icon={Package}
          href="/inventory/products"
        />
        <StatTile
          label={t.dashboard.lowStock}
          value={n(Number(inv?.low_stock_count ?? 0))}
          hint={`${t.dashboard.outOfStock}: ${n(Number(inv?.out_of_stock_count ?? 0))}`}
          icon={PackageX}
          tone={Number(inv?.low_stock_count ?? 0) > 0 ? 'warn' : 'default'}
          href="/inventory/reorder"
        />
        <StatTile
          label={t.dashboard.expiringSoon}
          value={n(Number(expiry?.days_30 ?? 0) + Number(expiry?.expired ?? 0))}
          hint={`${t.dashboard.valueAtRisk}: ${money(Number(expiry?.value_at_risk ?? 0))}`}
          icon={CalendarClock}
          tone={Number(expiry?.expired ?? 0) > 0 ? 'danger' : 'warn'}
          href="/inventory/alerts"
        />
      </section>
      ) : null}

      {Number(expiry?.expired ?? 0) > 0 ? (
        <InlineNotice tone="danger" title={t.alerts.expiredAlert}>
          {n(Number(expiry?.expired ?? 0))} {t.inventory.batches} —{' '}
          <Link href="/inventory/alerts" className="font-medium underline underline-offset-2">
            {t.common.viewAll}
          </Link>
        </InlineNotice>
      ) : null}

      {/* ---------------- Charts ---------------- */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle>{t.dashboard.salesTrend}</CardTitle>
          </CardHeader>
          <CardContent className="ps-0 pe-3">
            {hasSales ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={salesSeries} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                    <defs>
                      <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C.primary} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={C.primary} stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gProfit" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C.emerald} stopOpacity={0.3} />
                        <stop offset="100%" stopColor={C.emerald} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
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
                      contentStyle={{
                        borderRadius: 10,
                        border: '1px solid #E2E8F0',
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey={t.reports.revenue}
                      stroke={C.primary}
                      strokeWidth={2}
                      fill="url(#gRev)"
                    />
                    {seeProfit ? (
                      <Area
                        type="monotone"
                        dataKey={t.reports.grossProfit}
                        stroke={C.emerald}
                        strokeWidth={2}
                        fill="url(#gProfit)"
                      />
                    ) : null}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="px-5">
                <EmptyState
                  title={t.dashboard.noSalesYet}
                  icon={ShoppingCart}
                  action={
                    <Button asChild size="sm">
                      <Link href="/pos">{t.dashboard.newSale}</Link>
                    </Button>
                  }
                />
              </div>
            )}
          </CardContent>
        </Card>

        {seeBaki ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t.dashboard.bakiAging}</CardTitle>
          </CardHeader>
          <CardContent>
            {agingSeries.length > 0 ? (
              <>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={agingSeries}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={46}
                        outerRadius={70}
                        paddingAngle={2}
                      >
                        {agingSeries.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Pie>
                      <RTooltip formatter={(v: number | string) => money(Number(v))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {agingSeries.map((s) => (
                    <li key={s.name} className="flex items-center gap-2 text-xs">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ background: s.fill }}
                        aria-hidden
                      />
                      <span className="flex-1 text-muted-foreground">{s.name}</span>
                      <span className="font-medium tabular">{money(s.value)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState title={t.baki.noDues} icon={CreditCard} />
            )}
          </CardContent>
        </Card>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle>{t.dashboard.topProducts}</CardTitle>
          </CardHeader>
          <CardContent className="ps-0 pe-3">
            {topSeries.length > 0 ? (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topSeries} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={false}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      height={48}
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
                    <Bar dataKey={t.reports.revenue} fill={C.primary} radius={[4, 4, 0, 0]} />
                    {seeProfit ? (
                      <Bar dataKey={t.reports.profit} fill={C.primarySoft} radius={[4, 4, 0, 0]} />
                    ) : null}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="px-5">
                <EmptyState title={t.common.noData} icon={Package} />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t.dashboard.expiryBreakdown}</CardTitle>
          </CardHeader>
          <CardContent className="ps-0 pe-3">
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={expirySeries}
                  layout="vertical"
                  margin={{ top: 4, right: 12, bottom: 4, left: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    width={74}
                    tickLine={false}
                    axisLine={false}
                  />
                  <RTooltip
                    formatter={(v: number | string) => n(Number(v))}
                    contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                    {expirySeries.map((e) => (
                      <Cell key={e.name} fill={e.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="px-5">
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href="/inventory/alerts">{t.common.viewAll}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* ---------------- Alerts + top debtors ---------------- */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle>{t.dashboard.openAlerts}</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/inventory/alerts">{t.common.viewAll}</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {alerts.length === 0 ? (
              <EmptyState title={t.alerts.noAlerts} icon={AlertTriangle} />
            ) : (
              <ul className="divide-y divide-border">
                {alerts.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 py-2.5 first:pt-0">
                    <span
                      className={cn(
                        'mt-1 size-2 shrink-0 rounded-full',
                        a.severity === 'critical'
                          ? 'bg-danger'
                          : a.severity === 'warning'
                            ? 'bg-warn'
                            : 'bg-sky',
                      )}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{a.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{a.message}</p>
                    </div>
                    <Badge
                      variant={
                        a.severity === 'critical'
                          ? 'danger'
                          : a.severity === 'warning'
                            ? 'warn'
                            : 'info'
                      }
                      size="sm"
                    >
                      {t.alerts.severity[a.severity]}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {seeBaki ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle>{t.baki.agingReport}</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/baki">{t.common.viewAll}</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {aging.length === 0 ? (
              <EmptyState title={t.baki.noDues} icon={Users} />
            ) : (
              <ul className="divide-y divide-border">
                {aging.map((c) => (
                  <li key={c.customer_id} className="flex items-center gap-3 py-2.5 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/baki/${c.customer_id}`}
                        className="truncate text-sm font-medium hover:underline"
                      >
                        {locale === 'bn' && c.customer_name_bn
                          ? c.customer_name_bn
                          : c.customer_name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {c.phone ?? '—'} ·{' '}
                        {c.oldest_due_days !== null
                          ? `${n(c.oldest_due_days)} ${t.common.days}`
                          : '—'}
                      </p>
                    </div>
                    <Money value={Number(c.total_due)} className="text-sm font-semibold" />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        ) : null}
      </section>

      {seeProfit && vendors && Number(vendors.total_due) > 0 ? (
        <InlineNotice tone="warn" title={t.dashboard.vendorDue}>
          {money(Number(vendors.total_due))} · {n(Number(vendors.vendor_count))}{' '}
          {t.nav.vendors} —{' '}
          <Link href="/vendors" className="font-medium underline underline-offset-2">
            {t.common.viewAll}
          </Link>
        </InlineNotice>
      ) : null}

      {month && seeProfit ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t.reports.pnlReport}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="stat-label">{t.reports.netRevenue}</p>
              <p className="mt-0.5 text-lg font-semibold tabular">
                {money(Number(month.revenue_net))}
              </p>
            </div>
            <div>
              <p className="stat-label">{t.reports.cogs}</p>
              <p className="mt-0.5 text-lg font-semibold tabular">{money(Number(month.cogs))}</p>
            </div>
            <div>
              <p className="stat-label">{t.reports.grossProfit}</p>
              <p className="mt-0.5 text-lg font-semibold tabular text-ok-fg">
                {money(Number(month.gross_profit))}
              </p>
            </div>
            <div>
              <p className="stat-label">{t.reports.grossMargin}</p>
              <p className="mt-0.5 text-lg font-semibold tabular">
                {n(Number(month.gross_margin_pct))}%
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
