'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Download, MapPin, Package, Pencil, Plus, Search } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/misc';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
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
import { EmptyState, ExpiryBadge, PageHeader, StatTile } from '@/components/app/common';
import { cn, downloadCsv, suggestSku, toCsv } from '@/lib/utils';
import type {
  BusinessType,
  Category,
  LocationRow,
  Product,
  Unit,
  VProductStock,
} from '@/lib/types/database';

type StatusFilter = 'all' | 'ok' | 'low' | 'out_of_stock';

export function ProductsView({
  businessType,
  rows,
  categories,
  locations,
  units,
}: {
  businessType: BusinessType;
  rows: VProductStock[];
  categories: Category[];
  locations: LocationRow[];
  units: Unit[];
}) {
  const { t, locale, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const isPharmacy = businessType === 'pharmacy';

  const [query, setQuery] = React.useState('');
  const [status, setStatus] = React.useState<StatusFilter>('all');
  const [addOpen, setAddOpen] = React.useState(false);
  // The stock table renders a VIEW, which has no editable columns. Clicking
  // edit fetches the underlying product row so the dialog has real values to
  // start from rather than the view's derived ones.
  const [editProduct, setEditProduct] = React.useState<Product | null>(null);
  const [loadingEdit, setLoadingEdit] = React.useState<string | null>(null);

  async function openEdit(productId: string) {
    setLoadingEdit(productId);
    const { data, error } = await createClient()
      .from('products')
      .select('*')
      .eq('id', productId)
      .maybeSingle();
    setLoadingEdit(null);

    if (error || !data) {
      toast.error(t.errors.generic, error?.message);
      return;
    }
    setEditProduct(data as Product);
  }

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== 'all' && r.stock_status !== status) return false;
      if (!q) return true;
      return [r.name, r.name_bn, r.generic_name, r.brand, r.sku]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q));
    });
  }, [rows, query, status]);

  const totals = rows.reduce(
    (acc, r) => ({
      cost: acc.cost + Number(r.stock_value_cost ?? 0),
      retail: acc.retail + Number(r.stock_value_retail ?? 0),
      low: acc.low + (r.stock_status === 'low' ? 1 : 0),
      out: acc.out + (r.stock_status === 'out_of_stock' ? 1 : 0),
    }),
    { cost: 0, retail: 0, low: 0, out: 0 },
  );

  function exportCsv() {
    downloadCsv(
      `products-${new Date().toISOString().slice(0, 10)}`,
      toCsv(
        filtered.map((r) => ({
          sku: r.sku,
          name: r.name,
          generic: r.generic_name ?? '',
          brand: r.brand ?? '',
          unit: r.unit_code,
          pack_size: r.pack_size ?? '',
          qty_sellable: r.qty_sellable,
          qty_expired: r.qty_expired,
          reorder_level: r.reorder_level,
          cost_price: r.default_cost_price,
          sell_price: r.default_sell_price,
          stock_value_cost: r.stock_value_cost,
          nearest_exp_date: r.nearest_exp_date ?? '',
          location: r.pick_location ?? '',
          status: r.stock_status,
        })),
      ),
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.inventory.products}
        description={isPharmacy ? t.inventory.multiUnitHelp : undefined}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="size-4" />
              {t.common.export}
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              {t.inventory.addProduct}
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.dashboard.totalSkus} value={n(rows.length)} icon={Package} />
        <StatTile label={t.dashboard.stockValue} value={money(totals.cost)} />
        <StatTile
          label={t.dashboard.lowStock}
          value={n(totals.low)}
          tone={totals.low > 0 ? 'warn' : 'default'}
        />
        <StatTile
          label={t.dashboard.outOfStock}
          value={n(totals.out)}
          tone={totals.out > 0 ? 'danger' : 'default'}
        />
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            className="ps-9"
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger className="sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t.common.all}</SelectItem>
            <SelectItem value="ok">{t.inventory.stockStatus.ok}</SelectItem>
            <SelectItem value="low">{t.inventory.stockStatus.low}</SelectItem>
            <SelectItem value="out_of_stock">{t.inventory.stockStatus.out_of_stock}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="px-0 py-0">
          {filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={rows.length === 0 ? t.common.noData : t.common.noResults}
                icon={Package}
                action={
                  rows.length === 0 ? (
                    <Button size="sm" onClick={() => setAddOpen(true)}>
                      <Plus className="size-4" />
                      {t.inventory.addProduct}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <Table stacked>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.inventory.productName}</TableHead>
                  {isPharmacy ? (
                    <TableHead className="hidden lg:table-cell">
                      {t.inventory.genericName}
                    </TableHead>
                  ) : null}
                  <TableHead className="text-end">{t.inventory.stockOnHand}</TableHead>
                  <TableHead className="hidden text-end sm:table-cell">
                    {t.inventory.sellPrice}
                  </TableHead>
                  <TableHead className="hidden text-end md:table-cell">
                    {t.dashboard.stockValue}
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">{t.inventory.expDate}</TableHead>
                  <TableHead className="hidden xl:table-cell">{t.pos.location}</TableHead>
                  <TableHead>{t.common.status}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow
                    key={r.product_id}
                    className={cn(r.stock_status === 'out_of_stock' && 'bg-danger-soft/20')}
                  >
                    <TableCell>
                      <span className="block font-medium">
                        {locale === 'bn' && r.name_bn ? r.name_bn : r.name}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {[r.sku, r.pack_size, r.brand].filter(Boolean).join(' · ')}
                      </span>
                    </TableCell>
                    {isPharmacy ? (
                      <TableCell className="hidden text-sm text-muted-foreground lg:table-cell" data-label={t.inventory.genericName}>
                        {r.generic_name ?? '—'}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-end" data-label={t.inventory.stockOnHand}>
                      <span className="font-medium tabular">
                        {n(Number(r.qty_sellable))} {r.unit_code}
                      </span>
                      {Number(r.qty_expired) > 0 ? (
                        <span className="block text-xs text-danger">
                          {n(Number(r.qty_expired))} {t.inventory.expiredQty}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="hidden text-end tabular sm:table-cell" data-label={t.inventory.sellPrice}>
                      {money(Number(r.default_sell_price))}
                    </TableCell>
                    <TableCell className="hidden text-end tabular md:table-cell" data-label={t.dashboard.stockValue}>
                      {money(Number(r.stock_value_cost))}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell" data-label={t.inventory.expDate}>
                      {r.nearest_exp_date ? (
                        <ExpiryBadge expDate={r.nearest_exp_date} showDate={false} />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden xl:table-cell" data-label={t.pos.location}>
                      {r.pick_location ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="size-3" aria-hidden />
                          {r.pick_location}
                        </span>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell data-label={t.common.status}>
                      <Badge
                        variant={
                          r.stock_status === 'ok'
                            ? 'ok'
                            : r.stock_status === 'low'
                              ? 'warn'
                              : 'danger'
                        }
                        size="sm"
                        dot
                      >
                        {t.inventory.stockStatus[r.stock_status as 'ok' | 'low' | 'out_of_stock']}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={loadingEdit === r.product_id}
                        onClick={() => openEdit(r.product_id as string)}
                      >
                        <Pencil className="size-4" />
                        <span className="sr-only">{t.common.edit}</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AddProductDialog
        key={editProduct?.id ?? 'new'}
        product={editProduct}
        open={addOpen || editProduct !== null}
        onOpenChange={(o) => {
          if (!o) {
            setAddOpen(false);
            setEditProduct(null);
          }
        }}
        businessType={businessType}
        categories={categories}
        locations={locations}
        units={units}
        onCreated={() => {
          toast.success(editProduct ? t.common.updated : t.common.created);
          setAddOpen(false);
          setEditProduct(null);
          router.refresh();
        }}
      />
    </div>
  );
}

function AddProductDialog({
  product,
  open,
  onOpenChange,
  businessType,
  categories,
  locations,
  units,
  onCreated,
}: {
  product: Product | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  businessType: BusinessType;
  categories: Category[];
  locations: LocationRow[];
  units: Unit[];
  onCreated: () => void;
}) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const isPharmacy = businessType === 'pharmacy';
  const isEdit = product !== null;

  const num = (v: number | null | undefined) => (Number(v) > 0 ? String(v) : '');

  const [name, setName] = React.useState(product?.name ?? '');
  const [nameBn, setNameBn] = React.useState(product?.name_bn ?? '');
  const [generic, setGeneric] = React.useState(product?.generic_name ?? '');
  const [brand, setBrand] = React.useState(product?.brand ?? '');
  const [sku, setSku] = React.useState(product?.sku ?? '');
  const [barcode, setBarcode] = React.useState(product?.barcode ?? '');
  const [categoryId, setCategoryId] = React.useState<string>(product?.category_id ?? '');
  const [unit, setUnit] = React.useState(product?.unit_code ?? 'pcs');
  const [packSize, setPackSize] = React.useState(product?.pack_size ?? '');
  const [cost, setCost] = React.useState(num(product?.default_cost_price));
  const [price, setPrice] = React.useState(num(product?.default_sell_price));
  const [reorder, setReorder] = React.useState(num(product?.reorder_level));
  const [locationId, setLocationId] = React.useState<string>(product?.default_location_id ?? '');
  const [batchTracked, setBatchTracked] = React.useState(
    product?.is_batch_tracked ?? isPharmacy,
  );
  const [expiryTracked, setExpiryTracked] = React.useState(
    product?.is_expiry_tracked ?? isPharmacy,
  );
  const [rx, setRx] = React.useState(product?.requires_prescription ?? false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    // Only suggest an SKU while creating. Rewriting an existing product's SKU
    // because someone fixed a typo in its name would orphan printed labels.
    if (!isEdit && name && !sku) setSku(suggestSku(name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  async function save() {
    if (name.trim().length < 2) return;
    setSaving(true);

    const supabase = createClient();
    const payload = {
      sku: sku.trim() || suggestSku(name),
      barcode: barcode.trim() || null,
      name: name.trim(),
      name_bn: nameBn.trim() || null,
      generic_name: generic.trim() || null,
      brand: brand.trim() || null,
      category_id: categoryId || null,
      unit_code: unit,
      pack_size: packSize.trim() || null,
      default_cost_price: Number(cost) || 0,
      default_sell_price: Number(price) || 0,
      reorder_level: Number(reorder) || 0,
      reorder_qty: (Number(reorder) || 0) * 2,
      default_location_id: locationId || null,
      is_batch_tracked: batchTracked,
      is_expiry_tracked: expiryTracked,
      requires_prescription: rx,
      product_kind: businessType === 'restaurant' ? 'raw_material' : 'goods',
    };

    const { error } = isEdit
      ? await supabase.from('products').update(payload as never).eq('id', product.id)
      : await supabase.from('products').insert(payload as never);

    setSaving(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    onOpenChange(false);
    onCreated();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? t.inventory.editProduct : t.inventory.addProduct}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.inventory.productName} required className="sm:col-span-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>

          <Field label={t.inventory.productNameBn}>
            <Input value={nameBn} onChange={(e) => setNameBn(e.target.value)} />
          </Field>

          <Field label={t.inventory.sku} required>
            <Input value={sku} onChange={(e) => setSku(e.target.value)} />
          </Field>

          {isPharmacy ? (
            <>
              <Field label={t.inventory.genericName}>
                <Input value={generic} onChange={(e) => setGeneric(e.target.value)} />
              </Field>
              <Field label={t.inventory.brand}>
                <Input value={brand} onChange={(e) => setBrand(e.target.value)} />
              </Field>
            </>
          ) : (
            <Field label={t.inventory.brand}>
              <Input value={brand} onChange={(e) => setBrand(e.target.value)} />
            </Field>
          )}

          <Field label={t.inventory.barcode}>
            <Input value={barcode} onChange={(e) => setBarcode(e.target.value)} inputMode="numeric" />
          </Field>

          <Field label={t.inventory.category}>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger>
                <SelectValue placeholder={t.common.none} />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {locale === 'bn' && c.name_bn ? c.name_bn : c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label={t.common.unit} required>
            <Select value={unit} onValueChange={setUnit}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {units.map((u) => (
                  <SelectItem key={u.id} value={u.code}>
                    {locale === 'bn' ? u.name_bn : u.name_en} ({u.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label={t.inventory.packSize}>
            <Input
              value={packSize}
              onChange={(e) => setPackSize(e.target.value)}
              placeholder="10x10, 500 gm"
            />
          </Field>

          <Field label={t.inventory.costPrice}>
            <Input
              type="number"
              inputMode="decimal"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              className="text-end tabular"
            />
          </Field>

          <Field label={t.inventory.sellPrice}>
            <Input
              type="number"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="text-end tabular"
            />
          </Field>

          <Field label={t.inventory.reorderLevel}>
            <Input
              type="number"
              inputMode="decimal"
              value={reorder}
              onChange={(e) => setReorder(e.target.value)}
              className="text-end tabular"
            />
          </Field>

          <Field label={t.inventory.locations}>
            <Select value={locationId} onValueChange={setLocationId}>
              <SelectTrigger>
                <SelectValue placeholder={t.common.none} />
              </SelectTrigger>
              <SelectContent>
                {locations
                  .filter((l) => l.kind === 'rack')
                  .map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.full_path}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="space-y-2 sm:col-span-2">
            <label className="flex items-center gap-2.5 text-sm">
              <Checkbox
                checked={batchTracked}
                onCheckedChange={(c) => setBatchTracked(c === true)}
              />
              {t.inventory.batchTracked}
            </label>
            <label className="flex items-center gap-2.5 text-sm">
              <Checkbox
                checked={expiryTracked}
                onCheckedChange={(c) => setExpiryTracked(c === true)}
              />
              {t.inventory.expiryTracked}
            </label>
            {isPharmacy ? (
              <label className="flex items-center gap-2.5 text-sm">
                <Checkbox checked={rx} onCheckedChange={(c) => setRx(c === true)} />
                {t.inventory.prescriptionRequired}
              </label>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button onClick={save} loading={saving} disabled={name.trim().length < 2}>
            {t.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
