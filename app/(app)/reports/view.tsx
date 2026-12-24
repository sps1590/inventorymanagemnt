'use client';

import * as React from 'react';
import { Download, Printer, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '@/lib/i18n/provider';
import { can } from '@/lib/auth/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, InlineNotice, Money, PageHeader, StatTile } from '@/components/app/common';
import { downloadCsv, toCsv } from '@/lib/utils';
import type {
  Permissions,
  UserRole,
  VBakiCollectionDaily,
  VPnlMonthly,
  VProductStock,
  VPurchaseSummary,
  VSalesDaily,
  VTopProducts,
  VSalesByStaff,
} from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

const C = {
  primary: '#0F766E',
  emerald: '#059669',
  amber: '#D97706',
  rose: '#E11D48',
  sky: '#0EA5E9',
  slate: '#94A3B8',
};

type Range = 7 | 30 | 90;

export function ReportsView({
  sales,
  pnl,
  myRole,
  myPermissions,
  topProducts,
  purchases,
  collections,
  stock,
  byStaff,
}: {
  sales: VSalesDaily[];
  pnl: VPnlMonthly[];
  myRole: UserRole;
  myPermissions: Record<string, boolean>;
  topProducts: VTopProducts[];
  purchases: VPurchaseSummary[];
  collections: VBakiCollectionDaily[];
  stock: VProductStock[];
  byStaff: VSalesByStaff[];
}) {
  const { t, locale, n, money } = useI18n();
  const [range, setRange] = React.useState<Range>(30);

  const intl = dateLocale(locale);
  const cutoff = React.useMemo(
    () => new Date(Date.now() - (range - 1) * 86_400_000).toISOString().slice(0, 10),
    [range],
  );

  const salesInRange = sales.filter((s) => (s.sale_date ?? '') >= cutoff);
  const collectionsInRange = collections.filter((c) => (c.collection_date ?? '') >= cutoff);

  const totals = salesInRange.reduce(
    (acc, s) => ({
      revenue: acc.revenue + Number(s.gross_sales ?? 0),
      cogs: acc.cogs + Number(s.cogs ?? 0),
      profit: acc.profit + Number(s.gross_profit ?? 0),
      cash: acc.cash + Number(s.cash_sales ?? 0),
      credit: acc.credit + Number(s.credit_sales ?? 0),
      invoices: acc.invoices + Number(s.invoice_count ?? 0),
      discount: acc.discount + Number(s.total_discount ?? 0),
    }),
    { revenue: 0, cogs: 0, profit: 0, cash: 0, credit: 0, invoices: 0, discount: 0 },
  );

  const margin = totals.revenue > 0 ? (totals.profit / totals.revenue) * 100 : 0;

  const fmtDay = (d: string | null) =>
    d ? new Date(d).toLocaleDateString(intl, { day: '2-digit', month: 'short' }) : '—';
  const fmtMonth = (d: string | null) =>
    d ? new Date(d).toLocaleDateString(intl, { month: 'short', year: 'numeric' }) : '—';

  const salesSeries = salesInRange.map((s) => ({
    date: fmtDay(s.sale_date),
    [t.reports.revenue]: Number(s.gross_sales ?? 0),
    [t.reports.grossProfit]: Number(s.gross_profit ?? 0),
  }));

  const splitSeries = [
    { name: t.pos.cash, value: totals.cash, fill: C.emerald },
    { name: t.pos.credit, value: totals.credit, fill: C.amber },
  ].filter((x) => x.value > 0);

  const canSeePnl = can(myRole, myPermissions as Permissions, 'reports.pnl');
  const canSeeExpenses = can(myRole, myPermissions as Permissions, 'expenses.view');

  const pnlSeries = pnl.map((p) => ({
    period: fmtMonth(p.period),
    [t.reports.netRevenue]: Number(p.revenue_net ?? 0),
    [t.reports.cogs]: Number(p.cogs ?? 0),
    [t.reports.grossProfit]: Number(p.gross_profit ?? 0),
    // Only charted when the reader may see expenses; otherwise the bar would
    // sit at zero and read as "we spent nothing" rather than "not shown".
    ...(canSeeExpenses
      ? {
          [t.expenses.title]: Number(p.expenses ?? 0),
        }
      : {}),
  }));

  const collectionSeries = collectionsInRange.map((c) => ({
    date: fmtDay(c.collection_date),
    [t.baki.joma]: Number(c.collected ?? 0),
    [t.baki.bakiLabel]: Number(c.new_credit ?? 0),
  }));

  const stockValue = stock.reduce((s, r) => s + Number(r.stock_value_cost ?? 0), 0);
  const retailValue = stock.reduce((s, r) => s + Number(r.stock_value_retail ?? 0), 0);

  const hasSales = salesInRange.length > 0;

  const axis = { fontSize: 11, fill: '#64748B' };
  const tooltipStyle = { borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.reports.title}
        actions={
          <>
            <div className="flex rounded-lg border border-border p-0.5">
              {([7, 30, 90] as Range[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={
                    range === r
                      ? 'rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground'
                      : 'rounded-md px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground'
                  }
                >
                  {n(r)}d
                </button>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="size-4" />
              {t.common.print}
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.reports.grossRevenue} value={money(totals.revenue)} icon={TrendingUp} />
        <StatTile label={t.reports.cogs} value={money(totals.cogs)} />
        <StatTile label={t.reports.grossProfit} value={money(totals.profit)} tone="ok" />
        <StatTile
          label={t.reports.grossMargin}
          value={`${n(Math.round(margin * 10) / 10)}%`}
          hint={`${n(totals.invoices)} ${t.reports.invoiceCount}`}
        />
      </section>

      <Tabs defaultValue="sales">
        <TabsList>
          <TabsTrigger value="sales">{t.reports.salesReport}</TabsTrigger>
          {/* Profit and loss is the one report that exposes margins and, now,
              what the shop spends. Showing the tab to someone the database
              will refuse only teaches them the app is broken. */}
          {canSeePnl ? (
            <TabsTrigger value="pnl">{t.reports.pnlReport}</TabsTrigger>
          ) : null}
          <TabsTrigger value="baki">{t.reports.bakiReport}</TabsTrigger>
          <TabsTrigger value="purchases">{t.reports.purchaseReport}</TabsTrigger>
          <TabsTrigger value="inventory">{t.reports.inventoryReport}</TabsTrigger>
        </TabsList>

        {/* ---------------------------- Sales ---------------------------- */}
        <TabsContent value="sales" className="space-y-4">
          {/*
            Who rang the sales up. Shown here rather than on its own tab
            because it answers a question about selling, and an owner looking
            at today's takings is already in the right place to wonder which
            of three people took them.

            Only when more than one person has sold anything: in a shop where
            the owner is the only one at the till, a table with a single row
            saying "you" is noise.
          */}
          {byStaff.length > 1 ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{t.reports.byPerson}</CardTitle>
              </CardHeader>
              <CardContent>
                <Table stacked>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.common.name}</TableHead>
                      <TableHead className="text-end">{t.reports.invoices30d}</TableHead>
                      <TableHead className="text-end">{t.reports.sales30d}</TableHead>
                      <TableHead className="text-end">{t.reports.avgBasket}</TableHead>
                      <TableHead className="text-end">{t.reports.lastSale}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {byStaff.map((r) => (
                      <TableRow key={r.profile_id ?? 'unattributed'}>
                        <TableCell data-label={t.common.name} className="font-medium">
                          {r.person_name ?? t.reports.unattributed}
                        </TableCell>
                        <TableCell data-label={t.reports.invoices30d} className="text-end tabular">
                          {n(Number(r.invoices_30d ?? 0))}
                        </TableCell>
                        <TableCell data-label={t.reports.sales30d} className="text-end tabular">
                          {money(Number(r.gross_sales_30d ?? 0))}
                        </TableCell>
                        <TableCell data-label={t.reports.avgBasket} className="text-end tabular">
                          {money(Number(r.avg_basket ?? 0))}
                        </TableCell>
                        <TableCell data-label={t.reports.lastSale} className="text-end text-muted-foreground">
                          {r.last_sale_at
                            ? new Date(r.last_sale_at).toLocaleDateString(intl)
                            : '\u2014'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{t.reports.dailyTrend}</CardTitle>
              </CardHeader>
              <CardContent className="ps-0 pe-3">
                {hasSales ? (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={salesSeries} margin={{ top: 8, right: 8, left: 8 }}>
                        <defs>
                          <linearGradient id="rRev" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={C.primary} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={C.primary} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} minTickGap={20} />
                        <YAxis
                          tick={axis}
                          tickLine={false}
                          axisLine={false}
                          width={58}
                          tickFormatter={(v) => `৳${n(Number(v))}`}
                        />
                        <RTooltip
                          formatter={(v: number | string) => money(Number(v))}
                          contentStyle={tooltipStyle}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Area
                          type="monotone"
                          dataKey={t.reports.revenue}
                          stroke={C.primary}
                          strokeWidth={2}
                          fill="url(#rRev)"
                        />
                        <Line
                          type="monotone"
                          dataKey={t.reports.grossProfit}
                          stroke={C.emerald}
                          strokeWidth={2}
                          dot={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="px-5">
                    <EmptyState title={t.reports.noDataForPeriod} />
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{t.reports.cashVsCredit}</CardTitle>
              </CardHeader>
              <CardContent>
                {splitSeries.length > 0 ? (
                  <>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={splitSeries}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={46}
                            outerRadius={70}
                            paddingAngle={2}
                          >
                            {splitSeries.map((s) => (
                              <Cell key={s.name} fill={s.fill} />
                            ))}
                          </Pie>
                          <RTooltip formatter={(v: number | string) => money(Number(v))} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="mt-2 space-y-1.5">
                      {splitSeries.map((s) => (
                        <li key={s.name} className="flex items-center gap-2 text-xs">
                          <span
                            className="size-2.5 rounded-full"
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
                  <EmptyState title={t.reports.noDataForPeriod} />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle>{t.reports.topSelling}</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadCsv(
                    'top-products',
                    toCsv(
                      topProducts.map((p) => ({
                        product: p.product_name,
                        sku: p.sku,
                        qty_sold: p.qty_sold,
                        revenue: p.revenue,
                        cost: p.cost,
                        profit: p.profit,
                        times_sold: p.times_sold,
                      })),
                    ),
                  )
                }
                disabled={topProducts.length === 0}
              >
                <Download className="size-4" />
                {t.common.export}
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {topProducts.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.common.noData} />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.inventory.productName}</TableHead>
                      <TableHead className="text-end">{t.reports.qtySold}</TableHead>
                      <TableHead className="text-end">{t.reports.revenue}</TableHead>
                      <TableHead className="hidden text-end sm:table-cell">
                        {t.reports.cogs}
                      </TableHead>
                      <TableHead className="text-end">{t.reports.profit}</TableHead>
                      <TableHead className="hidden text-end md:table-cell">
                        {t.reports.timesSold}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topProducts.map((p) => (
                      <TableRow key={p.product_id}>
                        <TableCell>
                          <span className="block font-medium">{p.product_name}</span>
                          <span className="block text-xs text-muted-foreground">{p.sku}</span>
                        </TableCell>
                        <TableCell className="text-end tabular">
                          {n(Number(p.qty_sold))} {p.unit_code}
                        </TableCell>
                        <TableCell className="text-end tabular">
                          {money(Number(p.revenue))}
                        </TableCell>
                        <TableCell className="hidden text-end tabular sm:table-cell">
                          {money(Number(p.cost))}
                        </TableCell>
                        <TableCell className="text-end">
                          <Money value={Number(p.profit)} colored className="font-medium" />
                        </TableCell>
                        <TableCell className="hidden text-end tabular md:table-cell">
                          {n(Number(p.times_sold))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ----------------------------- P&L ----------------------------- */}
        <TabsContent value="pnl" className="space-y-4">
          {/* Expenses are gated by RLS, so a reader without expenses.view gets
              expenses = 0 from the view and a "net profit" that is really gross
              profit. Rather than show the same label meaning two different
              things, say plainly which one this is. */}
          <InlineNotice tone="info">
            {canSeeExpenses ? t.reports.pnlNote : t.reports.grossOnlyNote}
          </InlineNotice>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{t.reports.monthlyTrend}</CardTitle>
            </CardHeader>
            <CardContent className="ps-0 pe-3">
              {pnlSeries.length === 0 ? (
                <div className="px-5">
                  <EmptyState title={t.reports.noDataForPeriod} />
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pnlSeries} margin={{ top: 8, right: 8, left: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="period" tick={axis} tickLine={false} axisLine={false} />
                      <YAxis
                        tick={axis}
                        tickLine={false}
                        axisLine={false}
                        width={58}
                        tickFormatter={(v) => `৳${n(Number(v))}`}
                      />
                      <RTooltip
                        formatter={(v: number | string) => money(Number(v))}
                        contentStyle={tooltipStyle}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey={t.reports.netRevenue} fill={C.primary} radius={[4, 4, 0, 0]} />
                      <Bar dataKey={t.reports.cogs} fill={C.slate} radius={[4, 4, 0, 0]} />
                      <Bar dataKey={t.reports.grossProfit} fill={C.emerald} radius={[4, 4, 0, 0]} />
                      {canSeeExpenses ? (
                        <Bar dataKey={t.expenses.title} fill={C.amber} radius={[4, 4, 0, 0]} />
                      ) : null}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="px-0 py-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.reports.period}</TableHead>
                    <TableHead className="text-end">{t.reports.grossRevenue}</TableHead>
                    <TableHead className="hidden text-end sm:table-cell">
                      {t.common.discount}
                    </TableHead>
                    <TableHead className="text-end">{t.reports.netRevenue}</TableHead>
                    <TableHead className="text-end">{t.reports.cogs}</TableHead>
                    <TableHead className="text-end">{t.reports.grossProfit}</TableHead>
                    <TableHead className="text-end">{t.reports.grossMargin}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pnl.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                        {t.reports.noDataForPeriod}
                      </TableCell>
                    </TableRow>
                  ) : (
                    pnl.map((p) => (
                      <TableRow key={p.period}>
                        <TableCell className="font-medium">{fmtMonth(p.period)}</TableCell>
                        <TableCell className="text-end tabular">
                          {money(Number(p.revenue_gross))}
                        </TableCell>
                        <TableCell className="hidden text-end tabular sm:table-cell">
                          {money(Number(p.discounts))}
                        </TableCell>
                        <TableCell className="text-end tabular">
                          {money(Number(p.revenue_net))}
                        </TableCell>
                        <TableCell className="text-end tabular">
                          {money(Number(p.cogs))}
                        </TableCell>
                        <TableCell className="text-end">
                          <Money value={Number(p.gross_profit)} colored className="font-medium" />
                        </TableCell>
                        <TableCell className="text-end tabular">
                          {n(Number(p.gross_margin_pct))}%
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
                {pnl.length > 0 ? (
                  <TableFooter>
                    <TableRow>
                      <TableCell className="font-semibold">{t.common.total}</TableCell>
                      <TableCell className="text-end font-semibold tabular">
                        {money(pnl.reduce((s, p) => s + Number(p.revenue_gross ?? 0), 0))}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell" />
                      <TableCell className="text-end font-semibold tabular">
                        {money(pnl.reduce((s, p) => s + Number(p.revenue_net ?? 0), 0))}
                      </TableCell>
                      <TableCell className="text-end font-semibold tabular">
                        {money(pnl.reduce((s, p) => s + Number(p.cogs ?? 0), 0))}
                      </TableCell>
                      <TableCell className="text-end font-semibold tabular">
                        {money(pnl.reduce((s, p) => s + Number(p.gross_profit ?? 0), 0))}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  </TableFooter>
                ) : null}
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ----------------------------- Baki ---------------------------- */}
        <TabsContent value="baki">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{t.baki.collectionLog}</CardTitle>
            </CardHeader>
            <CardContent className="ps-0 pe-3">
              {collectionSeries.length === 0 ? (
                <div className="px-5">
                  <EmptyState title={t.reports.noDataForPeriod} />
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={collectionSeries} margin={{ top: 8, right: 8, left: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} minTickGap={20} />
                      <YAxis
                        tick={axis}
                        tickLine={false}
                        axisLine={false}
                        width={58}
                        tickFormatter={(v) => `৳${n(Number(v))}`}
                      />
                      <RTooltip
                        formatter={(v: number | string) => money(Number(v))}
                        contentStyle={tooltipStyle}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey={t.baki.joma} fill={C.emerald} radius={[4, 4, 0, 0]} />
                      <Bar dataKey={t.baki.bakiLabel} fill={C.amber} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* --------------------------- Purchases -------------------------- */}
        <TabsContent value="purchases">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{t.reports.vendorSpend}</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {purchases.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.common.noData} />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.reports.period}</TableHead>
                      <TableHead>{t.vendors.companyName}</TableHead>
                      <TableHead className="text-end">{t.reports.invoiceCount}</TableHead>
                      <TableHead className="text-end">{t.reports.purchased}</TableHead>
                      <TableHead className="text-end">{t.reports.paid}</TableHead>
                      <TableHead className="text-end">{t.reports.due}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {purchases.map((p, i) => (
                      <TableRow key={`${p.vendor_id}-${p.period}-${i}`}>
                        <TableCell className="whitespace-nowrap">{fmtMonth(p.period)}</TableCell>
                        <TableCell className="font-medium">{p.vendor_name}</TableCell>
                        <TableCell className="text-end tabular">
                          {n(Number(p.invoice_count))}
                        </TableCell>
                        <TableCell className="text-end tabular">
                          {money(Number(p.purchased))}
                        </TableCell>
                        <TableCell className="text-end tabular">
                          {money(Number(p.paid))}
                        </TableCell>
                        <TableCell className="text-end">
                          <Money value={Number(p.due)} className="font-medium" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* --------------------------- Inventory -------------------------- */}
        <TabsContent value="inventory" className="space-y-4">
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label={t.dashboard.stockValue} value={money(stockValue)} />
            <StatTile label={t.dashboard.stockValueRetail} value={money(retailValue)} />
            <StatTile
              label={t.reports.profit}
              value={money(retailValue - stockValue)}
              tone="ok"
            />
            <StatTile label={t.dashboard.totalSkus} value={n(stock.length)} />
          </section>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle>{t.reports.inventoryReport}</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadCsv(
                    'inventory-valuation',
                    toCsv(
                      stock.map((s) => ({
                        sku: s.sku,
                        name: s.name,
                        qty_sellable: s.qty_sellable,
                        unit: s.unit_code,
                        cost_value: s.stock_value_cost,
                        retail_value: s.stock_value_retail,
                        status: s.stock_status,
                      })),
                    ),
                  )
                }
                disabled={stock.length === 0}
              >
                <Download className="size-4" />
                {t.common.export}
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {stock.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.common.noData} />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.inventory.productName}</TableHead>
                      <TableHead className="text-end">{t.inventory.sellable}</TableHead>
                      <TableHead className="text-end">{t.dashboard.stockValue}</TableHead>
                      <TableHead className="hidden text-end sm:table-cell">
                        {t.dashboard.stockValueRetail}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...stock]
                      .sort(
                        (a, b) =>
                          Number(b.stock_value_cost ?? 0) - Number(a.stock_value_cost ?? 0),
                      )
                      .slice(0, 50)
                      .map((s) => (
                        <TableRow key={s.product_id}>
                          <TableCell>
                            <span className="block font-medium">{s.name}</span>
                            <span className="block text-xs text-muted-foreground">{s.sku}</span>
                          </TableCell>
                          <TableCell className="text-end tabular">
                            {n(Number(s.qty_sellable))} {s.unit_code}
                          </TableCell>
                          <TableCell className="text-end tabular">
                            {money(Number(s.stock_value_cost))}
                          </TableCell>
                          <TableCell className="hidden text-end tabular sm:table-cell">
                            {money(Number(s.stock_value_retail))}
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
    </div>
  );
}
