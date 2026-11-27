'use client';

import * as React from 'react';
import { PackageCheck, Plus, Trash2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { round2 } from '@/lib/utils';
import type { LocationRow, Product, Vendor } from '@/lib/types/database';

interface Line {
  key: string;
  productId: string;
  qty: string;
  freeQty: string;
  unitCost: string;
  sellPrice: string;
  batchNo: string;
  expDate: string;
  locationId: string;
}

function blankLine(): Line {
  return {
    key: crypto.randomUUID(),
    productId: '',
    qty: '',
    freeQty: '',
    unitCost: '',
    sellPrice: '',
    batchNo: '',
    expDate: '',
    locationId: '',
  };
}

/** Quick manual stock-in for local or unbilled purchases. */
export function ManualEntry({
  vendors,
  products,
  locations,
  onSaved,
}: {
  vendors: Vendor[];
  products: Product[];
  locations: LocationRow[];
  onSaved: () => void;
}) {
  const { t, locale, money } = useI18n();
  const toast = useToast();

  const [vendorId, setVendorId] = React.useState('');
  const [invoiceNo, setInvoiceNo] = React.useState('');
  const [invoiceDate, setInvoiceDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  );
  const [lines, setLines] = React.useState<Line[]>([blankLine()]);
  const [saving, setSaving] = React.useState(false);

  const racks = locations.filter((l) => l.kind === 'rack');

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  /** Pre-fills cost, price and shelf from the catalogue when a product is picked. */
  function pickProduct(key: string, productId: string) {
    const p = products.find((x) => x.id === productId);
    updateLine(key, {
      productId,
      unitCost: p ? String(p.default_cost_price) : '',
      sellPrice: p ? String(p.default_sell_price) : '',
      locationId: p?.default_location_id ?? '',
    });
  }

  const total = lines.reduce(
    (s, l) => s + round2((Number(l.qty) || 0) * (Number(l.unitCost) || 0)),
    0,
  );

  const valid =
    vendorId !== '' &&
    lines.some((l) => l.productId && Number(l.qty) > 0) &&
    lines
      .filter((l) => l.productId)
      .every((l) => Number(l.qty) > 0 && l.locationId !== '');

  async function save() {
    setSaving(true);
    const supabase = createClient();

    const usable = lines.filter((l) => l.productId && Number(l.qty) > 0);
    const subtotal = usable.reduce(
      (s, l) => s + round2(Number(l.qty) * Number(l.unitCost || 0)),
      0,
    );

    const { data: invoice, error: invError } = await supabase
      .from('purchase_invoices')
      .insert({
        vendor_id: vendorId,
        invoice_no: invoiceNo.trim() || `MAN-${Date.now().toString().slice(-8)}`,
        invoice_date: invoiceDate,
        subtotal,
        total: subtotal,
        source: 'manual',
        status: 'draft',
      } as never)
      .select('id')
      .single();

    if (invError || !invoice) {
      setSaving(false);
      toast.error(t.errors.generic, invError?.message);
      return;
    }

    const { error: itemError } = await supabase.from('purchase_invoice_items').insert(
      usable.map((l) => ({
        invoice_id: invoice.id,
        product_id: l.productId,
        raw_name: products.find((p) => p.id === l.productId)?.name ?? '',
        qty: Number(l.qty),
        free_qty: Number(l.freeQty) || 0,
        unit_cost: Number(l.unitCost) || 0,
        sell_price: l.sellPrice === '' ? null : Number(l.sellPrice),
        batch_no: l.batchNo || null,
        exp_date: l.expDate || null,
        location_id: l.locationId || null,
        line_total: round2(Number(l.qty) * (Number(l.unitCost) || 0)),
        missing_fields: [],
      })) as never,
    );

    if (itemError) {
      setSaving(false);
      toast.error(t.errors.generic, itemError.message);
      return;
    }

    // Post straight to stock: a manual entry has no gaps to fill by definition.
    const { data, error } = await supabase.rpc('commit_purchase_invoice', {
      p_invoice: invoice.id,
      p_lines: [],
    });

    setSaving(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    const created = (data as { batches_created?: number } | null)?.batches_created ?? 0;
    toast.success(t.stockIn.committed, `${created} ${t.stockIn.committedCount}`);
    setLines([blankLine()]);
    setInvoiceNo('');
    onSaved();
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>{t.stockIn.manualTitle}</CardTitle>
        <p className="text-sm text-muted-foreground">{t.stockIn.manualHelp}</p>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t.stockIn.vendorLabel} required>
            <Select value={vendorId} onValueChange={setVendorId}>
              <SelectTrigger>
                <SelectValue placeholder={t.common.search} />
              </SelectTrigger>
              <SelectContent>
                {vendors.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.company_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label={t.stockIn.invoiceNoLabel}>
            <Input
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder={t.common.optional}
            />
          </Field>

          <Field label={t.stockIn.invoiceDateLabel}>
            <Input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="tabular"
            />
          </Field>
        </div>

        <div className="space-y-2">
          {lines.map((line) => (
            <div
              key={line.key}
              className="grid gap-2 rounded-lg border border-border p-3 lg:grid-cols-[2fr_repeat(5,1fr)_auto]"
            >
              <Select
                value={line.productId}
                onValueChange={(v) => pickProduct(line.key, v)}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder={t.inventory.productName} />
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

              <Input
                type="number"
                inputMode="decimal"
                placeholder={t.common.qty}
                value={line.qty}
                onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                className="h-9 text-right text-sm tabular"
              />
              <Input
                type="number"
                inputMode="decimal"
                placeholder={t.inventory.costPrice}
                value={line.unitCost}
                onChange={(e) => updateLine(line.key, { unitCost: e.target.value })}
                className="h-9 text-right text-sm tabular"
              />
              <Input
                type="number"
                inputMode="decimal"
                placeholder={t.inventory.sellPrice}
                value={line.sellPrice}
                onChange={(e) => updateLine(line.key, { sellPrice: e.target.value })}
                className="h-9 text-right text-sm tabular"
              />
              <Input
                placeholder={t.inventory.batchNo}
                value={line.batchNo}
                onChange={(e) => updateLine(line.key, { batchNo: e.target.value })}
                className="h-9 text-sm"
              />
              <Input
                type="date"
                value={line.expDate}
                onChange={(e) => updateLine(line.key, { expDate: e.target.value })}
                className="h-9 text-sm tabular"
              />

              <div className="flex items-center gap-1.5">
                <Select
                  value={line.locationId}
                  onValueChange={(v) => updateLine(line.key, { locationId: v })}
                >
                  <SelectTrigger className="h-9 min-w-36 text-sm">
                    <SelectValue placeholder={t.stockIn.shelfLocation} />
                  </SelectTrigger>
                  <SelectContent>
                    {racks.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.full_path}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setLines((p) => p.filter((x) => x.key !== line.key))}
                  disabled={lines.length === 1}
                  aria-label={t.stockIn.removeRow}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" onClick={() => setLines((p) => [...p, blankLine()])}>
            <Plus className="size-4" />
            {t.stockIn.addRow}
          </Button>

          <div className="flex items-center gap-4">
            <span className="text-sm">
              {t.common.total}:{' '}
              <span className="font-semibold tabular">{money(total)}</span>
            </span>
            <Button onClick={save} loading={saving} disabled={!valid}>
              {!saving ? <PackageCheck className="size-4" /> : null}
              {saving ? t.stockIn.committing : t.stockIn.commitToStock}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
