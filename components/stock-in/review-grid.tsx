'use client';

import * as React from 'react';
import { AlertTriangle, Check, Loader2, PackageCheck, Plus, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { InlineNotice } from '@/components/app/common';
import { cn, round2, suggestSku } from '@/lib/utils';
import type { LocationRow, Product, PurchaseInvoiceItem } from '@/lib/types/database';

interface Row extends PurchaseInvoiceItem {
  _dirty?: boolean;
}

/**
 * The Smart Gap-Filling review table.
 *
 * Every cell the scanner could not read is tinted amber and focusable, so the
 * shopkeeper's whole job is "fill the amber boxes" rather than "check all 40
 * numbers". Committing is blocked until no amber cell is left empty, because
 * posting a batch with no expiry date is exactly the mistake this system is
 * meant to prevent.
 */
export function ReviewGrid({
  invoiceId,
  products,
  locations,
  onCommitted,
  onCancel,
}: {
  invoiceId: string;
  products: Product[];
  locations: LocationRow[];
  onCommitted: () => void;
  onCancel: () => void;
}) {
  const { t, locale, n, money } = useI18n();
  const toast = useToast();

  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [committing, setCommitting] = React.useState(false);

  const racks = React.useMemo(() => locations.filter((l) => l.kind === 'rack'), [locations]);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);

    createClient()
      .from('purchase_invoice_items')
      .select('*')
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) toast.error(t.errors.generic, error.message);
        setRows((data as Row[] | null) ?? []);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId]);

  function isGap(row: Row, field: string): boolean {
    return (row.missing_fields ?? []).includes(field);
  }

  function update(id: string, patch: Partial<Row>) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch, _dirty: true };

        // Keep the line total honest as quantities and prices are corrected.
        if (patch.qty !== undefined || patch.unit_cost !== undefined) {
          next.line_total = round2(Number(next.qty ?? 0) * Number(next.unit_cost ?? 0));
        }

        // A gap stops being a gap the moment it is filled.
        const stillMissing = (r.missing_fields ?? []).filter((field) => {
          const value = (next as Record<string, unknown>)[field];
          if (field === 'location_id') return !next.location_id;
          if (field === 'product_id') return !next.product_id;
          return value === null || value === undefined || value === '';
        });
        next.missing_fields = stillMissing;

        return next;
      }),
    );
  }

  const remainingGaps = rows.reduce((sum, r) => sum + (r.missing_fields ?? []).length, 0);
  const unmatched = rows.filter((r) => !r.product_id).length;
  const total = rows.reduce((s, r) => s + Number(r.line_total ?? 0), 0);
  const canCommit = rows.length > 0 && remainingGaps === 0 && unmatched === 0;

  /** Creates a catalogue product from an unmatched scanned line. */
  async function createProduct(row: Row) {
    const name = (row.raw_name ?? '').trim();
    if (!name) return;

    const { data, error } = await createClient()
      .from('products')
      .insert({
        sku: suggestSku(name),
        name,
        pack_size: row.pack_size,
        default_cost_price: Number(row.unit_cost ?? 0),
        default_sell_price: Number(row.sell_price ?? 0),
        is_batch_tracked: true,
        is_expiry_tracked: Boolean(row.exp_date),
        notes: 'Created from a scanned invoice',
      } as never)
      .select('id, name')
      .single();

    if (error || !data) {
      toast.error(t.errors.generic, error?.message);
      return;
    }

    products.push(data as Product);
    update(row.id, { product_id: data.id });
    toast.success(t.stockIn.createNewProduct, data.name);
  }

  async function commit() {
    setCommitting(true);

    const { data, error } = await createClient().rpc('commit_purchase_invoice', {
      p_invoice: invoiceId,
      p_lines: rows.map((r) => ({
        id: r.id,
        product_id: r.product_id,
        qty: Number(r.qty ?? 0),
        free_qty: Number(r.free_qty ?? 0),
        unit_cost: Number(r.unit_cost ?? 0),
        sell_price: r.sell_price === null ? null : Number(r.sell_price),
        mrp: r.mrp === null ? null : Number(r.mrp),
        batch_no: r.batch_no,
        lot_no: r.lot_no,
        mfg_date: r.mfg_date,
        exp_date: r.exp_date,
        location_id: r.location_id,
        line_total: Number(r.line_total ?? 0),
      })),
    });

    setCommitting(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    const created = (data as { batches_created?: number } | null)?.batches_created ?? 0;
    toast.success(t.stockIn.committed, `${n(created)} ${t.stockIn.committedCount}`);
    onCommitted();
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center gap-2 p-10 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          {t.common.loading}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>{t.stockIn.reviewTitle}</CardTitle>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {t.stockIn.reviewSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {remainingGaps > 0 ? (
              <Badge variant="warn" size="lg">
                <AlertTriangle className="size-4" />
                {n(remainingGaps)} {t.stockIn.missingFields}
              </Badge>
            ) : (
              <Badge variant="ok" size="lg">
                <Check className="size-4" />
                {t.common.yes}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 px-0">
        {unmatched > 0 ? (
          <div className="px-5">
            <InlineNotice tone="danger" title={t.stockIn.unmatchedRow}>
              {t.stockIn.mapProduct}
            </InlineNotice>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] border-collapse text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/40">
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.stockIn.mapProduct}
                </th>
                <th className="px-2 py-2 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.common.qty}
                </th>
                <th className="px-2 py-2 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.inventory.costPrice}
                </th>
                <th className="px-2 py-2 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.inventory.sellPrice}
                </th>
                <th className="px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.inventory.batchNo}
                </th>
                <th className="px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.inventory.expDate}
                </th>
                <th className="px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.stockIn.shelfLocation}
                </th>
                <th className="px-2 py-2 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.common.total}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border/70 align-top">
                  {/* Product */}
                  <td className="px-3 py-2">
                    <p className="mb-1 font-mono text-[11px] text-muted-foreground">
                      {row.raw_name}
                      {row.pack_size ? ` · ${row.pack_size}` : ''}
                      {row.ocr_confidence !== null ? (
                        <span
                          className={cn(
                            'ml-1.5',
                            Number(row.ocr_confidence) < 0.6
                              ? 'font-semibold text-warn-fg'
                              : '',
                          )}
                        >
                          {Math.round(Number(row.ocr_confidence) * 100)}%
                        </span>
                      ) : null}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <Select
                        value={row.product_id ?? ''}
                        onValueChange={(v) => update(row.id, { product_id: v })}
                      >
                        <SelectTrigger
                          gap={isGap(row, 'product_id')}
                          className="h-8 min-w-48 text-xs"
                        >
                          <SelectValue placeholder={t.stockIn.unmatchedRow} />
                        </SelectTrigger>
                        <SelectContent>
                          {products.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {locale === 'bn' && p.name_bn ? p.name_bn : p.name}
                              {p.pack_size ? ` · ${p.pack_size}` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {!row.product_id ? (
                        <Button
                          variant="outline"
                          size="icon-sm"
                          onClick={() => createProduct(row)}
                          title={t.stockIn.createNewProduct}
                        >
                          <Plus className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </td>

                  {/* Qty */}
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      inputMode="decimal"
                      value={row.qty ?? ''}
                      gap={isGap(row, 'qty')}
                      onChange={(e) => update(row.id, { qty: Number(e.target.value) })}
                      className="h-8 w-20 text-right text-xs tabular"
                    />
                    {Number(row.free_qty) > 0 ? (
                      <span className="mt-0.5 block text-right text-[10px] text-ok-fg">
                        +{n(Number(row.free_qty))}
                      </span>
                    ) : null}
                  </td>

                  {/* Cost */}
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      inputMode="decimal"
                      value={row.unit_cost ?? ''}
                      gap={isGap(row, 'unit_cost')}
                      onChange={(e) => update(row.id, { unit_cost: Number(e.target.value) })}
                      className="h-8 w-24 text-right text-xs tabular"
                    />
                  </td>

                  {/* Sell price — never on an invoice, always the shop's call */}
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      inputMode="decimal"
                      value={row.sell_price ?? ''}
                      gap={isGap(row, 'sell_price')}
                      placeholder={t.common.required}
                      onChange={(e) =>
                        update(row.id, {
                          sell_price: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="h-8 w-24 text-right text-xs tabular"
                    />
                  </td>

                  {/* Batch */}
                  <td className="px-2 py-2">
                    <Input
                      value={row.batch_no ?? ''}
                      gap={isGap(row, 'batch_no')}
                      onChange={(e) => update(row.id, { batch_no: e.target.value })}
                      className="h-8 w-28 text-xs"
                    />
                  </td>

                  {/* Expiry */}
                  <td className="px-2 py-2">
                    <Input
                      type="date"
                      value={row.exp_date ?? ''}
                      gap={isGap(row, 'exp_date')}
                      onChange={(e) => update(row.id, { exp_date: e.target.value || null })}
                      className="h-8 w-36 text-xs tabular"
                    />
                  </td>

                  {/* Shelf */}
                  <td className="px-2 py-2">
                    <Select
                      value={row.location_id ?? ''}
                      onValueChange={(v) => update(row.id, { location_id: v })}
                    >
                      <SelectTrigger
                        gap={isGap(row, 'location_id')}
                        className="h-8 min-w-40 text-xs"
                      >
                        <SelectValue placeholder={t.common.required} />
                      </SelectTrigger>
                      <SelectContent>
                        {racks.map((l) => (
                          <SelectItem key={l.id} value={l.id}>
                            {l.full_path}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>

                  <td className="px-3 py-2 text-right font-medium tabular">
                    {money(Number(row.line_total ?? 0))}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-muted/30">
                <td colSpan={7} className="px-3 py-2 text-right font-medium">
                  {t.common.total}
                </td>
                <td className="px-3 py-2 text-right font-semibold tabular">{money(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5">
          <p className="text-xs text-muted-foreground">
            <span className="mr-1 inline-block size-3 rounded border border-warn-border bg-warn-soft align-middle" />
            {t.stockIn.gapFillingNotice}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onCancel} disabled={committing}>
              <X className="size-4" />
              {t.common.cancel}
            </Button>
            <Button onClick={commit} loading={committing} disabled={!canCommit}>
              {!committing ? <PackageCheck className="size-4" /> : null}
              {committing ? t.stockIn.committing : t.stockIn.commitToStock}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
