'use client';

import * as React from 'react';
import { ClipboardList, Download, Printer, Snowflake } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { Badge } from '@/components/ui/badge';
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
import { EmptyState, PageHeader, StatTile } from '@/components/app/common';
import { downloadCsv, toCsv } from '@/lib/utils';
import type { VDeadStock, VReorderList } from '@/lib/types/database';

export function ReorderView({
  rows,
  deadStock,
}: {
  rows: VReorderList[];
  deadStock: VDeadStock[];
}) {
  const { t, n, money } = useI18n();

  const totalCost = rows.reduce((s, r) => s + Number(r.est_cost ?? 0), 0);
  const deadCapital = deadStock.reduce((s, r) => s + Number(r.capital_tied ?? 0), 0);

  // Grouping by supplier turns the list into one order per vendor.
  const byVendor = React.useMemo(() => {
    const map = new Map<string, VReorderList[]>();
    for (const r of rows) {
      const key = r.last_vendor ?? '—';
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [rows]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.alerts.reorderList}
        description={t.alerts.reorderSubtitle}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(
                  `to-buy-${new Date().toISOString().slice(0, 10)}`,
                  toCsv(
                    rows.map((r) => ({
                      product: r.name,
                      sku: r.sku,
                      in_stock: r.qty_sellable,
                      threshold: r.reorder_level,
                      suggested_qty: r.suggest_qty,
                      unit: r.unit_code,
                      est_cost: r.est_cost,
                      supplier: r.last_vendor ?? '',
                    })),
                  ),
                )
              }
              disabled={rows.length === 0}
            >
              <Download className="size-4" />
              {t.alerts.exportList}
            </Button>
            <Button size="sm" onClick={() => window.print()} disabled={rows.length === 0}>
              <Printer className="size-4" />
              {t.common.print}
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.alerts.reorderList} value={n(rows.length)} icon={ClipboardList} />
        <StatTile label={t.alerts.estCost} value={money(totalCost)} tone="warn" />
        <StatTile label={t.inventory.deadStock} value={n(deadStock.length)} icon={Snowflake} />
        <StatTile
          label={t.inventory.capitalTied}
          value={money(deadCapital)}
          tone={deadCapital > 0 ? 'warn' : 'default'}
        />
      </section>

      <Tabs defaultValue="buy">
        <TabsList>
          <TabsTrigger value="buy">{t.alerts.reorderList}</TabsTrigger>
          <TabsTrigger value="dead">{t.inventory.deadStock}</TabsTrigger>
        </TabsList>

        <TabsContent value="buy" className="print-area space-y-4">
          {rows.length === 0 ? (
            <Card>
              <CardContent className="p-5">
                <EmptyState title={t.alerts.noAlerts} icon={ClipboardList} />
              </CardContent>
            </Card>
          ) : (
            byVendor.map(([vendor, items]) => (
              <Card key={vendor}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between gap-2 text-sm">
                    <span>{vendor === '—' ? t.alerts.lastVendor : vendor}</span>
                    <Badge variant="muted" size="sm">
                      {n(items.length)}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-0 pb-0">
                  <Table stacked>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t.inventory.productName}</TableHead>
                        <TableHead className="text-end">{t.inventory.stockOnHand}</TableHead>
                        <TableHead className="hidden text-end sm:table-cell">
                          {t.inventory.reorderLevel}
                        </TableHead>
                        <TableHead className="text-end">{t.alerts.suggestQty}</TableHead>
                        <TableHead className="text-end">{t.alerts.estCost}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((r) => (
                        <TableRow key={r.product_id}>
                          <TableCell>
                            <span className="block font-medium">{r.name}</span>
                            <span className="block text-xs text-muted-foreground">
                              {[r.sku, r.pack_size].filter(Boolean).join(' · ')}
                            </span>
                          </TableCell>
                          <TableCell className="text-end tabular" data-label={t.inventory.stockOnHand}>
                            <Badge
                              variant={Number(r.qty_sellable) <= 0 ? 'danger' : 'warn'}
                              size="sm"
                            >
                              {n(Number(r.qty_sellable))} {r.unit_code}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden text-end tabular sm:table-cell" data-label={t.inventory.reorderLevel}>
                            {n(Number(r.reorder_level))}
                          </TableCell>
                          <TableCell className="text-end font-semibold tabular" data-label={t.alerts.suggestQty}>
                            {n(Number(r.suggest_qty))} {r.unit_code}
                          </TableCell>
                          <TableCell className="text-end tabular" data-label={t.alerts.estCost}>
                            {money(Number(r.est_cost))}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={4} className="font-medium">
                          {t.common.total}
                        </TableCell>
                        <TableCell className="text-end font-semibold tabular" data-label={t.alerts.estCost}>
                          {money(items.reduce((s, r) => s + Number(r.est_cost ?? 0), 0))}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="dead">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>{t.inventory.deadStock}</CardTitle>
              <p className="text-sm text-muted-foreground">{t.inventory.deadStockHelp}</p>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {deadStock.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.alerts.noAlerts} icon={Snowflake} />
                </div>
              ) : (
                <Table stacked>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.inventory.productName}</TableHead>
                      <TableHead className="text-end">{t.inventory.stockOnHand}</TableHead>
                      <TableHead className="text-end">{t.inventory.daysIdle}</TableHead>
                      <TableHead className="text-end">{t.inventory.capitalTied}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deadStock.map((r) => (
                      <TableRow key={r.product_id}>
                        <TableCell>
                          <span className="block font-medium">{r.name}</span>
                          <span className="block text-xs text-muted-foreground">{r.sku}</span>
                        </TableCell>
                        <TableCell className="text-end tabular" data-label={t.inventory.stockOnHand}>
                          {n(Number(r.qty_sellable))} {r.unit_code}
                        </TableCell>
                        <TableCell className="text-end tabular" data-label={t.inventory.daysIdle}>
                          {n(Number(r.days_idle ?? 0))}
                        </TableCell>
                        <TableCell className="text-end font-medium tabular" data-label={t.inventory.capitalTied}>
                          {money(Number(r.capital_tied))}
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
