'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  ChefHat,
  CircleCheck,
  Clock,
  Plus,
  Receipt,
  Send,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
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
import { EmptyState, PageHeader, StatTile } from '@/components/app/common';
import { cn, mapDbError } from '@/lib/utils';
import type {
  Customer,
  PaymentMethod,
  RestaurantOrder,
  RestaurantOrderItem,
  RestaurantTable,
  RestoOrderStatus,
  RestoOrderType,
  VMenuAvailability,
} from '@/lib/types/database';

const STATUS_FLOW: Record<string, RestoOrderStatus | null> = {
  open: 'sent_to_kitchen',
  sent_to_kitchen: 'preparing',
  preparing: 'ready',
  ready: 'served',
  served: null,
};

const STATUS_TONE: Record<string, 'muted' | 'info' | 'warn' | 'ok'> = {
  open: 'muted',
  sent_to_kitchen: 'info',
  preparing: 'warn',
  ready: 'ok',
  served: 'ok',
};

export function OrdersView({
  orders,
  items,
  tables,
  menu,
  customers,
}: {
  orders: RestaurantOrder[];
  items: RestaurantOrderItem[];
  tables: RestaurantTable[];
  menu: VMenuAvailability[];
  customers: Customer[];
}) {
  const { t, n, money } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const [newOpen, setNewOpen] = React.useState(false);
  const [addItemFor, setAddItemFor] = React.useState<RestaurantOrder | null>(null);
  const [billFor, setBillFor] = React.useState<RestaurantOrder | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const itemsByOrder = React.useMemo(() => {
    const map = new Map<string, RestaurantOrderItem[]>();
    for (const i of items) map.set(i.order_id, [...(map.get(i.order_id) ?? []), i]);
    return map;
  }, [items]);

  const supabase = createClient();

  async function advance(order: RestaurantOrder) {
    const next = STATUS_FLOW[order.status];
    if (!next) return;

    setBusy(order.id);

    // Moving the order forward moves its lines with it. Marking an item
    // "served" is what consumes its recipe ingredients (trigger in 0006).
    const patch: Record<string, unknown> = { status: next };
    if (next === 'sent_to_kitchen') patch.kitchen_at = new Date().toISOString();
    if (next === 'served') patch.served_at = new Date().toISOString();

    const { error } = await supabase
      .from('restaurant_orders')
      .update(patch as never)
      .eq('id', order.id);

    if (!error && (next === 'ready' || next === 'served')) {
      await supabase
        .from('restaurant_order_items')
        .update({ status: next === 'served' ? 'served' : 'ready' } as never)
        .eq('order_id', order.id)
        .neq('status', 'void');
    }

    setBusy(null);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    router.refresh();
  }

  async function cancelOrder(order: RestaurantOrder) {
    setBusy(order.id);
    const { error } = await supabase
      .from('restaurant_orders')
      .update({ status: 'canceled', closed_at: new Date().toISOString() } as never)
      .eq('id', order.id);

    if (!error && order.table_id) {
      await supabase
        .from('restaurant_tables')
        .update({ status: 'free' } as never)
        .eq('id', order.table_id);
    }

    setBusy(null);
    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }
    router.refresh();
  }

  const preparing = orders.filter((o) => o.status === 'preparing').length;
  const ready = orders.filter((o) => o.status === 'ready').length;
  const openTotal = orders.reduce((s, o) => s + Number(o.total ?? 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.restaurant.kot}
        actions={
          <Button size="sm" onClick={() => setNewOpen(true)}>
            <Plus className="size-4" />
            {t.restaurant.newOrder}
          </Button>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.restaurant.orders} value={n(orders.length)} icon={Clock} />
        <StatTile
          label={t.restaurant.orderStatus.preparing}
          value={n(preparing)}
          icon={ChefHat}
          tone={preparing > 0 ? 'warn' : 'default'}
        />
        <StatTile
          label={t.restaurant.orderStatus.ready}
          value={n(ready)}
          icon={CircleCheck}
          tone={ready > 0 ? 'ok' : 'default'}
        />
        <StatTile label={t.common.total} value={money(openTotal)} icon={Receipt} />
      </section>

      {orders.length === 0 ? (
        <Card>
          <CardContent className="p-5">
            <EmptyState
              title={t.restaurant.noOpenOrders}
              icon={Utensils}
              action={
                <Button size="sm" onClick={() => setNewOpen(true)}>
                  <Plus className="size-4" />
                  {t.restaurant.newOrder}
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {orders.map((order) => {
            const orderItems = itemsByOrder.get(order.id) ?? [];
            const table = tables.find((x) => x.id === order.table_id);
            const next = STATUS_FLOW[order.status];
            const minutes = Math.max(
              0,
              Math.round((Date.now() - new Date(order.opened_at).getTime()) / 60000),
            );

            return (
              <Card
                key={order.id}
                className={cn(
                  order.status === 'ready' && 'border-ok-border',
                  order.status === 'preparing' && 'border-warn-border',
                )}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="font-mono text-sm">{order.order_no}</CardTitle>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {table ? table.name : t.restaurant.orderType[order.order_type]}
                        {order.guests ? ` · ${n(order.guests)} ${t.restaurant.guests}` : ''}
                        {` · ${n(minutes)}m`}
                      </p>
                    </div>
                    <Badge variant={STATUS_TONE[order.status] ?? 'muted'} size="sm" dot>
                      {t.restaurant.orderStatus[order.status]}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <ul className="space-y-1 text-sm">
                    {orderItems.length === 0 ? (
                      <li className="text-xs text-muted-foreground">{t.common.noData}</li>
                    ) : (
                      orderItems.map((i) => (
                        <li key={i.id} className="flex items-baseline justify-between gap-2">
                          <span className="min-w-0 truncate">
                            <span className="mr-1.5 font-medium tabular">
                              {n(Number(i.qty))}×
                            </span>
                            {i.product_name_snapshot}
                          </span>
                          <span className="shrink-0 tabular text-muted-foreground">
                            {money(Number(i.line_total))}
                          </span>
                        </li>
                      ))
                    )}
                  </ul>

                  {order.note ? (
                    <p className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                      {order.note}
                    </p>
                  ) : null}

                  <div className="flex items-baseline justify-between border-t border-border pt-2">
                    <span className="text-sm text-muted-foreground">{t.common.total}</span>
                    <span className="font-semibold tabular">{money(Number(order.total))}</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAddItemFor(order)}
                      disabled={busy === order.id}
                    >
                      <Plus className="size-3.5" />
                      {t.common.add}
                    </Button>

                    {next ? (
                      <Button
                        size="sm"
                        onClick={() => advance(order)}
                        loading={busy === order.id}
                      >
                        {next === 'sent_to_kitchen' ? (
                          <>
                            <Send className="size-3.5" />
                            {t.restaurant.sendToKitchen}
                          </>
                        ) : next === 'ready' ? (
                          t.restaurant.markReady
                        ) : next === 'served' ? (
                          t.restaurant.markServed
                        ) : (
                          t.restaurant.orderStatus[next]
                        )}
                      </Button>
                    ) : null}

                    <Button
                      variant="success"
                      size="sm"
                      onClick={() => setBillFor(order)}
                      disabled={orderItems.length === 0 || busy === order.id}
                    >
                      <Receipt className="size-3.5" />
                      {t.restaurant.billOrder}
                    </Button>

                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => cancelOrder(order)}
                      disabled={busy === order.id}
                      aria-label={t.common.cancel}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <NewOrderDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        tables={tables}
        customers={customers}
        onCreated={() => {
          setNewOpen(false);
          router.refresh();
        }}
      />

      <AddItemDialog
        order={addItemFor}
        menu={menu}
        onClose={() => setAddItemFor(null)}
        onAdded={() => {
          setAddItemFor(null);
          router.refresh();
        }}
      />

      <BillDialog
        order={billFor}
        customers={customers}
        onClose={() => setBillFor(null)}
        onBilled={() => {
          setBillFor(null);
          router.refresh();
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------ New order */

function NewOrderDialog({
  open,
  onOpenChange,
  tables,
  customers,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tables: RestaurantTable[];
  customers: Customer[];
  onCreated: () => void;
}) {
  const { t } = useI18n();
  const toast = useToast();

  const [orderType, setOrderType] = React.useState<RestoOrderType>('dine_in');
  const [tableId, setTableId] = React.useState('');
  const [guests, setGuests] = React.useState('');
  const [customerId, setCustomerId] = React.useState('');
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  async function save() {
    setSaving(true);
    const supabase = createClient();

    const { error } = await supabase.from('restaurant_orders').insert({
      table_id: orderType === 'dine_in' ? tableId || null : null,
      order_type: orderType,
      customer_id: customerId || null,
      guests: Number(guests) || null,
      note: note.trim() || null,
    } as never);

    if (!error && orderType === 'dine_in' && tableId) {
      await supabase
        .from('restaurant_tables')
        .update({ status: 'occupied' } as never)
        .eq('id', tableId);
    }

    setSaving(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    setTableId('');
    setGuests('');
    setNote('');
    onCreated();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t.restaurant.newOrder}</DialogTitle>
        </DialogHeader>

        <Field label={t.restaurant.orders}>
          <div className="grid grid-cols-3 gap-1.5">
            {(['dine_in', 'takeaway', 'delivery'] as RestoOrderType[]).map((ty) => (
              <Button
                key={ty}
                type="button"
                variant={orderType === ty ? 'default' : 'outline'}
                size="sm"
                onClick={() => setOrderType(ty)}
                className="text-xs"
              >
                {t.restaurant.orderType[ty]}
              </Button>
            ))}
          </div>
        </Field>

        {orderType === 'dine_in' ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t.restaurant.tables}>
              <Select value={tableId} onValueChange={setTableId}>
                <SelectTrigger>
                  <SelectValue placeholder={t.common.search} />
                </SelectTrigger>
                <SelectContent>
                  {tables.map((tb) => (
                    <SelectItem key={tb.id} value={tb.id} disabled={tb.status === 'occupied'}>
                      {tb.name} · {t.restaurant.tableStatus[tb.status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t.restaurant.guests}>
              <Input
                type="number"
                inputMode="numeric"
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                className="text-right tabular"
              />
            </Field>
          </div>
        ) : null}

        <Field label={`${t.pos.customer} (${t.common.optional})`}>
          <Select value={customerId} onValueChange={setCustomerId}>
            <SelectTrigger>
              <SelectValue placeholder={t.pos.guestMode} />
            </SelectTrigger>
            <SelectContent>
              {customers.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label={t.common.note}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button onClick={save} loading={saving}>
            {t.common.create}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------- Add item */

function AddItemDialog({
  order,
  menu,
  onClose,
  onAdded,
}: {
  order: RestaurantOrder | null;
  menu: VMenuAvailability[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const { t, locale, n, money } = useI18n();
  const toast = useToast();
  const [query, setQuery] = React.useState('');
  const [busy, setBusy] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return menu;
    return menu.filter((m) =>
      [m.name, m.name_bn].filter(Boolean).some((f) => String(f).toLowerCase().includes(q)),
    );
  }, [menu, query]);

  async function add(item: VMenuAvailability) {
    if (!order) return;
    setBusy(item.product_id);

    // The DB guard is authoritative: it re-checks ingredient availability and
    // refuses the line outright if the dish cannot be made.
    const { error } = await createClient()
      .from('restaurant_order_items')
      .insert({
        order_id: order.id,
        product_id: item.product_id,
        qty: 1,
        unit_price: Number(item.price),
      } as never);

    setBusy(null);

    if (error) {
      const key = mapDbError(error.message) as keyof typeof t.errors;
      toast.error(t.errors[key] ?? t.errors.generic, error.message);
      return;
    }
    onAdded();
  }

  return (
    <Dialog open={order !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.restaurant.menu}</DialogTitle>
          <DialogDescription>{order?.order_no}</DialogDescription>
        </DialogHeader>

        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.common.search}
          autoFocus
        />

        <ul className="max-h-80 space-y-1 overflow-y-auto">
          {filtered.map((item) => {
            const servings = Number(item.max_servings ?? 0);
            const disabled = !item.is_orderable;
            return (
              <li key={item.product_id}>
                <button
                  type="button"
                  disabled={disabled || busy === item.product_id}
                  onClick={() => add(item)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
                    disabled
                      ? 'cursor-not-allowed border-transparent opacity-50'
                      : 'border-transparent hover:border-border hover:bg-accent',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {locale === 'bn' && item.name_bn ? item.name_bn : item.name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {disabled
                        ? `${t.restaurant.notOrderable}${
                            item.limiting_ingredient ? ` · ${item.limiting_ingredient}` : ''
                          }`
                        : `${n(servings)} ${t.restaurant.servings}`}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular">
                    {money(Number(item.price))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t.common.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ----------------------------------------------------------------- Bill */

function BillDialog({
  order,
  customers,
  onClose,
  onBilled,
}: {
  order: RestaurantOrder | null;
  customers: Customer[];
  onClose: () => void;
  onBilled: () => void;
}) {
  const { t, money } = useI18n();
  const toast = useToast();

  const [paid, setPaid] = React.useState('');
  const [method, setMethod] = React.useState<PaymentMethod>('cash');
  const [customerId, setCustomerId] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (order) {
      setPaid(String(order.total ?? 0));
      setCustomerId(order.customer_id ?? '');
    }
  }, [order]);

  async function bill() {
    if (!order) return;
    setSaving(true);

    const { error } = await createClient().rpc('bill_restaurant_order', {
      p_order: order.id,
      p_paid_amount: Number(paid) || 0,
      p_payment_method: method,
      p_customer: customerId || undefined,
    });

    setSaving(false);

    if (error) {
      const key = mapDbError(error.message) as keyof typeof t.errors;
      toast.error(t.errors[key] ?? t.errors.generic, error.message);
      return;
    }

    toast.success(t.pos.saleComplete);
    onBilled();
  }

  const total = Number(order?.total ?? 0);
  const due = Math.max(total - (Number(paid) || 0), 0);

  return (
    <Dialog open={order !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t.restaurant.billOrder}</DialogTitle>
          <DialogDescription>
            {order?.order_no} · {money(total)}
          </DialogDescription>
        </DialogHeader>

        <Field label={t.pos.amountPaid}>
          <Input
            type="number"
            inputMode="decimal"
            value={paid}
            onChange={(e) => setPaid(e.target.value)}
            className="text-right text-lg tabular"
            autoFocus
          />
        </Field>

        <Field label={t.pos.paymentMethod}>
          <div className="grid grid-cols-3 gap-1.5">
            {(['cash', 'bkash', 'nagad', 'rocket', 'card', 'bank'] as const).map((m) => (
              <Button
                key={m}
                type="button"
                variant={method === m ? 'default' : 'outline'}
                size="sm"
                onClick={() => setMethod(m)}
                className="text-xs"
              >
                {t.pos[m]}
              </Button>
            ))}
          </div>
        </Field>

        {due > 0 ? (
          <>
            <div className="flex justify-between rounded-lg bg-warn-soft px-3 py-2 text-sm font-medium text-warn-fg">
              <span>{t.pos.remainingDue}</span>
              <span className="tabular">{money(due)}</span>
            </div>
            <Field label={t.pos.registeredCustomer} required>
              <Select value={customerId} onValueChange={setCustomerId}>
                <SelectTrigger>
                  <SelectValue placeholder={t.pos.selectCustomer} />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button onClick={bill} loading={saving} disabled={due > 0 && !customerId}>
            <Receipt className="size-4" />
            {t.restaurant.billOrder}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
