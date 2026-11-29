import { requireTenant } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getTranslations } from '@/lib/i18n';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, ExpiryBadge, PageHeader } from '@/components/app/common';
import { formatMoney, formatNumber } from '@/lib/utils';
import { numberLocale } from '@/lib/i18n/locales';

export const metadata = { title: 'Batches' };
export const dynamic = 'force-dynamic';

interface BatchRow {
  id: string;
  batch_no: string | null;
  lot_no: string | null;
  mfg_date: string | null;
  exp_date: string | null;
  qty_available: number;
  cost_price: number;
  sell_price: number;
  received_at: string;
  products: { name: string; sku: string; unit_code: string; generic_name: string | null } | null;
  locations: { full_path: string | null } | null;
  vendors: { company_name: string } | null;
}

export default async function BatchesPage() {
  await requireTenant('/inventory/batches');
  const supabase = await createClient();
  const { t, locale } = await getTranslations();

  const { data } = await supabase
    .from('stock_batches')
    .select(
      `id, batch_no, lot_no, mfg_date, exp_date, qty_available, cost_price, sell_price,
       received_at,
       products ( name, sku, unit_code, generic_name ),
       locations ( full_path ),
       vendors ( company_name )`,
    )
    .eq('is_active', true)
    .gt('qty_available', 0)
    .order('exp_date', { ascending: true, nullsFirst: false })
    .limit(500);

  const rows = (data as unknown as BatchRow[] | null) ?? [];
  const intl = numberLocale(locale);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.inventory.batches}
        description={`${t.inventory.locationHierarchy} · ${t.pos.fefoNotice}`}
      />

      <Card>
        <CardContent className="px-0 py-0">
          {rows.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t.common.noData} />
            </div>
          ) : (
            <Table stacked>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.inventory.productName}</TableHead>
                  <TableHead>{t.inventory.batchNo}</TableHead>
                  <TableHead className="hidden md:table-cell">{t.inventory.mfgDate}</TableHead>
                  <TableHead>{t.inventory.expDate}</TableHead>
                  <TableHead className="text-end">{t.common.qty}</TableHead>
                  <TableHead className="hidden text-end lg:table-cell">
                    {t.inventory.costPrice}
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">{t.pos.location}</TableHead>
                  <TableHead className="hidden xl:table-cell">{t.inventory.vendor}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>
                      <span className="block font-medium">{b.products?.name ?? '—'}</span>
                      <span className="block text-xs text-muted-foreground">
                        {[b.products?.sku, b.products?.generic_name].filter(Boolean).join(' · ')}
                      </span>
                    </TableCell>
                    <TableCell className="font-mono text-xs" data-label={t.inventory.batchNo}>
                      {b.batch_no ?? '—'}
                      {b.lot_no ? (
                        <span className="block text-muted-foreground">{b.lot_no}</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-xs tabular md:table-cell" data-label={t.inventory.mfgDate}>
                      {b.mfg_date ?? '—'}
                    </TableCell>
                    <TableCell data-label={t.inventory.expDate}>
                      <ExpiryBadge expDate={b.exp_date} />
                    </TableCell>
                    <TableCell className="text-end font-medium tabular" data-label={t.common.qty}>
                      {formatNumber(Number(b.qty_available), intl)} {b.products?.unit_code}
                    </TableCell>
                    <TableCell className="hidden text-end tabular lg:table-cell" data-label={t.inventory.costPrice}>
                      {formatMoney(Number(b.cost_price), intl)}
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground lg:table-cell" data-label={t.pos.location}>
                      {b.locations?.full_path ?? '—'}
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground xl:table-cell" data-label={t.inventory.vendor}>
                      {b.vendors?.company_name ?? '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
