'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CalendarClock, CheckCheck, Download, RefreshCw } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, PageHeader, StatTile } from '@/components/app/common';
import { cn, downloadCsv, toCsv, EXPIRY_STYLES } from '@/lib/utils';
import type { Alert, AlertType, VExpiryWatch } from '@/lib/types/database';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { dateLocale } from '@/lib/i18n/locales';

/** Maps each alert type onto its key in the alerts dictionary. */
const ALERT_LABELS = {
  low_stock: 'lowStock',
  out_of_stock: 'outOfStock',
  expiry_90: 'expiringIn90',
  expiry_60: 'expiringIn60',
  expiry_30: 'expiringIn30',
  expired: 'expiredAlert',
  dead_stock: 'deadStockAlert',
  baki_overdue: 'bakiOverdue',
  vendor_due: 'vendorDue',
} as const satisfies Record<AlertType, keyof Dictionary['alerts']>;

export function AlertsView({ alerts, expiry }: { alerts: Alert[]; expiry: VExpiryWatch[] }) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [refreshing, setRefreshing] = React.useState(false);

  const counts = alerts.reduce(
    (acc, a) => ({
      critical: acc.critical + (a.severity === 'critical' ? 1 : 0),
      warning: acc.warning + (a.severity === 'warning' ? 1 : 0),
      info: acc.info + (a.severity === 'info' ? 1 : 0),
    }),
    { critical: 0, warning: 0, info: 0 },
  );

  const valueAtRisk = expiry
    .filter((e) => e.expiry_bucket === 'expired' || e.expiry_bucket === 'critical_30')
    .reduce((s, e) => s + Number(e.value_at_cost ?? 0), 0);

  async function recheck() {
    setRefreshing(true);
    const { error } = await createClient().rpc('refresh_alerts', {});
    setRefreshing(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    toast.success(t.alerts.refreshed);
    router.refresh();
  }

  async function markAllRead() {
    const { error } = await createClient()
      .from('alerts')
      .update({ is_read: true } as never)
      .is('resolved_at', null);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    router.refresh();
  }

  function exportExpiry() {
    downloadCsv(
      `expiry-watch-${new Date().toISOString().slice(0, 10)}`,
      toCsv(
        expiry.map((e) => ({
          product: e.product_name,
          batch_no: e.batch_no ?? '',
          exp_date: e.exp_date,
          days_left: e.days_left,
          qty: e.qty_available,
          value_at_cost: e.value_at_cost,
          location: e.location_path ?? '',
          vendor: e.vendor_name ?? '',
          bucket: e.expiry_bucket,
        })),
      ),
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.alerts.title}
        description={t.alerts.subtitle}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={markAllRead} disabled={alerts.length === 0}>
              <CheckCheck className="size-4" />
              {t.alerts.markAllRead}
            </Button>
            <Button size="sm" onClick={recheck} loading={refreshing}>
              {!refreshing ? <RefreshCw className="size-4" /> : null}
              {t.alerts.refreshAlerts}
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t.alerts.severity.critical}
          value={n(counts.critical)}
          icon={AlertTriangle}
          tone={counts.critical > 0 ? 'danger' : 'default'}
        />
        <StatTile
          label={t.alerts.severity.warning}
          value={n(counts.warning)}
          tone={counts.warning > 0 ? 'warn' : 'default'}
        />
        <StatTile label={t.alerts.severity.info} value={n(counts.info)} />
        <StatTile
          label={t.dashboard.valueAtRisk}
          value={money(valueAtRisk)}
          icon={CalendarClock}
          tone={valueAtRisk > 0 ? 'danger' : 'default'}
        />
      </section>

      {/* Colour legend — the same scale the batch rows use */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4 text-xs">
          <span className="font-medium text-muted-foreground">{t.alerts.expiryLegend}:</span>
          {(
            [
              { label: t.alerts.legend90, bucket: 'notice_90' as const },
              { label: t.alerts.legend60, bucket: 'warning_60' as const },
              { label: t.alerts.legend30, bucket: 'critical_30' as const },
              { label: t.alerts.legendExpired, bucket: 'expired' as const },
            ]
          ).map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span
                className={cn('size-2.5 rounded-full', EXPIRY_STYLES[item.bucket].dot)}
                aria-hidden
              />
              {item.label}
            </span>
          ))}
        </CardContent>
      </Card>

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">{t.alerts.title}</TabsTrigger>
          <TabsTrigger value="expiry">{t.alerts.expiringIn90}</TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          <Card>
            <CardContent className="px-0 py-0">
              {alerts.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.alerts.noAlerts} icon={CheckCheck} />
                </div>
              ) : (
                <Table stacked>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.common.status}</TableHead>
                      <TableHead>{t.common.name}</TableHead>
                      <TableHead className="hidden sm:table-cell">{t.common.note}</TableHead>
                      <TableHead className="text-end">{t.alerts.severity.info}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {alerts.map((a) => (
                      <TableRow
                        key={a.id}
                        className={cn(
                          a.severity === 'critical' && 'bg-danger-soft/25',
                          a.severity === 'warning' && 'bg-warn-soft/25',
                        )}
                      >
                        <TableCell>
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
                            {t.alerts[ALERT_LABELS[a.alert_type]]}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium" data-label={t.common.name}>{a.title}</TableCell>
                        <TableCell className="hidden text-sm text-muted-foreground sm:table-cell" data-label={t.common.note}>
                          {a.message}
                        </TableCell>
                        <TableCell className="text-end text-xs text-muted-foreground" data-label={t.alerts.severity.info}>
                          {new Date(a.created_at).toLocaleDateString(
                            dateLocale(locale),
                            { day: '2-digit', month: 'short' },
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expiry">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle>{t.alerts.expiringIn90}</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={exportExpiry}
                disabled={expiry.length === 0}
              >
                <Download className="size-4" />
                {t.common.export}
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {expiry.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={t.alerts.noAlerts} icon={CalendarClock} />
                </div>
              ) : (
                <Table stacked>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.inventory.productName}</TableHead>
                      <TableHead>{t.inventory.batchNo}</TableHead>
                      <TableHead className="text-end">{t.inventory.daysLeft}</TableHead>
                      <TableHead>{t.inventory.expDate}</TableHead>
                      <TableHead className="text-end">{t.common.qty}</TableHead>
                      <TableHead className="hidden text-end md:table-cell">
                        {t.alerts.estCost}
                      </TableHead>
                      <TableHead className="hidden lg:table-cell">{t.pos.location}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {expiry.map((e) => {
                      const styles =
                        EXPIRY_STYLES[
                          e.expiry_bucket as keyof typeof EXPIRY_STYLES
                        ] ?? EXPIRY_STYLES.ok;
                      return (
                        <TableRow key={e.batch_id} className={styles.row}>
                          <TableCell>
                            <span className="block font-medium">{e.product_name}</span>
                            {e.generic_name ? (
                              <span className="block text-xs text-muted-foreground">
                                {e.generic_name}
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="font-mono text-xs" data-label={t.inventory.batchNo}>{e.batch_no ?? '—'}</TableCell>
                          <TableCell className="text-end" data-label={t.inventory.daysLeft}>
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium',
                                styles.badge,
                              )}
                            >
                              <span className={cn('size-1.5 rounded-full', styles.dot)} />
                              {Number(e.days_left) < 0
                                ? t.alerts.expiredAlert
                                : `${n(Number(e.days_left))} ${t.common.days}`}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs tabular" data-label={t.inventory.expDate}>
                            {e.exp_date}
                          </TableCell>
                          <TableCell className="text-end tabular" data-label={t.common.qty}>
                            {n(Number(e.qty_available))} {e.unit_code}
                          </TableCell>
                          <TableCell className="hidden text-end tabular md:table-cell" data-label={t.alerts.estCost}>
                            {money(Number(e.value_at_cost))}
                          </TableCell>
                          <TableCell className="hidden text-xs text-muted-foreground lg:table-cell" data-label={t.pos.location}>
                            {e.location_path ?? '—'}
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
      </Tabs>
    </div>
  );
}
