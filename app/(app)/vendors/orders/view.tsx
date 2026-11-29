'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardList, Plus, Trash2 } from 'lucide-react';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, PageHeader } from '@/components/app/common';
import type { Product, Vendor, VendorOrder, VendorOrderItem } from '@/lib/types/database';

interface DraftLine {
  key: string;
  productId: string;
  rawName: string;
  qty: string;
  unitCost: string;
}

export function VendorOrdersView({
  orders,
  items,
  vendors,
  products,
}: {
  orders: VendorOrder[];
  items: VendorOrderItem[];
  vendors: Vendor[];
  products: Product[];
}) {
  const { t, locale, n } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const [open, setOpen] = React.useState(false);
  const [vendorId, setVendorId] = React.useState('');
  const [orderNo, setOrderNo] = React.useState('');
  const [repName, setRepName] = React.useState('');
  const [orderedAt, setOrderedAt] = React.useState(new Date().toISOString().slice(0, 10));
  const [expectedAt, setExpectedAt] = React.useState('');
  const [note, setNote] = React.useState('');
  const [lines, setLines] = React.useState<DraftLine[]>([
    { key: crypto.randomUUID(), productId: '', rawName: '', qty: '', unitCost: '' },
  ]);
  const [saving, setSaving] = React.useState(false);

  const itemsByOrder = React.useMemo(() => {
    const map = new Map<string, VendorOrderItem[]>();
    for (const i of items) map.set(i.order_id, [...(map.get(i.order_id) ?? []), i]);
    return map;
  }, [items]);

  async function save() {
    if (!vendorId || !orderNo.trim()) return;
    setSaving(true);
    const supabase = createClient();

    const { data: order, error } = await supabase
      .from('vendor_orders')
      .insert({
        vendor_id: vendorId,
        order_no: orderNo.trim(),
        rep_name: repName.trim() || null,
        ordered_at: orderedAt,
        expected_at: expectedAt || null,
        note: note.trim() || null,
      } as never)
      .select('id')
      .single();

    if (error || !order) {
      setSaving(false);
      toast.error(t.errors.generic, error?.message);
      return;
    }

    const usable = lines.filter((l) => (l.productId || l.rawName.trim()) && Number(l.qty) > 0);
    if (usable.length > 0) {
      await supabase.from('vendor_order_items').insert(
        usable.map((l) => ({
          order_id: order.id,
          product_id: l.productId || null,
          product_name_raw:
            l.rawName.trim() || products.find((p) => p.id === l.productId)?.name || null,
          qty_ordered: Number(l.qty),
          unit_cost: Number(l.unitCost) || 0,
        })) as never,
      );
    }

    setSaving(false);
    setOpen(false);
    setOrderNo('');
    setRepName('');
    setNote('');
    setLines([{ key: crypto.randomUUID(), productId: '', rawName: '', qty: '', unitCost: '' }]);
    toast.success(t.vendors.addOrder);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.vendors.orders}
        description={t.vendors.ordersSubtitle}
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            {t.vendors.addOrder}
          </Button>
        }
      />

      {orders.length === 0 ? (
        <Card>
          <CardContent className="p-5">
            <EmptyState
              title={t.common.noData}
              description={t.vendors.orderNoHelp}
              icon={ClipboardList}
              action={
                <Button size="sm" onClick={() => setOpen(true)}>
                  <Plus className="size-4" />
                  {t.vendors.addOrder}
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const orderItems = itemsByOrder.get(o.id) ?? [];
            const vendor = vendors.find((v) => v.id === o.vendor_id);
            return (
              <Card key={o.id}>
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-semibold">
                        <span className="font-mono">{o.order_no}</span>
                        <Badge
                          variant={
                            o.status === 'received'
                              ? 'ok'
                              : o.status === 'open'
                                ? 'info'
                                : o.status === 'canceled'
                                  ? 'muted'
                                  : 'warn'
                          }
                          size="sm"
                        >
                          {t.vendors.orderStatus[o.status]}
                        </Badge>
                      </p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {vendor?.company_name ?? '—'}
                        {o.rep_name ? ` · ${o.rep_name}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular">
                        {t.vendors.orderedAt}: {o.ordered_at}
                        {o.expected_at ? ` · ${t.vendors.expectedAt}: ${o.expected_at}` : ''}
                      </p>
                    </div>
                  </div>

                  {orderItems.length > 0 ? (
                    <div className="mt-3">
                      <Table stacked>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{t.vendors.itemsOrdered}</TableHead>
                            <TableHead className="text-end">{t.vendors.qtyOrdered}</TableHead>
                            <TableHead className="text-end">{t.vendors.qtyReceived}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {orderItems.map((i) => {
                            const complete =
                              Number(i.qty_received) >= Number(i.qty_ordered);
                            return (
                              <TableRow key={i.id}>
                                <TableCell className="text-sm">
                                  {i.product_name_raw ??
                                    products.find((p) => p.id === i.product_id)?.name ??
                                    '—'}
                                </TableCell>
                                <TableCell className="text-end tabular" data-label={t.vendors.qtyOrdered}>
                                  {n(Number(i.qty_ordered))}
                                </TableCell>
                                <TableCell className="text-end" data-label={t.vendors.qtyReceived}>
                                  <Badge variant={complete ? 'ok' : 'warn'} size="sm">
                                    {n(Number(i.qty_received))}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  ) : null}

                  {o.note ? (
                    <p className="mt-2 text-xs text-muted-foreground">{o.note}</p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{t.vendors.addOrder}</DialogTitle>
            <DialogDescription>{t.vendors.orderNoHelp}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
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

            <Field label={t.vendors.orderNo} required>
              <Input
                value={orderNo}
                onChange={(e) => setOrderNo(e.target.value)}
                placeholder="SQ-ORD-88412"
                className="font-mono"
              />
            </Field>

            <Field label={t.vendors.repName}>
              <Input value={repName} onChange={(e) => setRepName(e.target.value)} />
            </Field>

            <Field label={t.vendors.orderedAt}>
              <Input
                type="date"
                value={orderedAt}
                onChange={(e) => setOrderedAt(e.target.value)}
                className="tabular"
              />
            </Field>

            <Field label={t.vendors.expectedAt}>
              <Input
                type="date"
                value={expectedAt}
                onChange={(e) => setExpectedAt(e.target.value)}
                className="tabular"
              />
            </Field>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">{t.vendors.itemsOrdered}</p>
            {lines.map((line) => (
              <div key={line.key} className="grid grid-cols-[2fr_1fr_1fr_auto] gap-2">
                <Select
                  value={line.productId}
                  onValueChange={(v) =>
                    setLines((p) =>
                      p.map((x) =>
                        x.key === line.key
                          ? {
                              ...x,
                              productId: v,
                              unitCost: String(
                                products.find((pr) => pr.id === v)?.default_cost_price ?? '',
                              ),
                            }
                          : x,
                      ),
                    )
                  }
                >
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder={t.inventory.productName} />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {locale === 'bn' && p.name_bn ? p.name_bn : p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  placeholder={t.common.qty}
                  value={line.qty}
                  onChange={(e) =>
                    setLines((p) =>
                      p.map((x) => (x.key === line.key ? { ...x, qty: e.target.value } : x)),
                    )
                  }
                  className="h-9 text-end text-sm tabular"
                />
                <Input
                  type="number"
                  placeholder={t.inventory.costPrice}
                  value={line.unitCost}
                  onChange={(e) =>
                    setLines((p) =>
                      p.map((x) => (x.key === line.key ? { ...x, unitCost: e.target.value } : x)),
                    )
                  }
                  className="h-9 text-end text-sm tabular"
                />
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
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setLines((p) => [
                  ...p,
                  { key: crypto.randomUUID(), productId: '', rawName: '', qty: '', unitCost: '' },
                ])
              }
            >
              <Plus className="size-4" />
              {t.stockIn.addRow}
            </Button>
          </div>

          <Textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.common.note}
          />

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              {t.common.cancel}
            </Button>
            <Button onClick={save} loading={saving} disabled={!vendorId || !orderNo.trim()}>
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
