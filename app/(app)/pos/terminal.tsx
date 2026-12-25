'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Ban,
  Check,
  CloudOff,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  Printer,
  Search,
  Send,
  ShoppingCart,
  Trash2,
  UserPlus,
  UserRound,
  UserCheck,
  X,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input, Label } from '@/components/ui/input';
import { Checkbox, Separator } from '@/components/ui/misc';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, InlineNotice, PageHeader } from '@/components/app/common';
import { WhatsappAction } from '@/components/app/whatsapp-action';
import { ReceiptQr } from '@/components/app/receipt-qr';
import { Receipt, type ReceiptData } from '@/components/pos/receipt';
import { cn, expiryBucket, EXPIRY_STYLES, mapDbError, round2 } from '@/lib/utils';
import type { PaymentMethod } from '@/lib/types/database';
import type { PosData } from '@/lib/pos/types';
import {
  invoiceMessage,
  receiptUrl,
  toWhatsappNumber,
  whatsappUrl,
} from '@/lib/pos/whatsapp';
import { dateLocale } from '@/lib/i18n/locales';
import { useOffline } from '@/lib/offline/provider';
import { isUnreachable } from '@/lib/offline/sync';
import { queueRegular, queueSale, regularKey, saveCatalogue } from '@/lib/offline/store';

interface CartLine {
  key: string;
  productId: string;
  name: string;
  unit: string;
  qty: number;
  unitPrice: number;
  maxQty: number | null;
  isMenuItem: boolean;
  expDate: string | null;
  location: string | null;
}

/**
 * Methods a cashier can pick. `credit` and `mixed` are derived from what was
 * actually paid rather than chosen here, so they are intentionally absent.
 */
const PAYMENT_METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'card', 'bank'] as const;

export function PosTerminal({
  businessType,
  products,
  menu,
  customers,
  settings,
  shop,
}: PosData) {
  const { t, locale, n, money } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const { tenantId, online, refresh: refreshQueue } = useOffline();
  const isRestaurant = businessType === 'restaurant';

  const [query, setQuery] = React.useState('');
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [customerId, setCustomerId] = React.useState<string | null>(null);
  const [customerQuery, setCustomerQuery] = React.useState('');
  const [customerPickerOpen, setCustomerPickerOpen] = React.useState(false);
  const [discount, setDiscount] = React.useState(0);
  const [paidInput, setPaidInput] = React.useState<string>('');
  const [method, setMethod] = React.useState<PaymentMethod>('cash');
  const [submitting, setSubmitting] = React.useState(false);
  const [receipt, setReceipt] = React.useState<ReceiptData | null>(null);
  /** True when the receipt on screen is a sale held on this device, not sent. */
  const [heldOnDevice, setHeldOnDevice] = React.useState(false);

  /*
   * Where the receipt should go, if anywhere.
   *
   * Optional on purpose. A shop that sells a single cigarette to a passer-by
   * cannot stop to collect a phone number, and a till that demands one before
   * it will take money is a till that gets abandoned. Nothing else is asked
   * for — no name, no address — because nothing else is needed to hand someone
   * their receipt.
   */
  const [invoicePhone, setInvoicePhone] = React.useState('');
  const [markRegular, setMarkRegular] = React.useState(false);
  /** Set when a sale went through with the tick on: the name is still owed. */
  const [nameOwedFor, setNameOwedFor] = React.useState<string | null>(null);
  const [regularName, setRegularName] = React.useState('');
  const [savingRegular, setSavingRegular] = React.useState(false);
  /** The number the sale on screen was made with; survives resetSale(). */
  const [receiptPhone, setReceiptPhone] = React.useState('');

  // True when the browser refused the automatic WhatsApp window. The receipt
  // then says so, instead of leaving the shopkeeper to wonder whether the
  // message went.
  const [whatsappBlocked, setWhatsappBlocked] = React.useState(false);

  /*
   * The identifier this sale will carry on every attempt, generated once.
   *
   * It is deliberately NOT generated per request. A cashier who presses
   * Complete, sees an error and presses it again must not create a second sale,
   * and neither must the queue when it retries. One cart, one reference, from
   * the first attempt until the sale is cleared.
   */
  const clientRef = React.useRef<string | null>(null);
  function saleReference(): string {
    if (!clientRef.current) clientRef.current = crypto.randomUUID();
    return clientRef.current;
  }

  /*
   * Keep a copy of the till on the device.
   *
   * Written on every load that has a connection, so the offline screen sells
   * from today's prices and today's stock rather than from whenever the app was
   * first opened. Stored whole — see lib/offline/store.ts for why a partial
   * catalogue is the dangerous kind.
   */
  React.useEffect(() => {
    if (!online || !tenantId) return;
    void saveCatalogue({
      tenantId,
      savedAt: new Date().toISOString(),
      businessType,
      products,
      menu,
      customers,
      settings,
      shop,
    });
  }, [online, tenantId, businessType, products, menu, customers, settings, shop]);

  /*
   * Everything below exists so a sale can be made without a mouse.
   *
   * The counter this is for serves a queue of people: name, quantity, next.
   * Reaching for a mouse to click a product card costs about a second a line,
   * and a pharmacy selling three hundred lines a day will simply stop using
   * software that makes them do it.
   */
  const searchRef = React.useRef<HTMLInputElement>(null);
  const paidRef = React.useRef<HTMLInputElement>(null);
  /** One quantity input per cart line, so a new line can be focused at once. */
  const qtyRefs = React.useRef<Record<string, HTMLInputElement | null>>({});

  /** Product ids, most recently sold first. Breaks ties in the search ranking. */
  const [recentIds, setRecentIds] = React.useState<string[]>([]);
  /** Which result Enter will add. Back to the top whenever the query changes. */
  const [activeIndex, setActiveIndex] = React.useState(0);
  /** Set after adding a line; the effect below moves the cursor to its quantity. */
  const [focusQtyKey, setFocusQtyKey] = React.useState<string | null>(null);
  /** Keystroke timing, to tell a barcode scanner from a person typing. */
  const lastKeyAt = React.useRef(0);
  const burstRef = React.useRef(false);

  /*
   * Which half of the sale a phone is showing.
   *
   * Most of the shops this is for sell from a phone, not a counter PC. The two
   * halves cannot sit side by side on a 360px screen, and stacking them buries
   * the total and the Complete button under forty product cards. Below `lg`
   * they are panes, with the total and the next action pinned under the thumb.
   */
  const [mobilePane, setMobilePane] = React.useState<'products' | 'cart'>('products');

  const customer = customers.find((c) => c.id === customerId) ?? null;

  /*
   * Picking a registered customer fills the number in — they are in the book
   * precisely so nobody has to type their details twice. Switching back to a
   * walk-in leaves whatever is in the box alone: the cashier may have typed a
   * number for the person actually standing there.
   */
  const customerPhone = customer?.phone ?? null;
  React.useEffect(() => {
    if (customerPhone) setInvoicePhone(customerPhone);
  }, [customerPhone]);

  /*
   * Is this number already in the shop's book?
   *
   * Compared in the form WhatsApp uses, not as typed: the same person is
   * `01732120360` at one counter and `+8801732120360` at another, and matching
   * the strings would offer to save a customer the shop already has. The book
   * is unique on the number, so that offer would end in a refusal from the
   * database rather than a second entry — but the shopkeeper should never see
   * the offer in the first place.
   */
  const typedPhone = invoicePhone.trim();
  const knownCustomer = React.useMemo(() => {
    const typed = toWhatsappNumber(typedPhone);
    if (!typed) return null;
    return customers.find((c) => c.phone && toWhatsappNumber(c.phone) === typed) ?? null;
  }, [typedPhone, customers]);

  /** A tick is only worth offering when there is a new number to keep. */
  const canMarkRegular = Boolean(typedPhone) && !knownCustomer && !customer;

  React.useEffect(() => {
    if (!canMarkRegular) setMarkRegular(false);
  }, [canMarkRegular]);

  /*
   * Focus the quantity box of the line just added, after React has put it on
   * screen. A ref callback cannot do this: the row does not exist yet at the
   * moment the key is pressed.
   */
  React.useEffect(() => {
    if (!focusQtyKey) return;
    const el = qtyRefs.current[focusQtyKey];
    if (el) {
      el.focus();
      el.select();
    }
    setFocusQtyKey(null);
  }, [focusQtyKey]);

  /* ------------------------------------------------------------ searching */

  const searchable = React.useMemo(() => {
    if (isRestaurant) {
      return menu.map((m) => ({
        id: m.product_id,
        name: m.name,
        nameBn: m.name_bn,
        secondary: m.category_name ?? '',
        price: Number(m.price ?? 0),
        qty: Number(m.max_servings ?? 0),
        unit: t.restaurant.servings,
        isMenuItem: true,
        orderable: Boolean(m.is_orderable),
        limiting: m.limiting_ingredient,
        location: null as string | null,
        expDate: null as string | null,
        sku: '',
      }));
    }

    return products.map((p) => ({
      id: p.product_id,
      name: p.name,
      nameBn: p.name_bn,
      secondary: [p.generic_name, p.brand, p.pack_size].filter(Boolean).join(' · '),
      price: Number(p.default_sell_price ?? 0),
      qty: Number(p.qty_sellable ?? 0),
      unit: p.unit_code,
      isMenuItem: false,
      orderable: Number(p.qty_sellable ?? 0) > 0,
      limiting: null as string | null,
      location: p.pick_location,
      expDate: p.nearest_exp_date,
      sku: p.sku,
    }));
  }, [isRestaurant, menu, products, t.restaurant.servings]);

  /*
   * Ranked, not merely filtered.
   *
   * At a counter the first result has to be the right one, because the fast
   * path is "type three letters, press Enter". Plain `includes` put anything
   * containing the letters in arbitrary order, so "napa" could offer a shampoo
   * before Napa and Enter would add the wrong medicine.
   *
   * Order: exact name, then name starting with what was typed, then generic or
   * brand starting with it, then anything containing it. Within the same tier,
   * something sold recently wins — a shop sells the same forty things all day.
   */
  const results = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...searchable]
        .sort((a, b) => (recentIds.indexOf(a.id) + 1 || 99) - (recentIds.indexOf(b.id) + 1 || 99))
        .slice(0, 40);
    }

    const scored: { item: (typeof searchable)[number]; score: number }[] = [];

    for (const item of searchable) {
      const name = String(item.name ?? '').toLowerCase();
      const other = [item.nameBn, item.secondary, item.sku]
        .filter(Boolean)
        .map((f) => String(f).toLowerCase());

      let score = -1;
      if (name === q) score = 0;
      else if (name.startsWith(q)) score = 1;
      else if (other.some((f) => f === q)) score = 2;
      else if (other.some((f) => f.startsWith(q))) score = 3;
      else if (name.includes(q)) score = 4;
      else if (other.some((f) => f.includes(q))) score = 5;

      if (score < 0) continue;

      // A scanned barcode or exact SKU should win outright, whatever else matches.
      if (item.sku && String(item.sku).toLowerCase() === q) score = -1;

      const recent = recentIds.indexOf(item.id);
      scored.push({ item, score: score * 100 + (recent >= 0 ? recent : 50) });
    }

    return scored
      .sort((a, b) => a.score - b.score)
      .slice(0, 40)
      .map((s) => s.item);
  }, [query, searchable, recentIds]);

  const filteredCustomers = React.useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers.slice(0, 50);
    return customers
      .filter((c) =>
        [c.name, c.name_bn, c.phone].filter(Boolean).some((f) =>
          String(f).toLowerCase().includes(q),
        ),
      )
      .slice(0, 50);
  }, [customerQuery, customers]);

  /* --------------------------------------------------------------- cart */

  /**
   * @param focusQty move the cursor to the new line's quantity box. True for a
   *   typed Enter (the next thing wanted is a number) and false for a barcode
   *   scan or a tap, where the next thing is another product.
   */
  function addToCart(item: (typeof searchable)[number], focusQty = false) {
    if (!item.orderable) {
      toast.warn(
        isRestaurant ? t.pos.unavailableDish : t.pos.outOfStockItem,
        item.limiting ? `${t.restaurant.limitingIngredient}: ${item.limiting}` : undefined,
      );
      return;
    }

    // The key is decided here rather than inside the updater so the effect
    // above knows which quantity box to focus.
    const alreadyThere = cart.find((l) => l.productId === item.id);
    const key = alreadyThere?.key ?? `${item.id}-${Date.now()}`;

    setCart((prev) => {
      const existing = prev.find((l) => l.productId === item.id);
      if (existing) {
        const nextQty = existing.qty + 1;
        if (existing.maxQty !== null && nextQty > existing.maxQty) {
          toast.warn(t.errors.outOfStock, `${t.pos.inStock}: ${n(existing.maxQty)}`);
          return prev;
        }
        return prev.map((l) => (l.productId === item.id ? { ...l, qty: nextQty } : l));
      }

      return [
        ...prev,
        {
          key,
          productId: item.id,
          name: locale === 'bn' && item.nameBn ? item.nameBn : item.name,
          unit: item.unit,
          qty: 1,
          unitPrice: item.price,
          maxQty: item.qty,
          isMenuItem: item.isMenuItem,
          expDate: item.expDate,
          location: item.location,
        },
      ];
    });

    // A shop sells the same forty things all day; what was just sold should be
    // the easiest thing to find next.
    setRecentIds((prev) => [item.id, ...prev.filter((id) => id !== item.id)].slice(0, 40));

    setQuery('');
    setActiveIndex(0);
    burstRef.current = false;

    if (focusQty) setFocusQtyKey(key);
    else searchRef.current?.focus();
  }

  /*
   * Typing, with a barcode scanner allowed for.
   *
   * A scanner is a keyboard that types impossibly fast and usually — but not
   * always — sends Enter. Where it does, Enter adds the exact-barcode match,
   * which already ranks first. Where it does not, a burst of keystrokes that
   * exactly matches a barcode is added here, so a scan never silently sits in
   * the search box waiting for a human to notice.
   */
  function onQueryChange(value: string) {
    const now = Date.now();
    const gap = now - lastKeyAt.current;
    lastKeyAt.current = now;
    burstRef.current = value.length > query.length && gap < 35 && value.length >= 4;

    if (burstRef.current) {
      const code = value.trim().toLowerCase();
      const scanned = searchable.find((it) => it.sku && String(it.sku).toLowerCase() === code);
      if (scanned) {
        addToCart(scanned);
        return;
      }
    }

    setQuery(value);
    setActiveIndex(0);
  }

  function onSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const pick = results[activeIndex] ?? results[0];
      // After a scan the next event is another scan, so stay in the search box.
      if (pick) addToCart(pick, !burstRef.current);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setQuery('');
      setActiveIndex(0);
    }
  }

  function setQty(key: string, qty: number) {
    setCart((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const capped = l.maxQty !== null ? Math.min(qty, l.maxQty) : qty;
        return { ...l, qty: Math.max(0.001, capped) };
      }),
    );
  }

  function removeLine(key: string) {
    setCart((prev) => prev.filter((l) => l.key !== key));
  }

  function resetSale() {
    setCart([]);
    setCustomerId(null);
    setDiscount(0);
    setPaidInput('');
    setMethod('cash');
    setQuery('');
    setInvoicePhone('');
    setMarkRegular(false);
    // The next cart is a different sale and must not reuse this one's
    // reference, or the database would treat it as a replay and return this
    // receipt instead of recording it.
    clientRef.current = null;
  }

  /* ------------------------------------------------------------- totals */

  const subtotal = round2(cart.reduce((sum, l) => sum + l.qty * l.unitPrice, 0));
  const total = round2(Math.max(subtotal - discount, 0));
  const paid = paidInput === '' ? total : Math.max(Number(paidInput) || 0, 0);
  const due = round2(Math.max(total - paid, 0));
  const change = round2(Math.max(paid - total, 0));
  const isCredit = due > 0;

  /*
   * Nothing in the cart and nothing to pay for means the thumb bar is only
   * covering products, so it stays away until there is a sale to finish.
   */
  const showThumbBar = cart.length > 0 || mobilePane === 'cart';

  const creditBlocked = isCredit && !customer;
  const overLimit =
    isCredit &&
    customer &&
    Number(customer.credit_limit) > 0 &&
    Number(customer.baki_balance) + due > Number(customer.credit_limit);
  const creditDisabled = isCredit && customer && !customer.allow_credit;

  /* ------------------------------------------------- sending the receipt */

  /**
   * Writes the receipt out as the WhatsApp message it will become.
   *
   * Composing and sending are separate on purpose. The automatic attempt the
   * moment a sale finishes has to go through `window.open`, and a browser may
   * refuse that once an `await` has broken the chain back to the keypress —
   * so the receipt dialog renders the same text as an ordinary link instead,
   * which blockers leave alone. Both need the message; only one of them opens
   * a window.
   *
   * Nothing is sent until the shopkeeper presses send inside WhatsApp, which
   * is the right place for that decision to be made.
   */
  function whatsappMessageFor(data: ReceiptData): string {

    /*
     * A held sale gets no link. Its row does not exist on the server yet, so
     * the page would be a 404 in the customer's hand — and the full text is
     * then the only receipt there is, which is why the message keeps every
     * line for a held sale however long the cart was.
     */
    const link = data.invoice_no
      ? receiptUrl(window.location.origin, data.id)
      : null;

    const text = invoiceMessage({
      shopName: shop.name,
      invoiceNo: data.invoice_no,
      soldAt: new Date(data.sold_at).toLocaleString(dateLocale(locale), {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      lines: data.items.map((item) => ({
        name: item.product_name,
        qty: `${n(Number(item.qty))} ${item.unit_code}`,
        lineTotal: money(Number(item.line_total)),
      })),
      total: money(Number(data.total)),
      paid: money(Number(data.paid_amount)),
      due: money(Number(data.due_amount)),
      hasDue: Number(data.due_amount) > 0,
      link,
      shopWhatsapp: settings.whatsappNumber || null,
      labels: {
        title: t.pos.invoiceMessageTitle,
        invoiceNo: t.pos.invoiceNo,
        date: t.common.date,
        total: t.common.total,
        paid: t.baki.joma,
        due: t.pos.remainingDue,
        itemCount: t.pos.itemsInCart.replace('{n}', n(data.items.length)),
        viewReceipt: t.pos.viewReceipt,
        shopWhatsapp: t.pos.shopWhatsapp,
      },
    });

    return text;
  }

  /**
   * The automatic attempt, straight after the sale.
   *
   * It is allowed to fail. When the browser says no, the receipt dialog is
   * already open behind it with the same message as a link the shopkeeper can
   * tap, so the answer to a blocked pop-up is one tap away rather than a
   * dead end — which is exactly what this used to be, because the `null` the
   * browser returned was thrown away and nobody was told anything.
   */
  function tryOpenWhatsapp(data: ReceiptData, phone: string) {
    const number = toWhatsappNumber(phone);
    if (!number) return;

    const opened = window.open(whatsappUrl(number, whatsappMessageFor(data)), '_blank');
    setWhatsappBlocked(opened === null);
  }

  /* ------------------------------------------------- the regular customer */

  /**
   * Put a ticked number in the shop's book, under the name just given.
   *
   * A name and a number, and nothing else. The shopkeeper asked for a regular
   * customer, not a profile: no address, no email, no credit limit. Everything
   * else takes the shop's own defaults, so the entry is indistinguishable from
   * one added on the Customers screen — a customer created here should not
   * behave differently from a customer created there.
   */
  async function saveRegular() {
    const phone = nameOwedFor;
    const name = regularName.trim();
    if (!phone || name.length < 2) return;

    setSavingRegular(true);

    // No line: keep it on the device and let the sync write it, the same way a
    // sale waits. A name asked for and then dropped is worse than not asking.
    if (!online) {
      await queueRegular({
        id: regularKey(tenantId, phone),
        tenantId,
        phone,
        name,
        createdAt: new Date().toISOString(),
        attempts: 0,
      });
      setSavingRegular(false);
      setNameOwedFor(null);
      setRegularName('');
      toast.success(t.pos.regularSaved, t.offline.sendsWhenOnline);
      return;
    }

    const { error } = await createClient()
      .from('customers')
      .insert({ name, phone } as never);

    setSavingRegular(false);

    if (error) {
      toast.error(t.errors.generic, error.message);
      return;
    }

    setNameOwedFor(null);
    setRegularName('');
    toast.success(t.pos.regularSaved, name);
    // The till was handed its customers by the server. Without this the number
    // just saved would still look new on the very next sale.
    router.refresh();
  }

  /* ------------------------------------------------------------ checkout */

  async function completeSale() {
    if (cart.length === 0) return;

    if (creditBlocked) {
      toast.error(t.pos.registeredCustomer, t.errors.creditBlocked);
      setCustomerPickerOpen(true);
      return;
    }

    setSubmitting(true);

    const reference = saleReference();
    const soldAt = new Date().toISOString();
    /** Empty for an anonymous sale, which stays perfectly normal here. */
    const sendTo = invoicePhone.trim() || customer?.phone || '';
    /*
     * The name is asked for after the sale is recorded, never before: a
     * customer standing at the counter should not be kept waiting on a form
     * field, and a sale that fails must not have put anyone in the book.
     */
    const keepAsRegular = markRegular && canMarkRegular && Boolean(sendTo);

    const payload = {
      client_ref: reference,
      customer_id: customerId ?? '',
      customer_name: customer?.name ?? '',
      // Stored as a snapshot on the sale, not as a new customer record. A
      // phone number given so a receipt can be sent is not consent to be put
      // in the shop's address book.
      customer_phone: sendTo,
      sale_type: isCredit ? 'credit' : 'cash',
      channel: isRestaurant ? 'restaurant' : 'pos',
      discount,
      paid_amount: Math.min(paid, total),
      payment_method: isCredit && paid === 0 ? 'credit' : method,
      sold_at: soldAt,
      items: cart.map((l) => ({
        product_id: l.productId,
        qty: l.qty,
        unit_price: l.unitPrice,
      })),
    };

    /** Hold the sale on the device and hand over a receipt marked as held. */
    async function hold() {
      await queueSale({
        id: reference,
        tenantId,
        payload,
        summary: {
          total,
          itemCount: cart.length,
          customerName: customer?.name ?? null,
        },
        createdAt: soldAt,
        attempts: 0,
        status: 'pending',
      });
      await refreshQueue();

      const held = localReceipt(soldAt);
      setHeldOnDevice(true);
      setReceiptPhone(sendTo);
      setReceipt(held);
      // WhatsApp itself queues an unsent message, so a receipt can still be
      // handed over on a dead line — it leaves when the phone has signal.
      if (sendTo) tryOpenWhatsapp(held, sendTo);
      if (keepAsRegular) setNameOwedFor(sendTo);
      toast.success(t.offline.savedOnDevice, t.offline.sellingWorks);
      resetSale();
    }

    /*
     * The receipt for a held sale, built from the cart.
     *
     * There is no invoice number: the shop's books assign those, and inventing
     * one here would put a number on a customer's hand that will never appear
     * in the shop's records. The receipt says what it is instead.
     */
    function localReceipt(at: string): ReceiptData {
      return {
        id: reference,
        invoice_no: '',
        subtotal,
        discount,
        tax: 0,
        total,
        paid_amount: Math.min(paid, total),
        due_amount: due,
        sale_type: isCredit ? 'credit' : 'cash',
        payment_method: isCredit && paid === 0 ? 'credit' : method,
        sold_at: at,
        items: cart.map((l) => ({
          product_name: l.name,
          batch_no: null,
          exp_date: l.expDate,
          location: l.location,
          unit_code: l.unit,
          qty: l.qty,
          unit_price: l.unitPrice,
          discount: 0,
          line_total: round2(l.qty * l.unitPrice),
        })),
      };
    }

    // No line at all: do not even try. A doomed request costs the customer in
    // front of the counter ten seconds of waiting for a timeout.
    if (!online) {
      await hold();
      setSubmitting(false);
      return;
    }

    const { data, error } = await createClient().rpc('create_sale', {
      p_payload: payload,
    });

    setSubmitting(false);

    if (error) {
      // The browser said it was online and the request still never landed —
      // flaky shop wifi, a dead uplink behind a live router. The sale is real;
      // hold it rather than telling the cashier it failed.
      if (isUnreachable(error)) {
        await hold();
        return;
      }

      // The shop refused it, or something we cannot explain. Say so, and leave
      // the cart alone: pressing Complete again reuses this sale's reference,
      // so a retry can never become a second sale.
      const key = mapDbError(error.message) as keyof typeof t.errors;
      toast.error(t.errors[key] ?? t.errors.generic, error.message);
      return;
    }

    const sale = data as unknown as ReceiptData;
    setHeldOnDevice(false);
    setReceiptPhone(sendTo);
    setReceipt(sale);
    if (sendTo) tryOpenWhatsapp(sale, sendTo);
    if (keepAsRegular) setNameOwedFor(sendTo);
    toast.success(t.pos.saleComplete, `${t.pos.invoiceNo} ${sale.invoice_no}`);
    resetSale();
  }

  /* ------------------------------------------------------------ shortcuts */

  /*
   * The window listener is registered once and reads the latest sale through a
   * ref. Depending on the sale state instead would re-bind on every keystroke,
   * and omitting the dependencies would complete the sale as it stood when the
   * page loaded — an empty cart, or worse, yesterday's prices.
   *
   * Completing is F9 (or Ctrl/Cmd+Enter), never plain Enter: Enter belongs to
   * adding a line, and a stray one must not be able to take money.
   */
  const completeRef = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    completeRef.current = () => {
      if (submitting || cart.length === 0 || creditDisabled || overLimit) return;
      void completeSale();
    };
  });

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // While the customer picker or the receipt is open, those own the
      // keyboard. Pulling focus out of a modal fights its focus trap, and
      // F9 must not take money from behind a dialog the cashier is reading.
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        paidRef.current?.focus();
        paidRef.current?.select();
        return;
      }
      if (e.key === 'F9' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        completeRef.current();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* --------------------------------------------------------------- view */

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.pos.title}
        description={
          settings.fefoStrict ? t.pos.fefoStrictNotice : isRestaurant ? undefined : t.pos.fefoNotice
        }
      />

      {/*
        The line dropped while the cashier was standing here. Said once, at the
        top, in the words that matter: you can keep selling. Without this the
        only clue is a small grey badge in the header, and a cashier who thinks
        the till is broken stops taking money.
      */}
      {!online ? (
        <InlineNotice tone="warn" icon={CloudOff} title={t.offline.offline}>
          {t.offline.sellingWorks}
        </InlineNotice>
      ) : null}

      {/* Pane switcher — phones and small tablets only. */}
      <div className="flex gap-1 rounded-xl border border-border bg-muted/40 p-1 lg:hidden">
        {(['products', 'cart'] as const).map((pane) => (
          <button
            key={pane}
            type="button"
            onClick={() => setMobilePane(pane)}
            aria-pressed={mobilePane === pane}
            className={cn(
              'flex h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-medium',
              'transition-colors',
              mobilePane === pane
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground',
            )}
          >
            {pane === 'products' ? (
              <>
                <Search className="size-4" aria-hidden />
                {t.pos.paneProducts}
              </>
            ) : (
              <>
                <ShoppingCart className="size-4" aria-hidden />
                {t.pos.paneCart}
                {cart.length > 0 ? (
                  <Badge variant="default" size="sm">
                    {n(cart.length)}
                  </Badge>
                ) : null}
              </>
            )}
          </button>
        ))}
      </div>

      {/* pb-24 keeps the last row clear of the fixed action bar below. */}
      <div
        className={cn(
          'grid gap-4 lg:grid-cols-[1fr_380px] lg:pb-0',
          showThumbBar && 'pb-24',
        )}
      >
        {/* ------------------- Product search ------------------- */}
        <div className={cn('space-y-3', mobilePane === 'cart' && 'hidden lg:block')}>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t.pos.stepPick}
          </p>
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder={t.pos.searchProducts}
              className="h-12 ps-9 pe-9 text-base"
              autoFocus
              autoComplete="off"
              aria-label={t.pos.searchProducts}
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={t.common.close}
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>

          {/* The shortcuts, where they are needed, rather than in a manual
              nobody at a counter will read. Hidden on phones: there are no
              function keys there, and the space is worth two product rows. */}
          <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium">
                ⏎
              </kbd>
              {t.pos.keysAdd}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium">
                F2
              </kbd>
              {t.pos.keysSearch}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium">
                F4
              </kbd>
              {t.pos.keysAmount}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium">
                F9
              </kbd>
              {t.pos.keysDone}
            </span>
          </div>

          {results.length === 0 ? (
            <EmptyState title={t.common.noResults} icon={Search} />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {results.map((item, idx) => {
                const bucket = expiryBucket(item.expDate);
                const expStyles = EXPIRY_STYLES[bucket];
                const disabled = !item.orderable;
                const active = idx === activeIndex;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addToCart(item)}
                    disabled={disabled}
                    className={cn(
                      'flex flex-col items-start gap-1.5 rounded-xl border bg-card p-3 text-start',
                      'shadow-card transition-all hover:shadow-card-hover',
                      disabled
                        ? 'cursor-not-allowed opacity-60'
                        : 'hover:border-primary/50 active:scale-[0.99]',
                      !disabled && bucket === 'expired' && 'border-danger-border',
                      // The one Enter will add, so the keyboard path is never a
                      // guess about which product is about to be sold.
                      active && !disabled && 'border-primary ring-2 ring-primary/40',
                    )}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className="line-clamp-2 text-sm font-medium leading-tight">
                        {locale === 'bn' && item.nameBn ? item.nameBn : item.name}
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular text-primary">
                        {money(item.price)}
                      </span>
                    </div>

                    {active && !disabled ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                        <kbd className="font-sans">⏎</kbd>
                        {t.pos.topMatch}
                      </span>
                    ) : null}

                    {item.secondary ? (
                      <span className="line-clamp-1 text-xs text-muted-foreground">
                        {item.secondary}
                      </span>
                    ) : null}

                    <div className="flex w-full flex-wrap items-center gap-1.5">
                      {disabled ? (
                        <Badge variant="danger" size="sm">
                          <Ban className="size-3" />
                          {isRestaurant ? t.restaurant.notOrderable : t.pos.outOfStockItem}
                        </Badge>
                      ) : (
                        <Badge variant={item.qty <= 5 ? 'warn' : 'ok'} size="sm">
                          {n(item.qty)} {item.unit}
                        </Badge>
                      )}

                      {item.expDate && bucket !== 'ok' ? (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-medium',
                            expStyles.badge,
                          )}
                        >
                          <span className={cn('size-1.5 rounded-full', expStyles.dot)} />
                          {bucket === 'expired' ? t.pos.expiredItem : t.pos.expiringItem}
                        </span>
                      ) : null}

                      {settings.showLocation && item.location ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <MapPin className="size-3" aria-hidden />
                          {item.location}
                        </span>
                      ) : null}

                      {isRestaurant && disabled && item.limiting ? (
                        <span className="text-[11px] text-danger-fg">
                          {t.restaurant.limitingIngredient}: {item.limiting}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ------------------- Cart ------------------- */}
        <Card
          className={cn(
            'flex h-fit flex-col lg:sticky lg:top-[4.5rem]',
            mobilePane === 'products' && 'hidden lg:flex',
          )}
        >
          <CardContent className="space-y-3 p-4">
            {/* Numbered steps: a cashier who has never used a POS should be
                able to work top to bottom without being told what to do. */}
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t.pos.stepCustomer}
            </p>

            {/* Customer */}
            <div className="flex items-center gap-2">
              <Button
                variant={customerId ? 'outline' : 'default'}
                size="sm"
                className="h-11 flex-1 justify-start sm:h-8"
                onClick={() => setCustomerId(null)}
              >
                <UserRound className="size-4" />
                {t.pos.guestMode}
              </Button>
              <Button
                variant={customerId ? 'default' : 'outline'}
                size="sm"
                className="h-11 flex-1 justify-start sm:h-8"
                onClick={() => setCustomerPickerOpen(true)}
              >
                <UserPlus className="size-4" />
                <span className="truncate">
                  {customer
                    ? locale === 'bn' && customer.name_bn
                      ? customer.name_bn
                      : customer.name
                    : t.pos.registeredCustomer}
                </span>
              </Button>
            </div>

            {customer ? (
              <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t.baki.bakiLabel}</span>
                  <span className="font-semibold tabular">{money(Number(customer.baki_balance))}</span>
                </div>
                <div className="mt-0.5 flex justify-between">
                  <span className="text-muted-foreground">{t.baki.creditLimit}</span>
                  <span className="tabular">
                    {Number(customer.credit_limit) > 0
                      ? money(Number(customer.credit_limit))
                      : t.baki.noLimit}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{t.pos.guestModeHelp}</p>
            )}

            {/* Where the receipt goes. Optional, for both kinds of buyer. */}
            <Field label={t.pos.invoicePhone} help={t.pos.invoicePhoneHelp}>
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="off"
                dir="ltr"
                placeholder="01XXXXXXXXX"
                value={invoicePhone}
                onChange={(e) => setInvoicePhone(e.target.value)}
              />
            </Field>

            {/*
              Which account the message will go from.
              
              Shown only once a number is typed, because that is the moment it
              matters and a line that is always there is a line nobody reads.
              The till cannot tell which WhatsApp is signed in on the device —
              no web page can — so this is the shop's own answer, there to be
              checked against the phone in the cashier's hand.
            */}
            {typedPhone ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Send className="mt-0.5 size-3.5 shrink-0" />
                {settings.whatsappNumber
                  ? t.pos.sendsFrom.replace('{number}', settings.whatsappNumber)
                  : t.pos.sendsFromUnset}
              </p>
            ) : null}

            {/*
              The tick is only shown when it can do something: a number has
              been typed, and it is not one the shop already keeps. Showing it
              greyed out the rest of the time would be one more thing on a
              screen a cashier works through under a queue.
            */}
            {canMarkRegular ? (
              <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                <Checkbox
                  className="mt-0.5"
                  checked={markRegular}
                  onCheckedChange={(v) => setMarkRegular(v === true)}
                />
                <span>
                  <span className="font-medium">{t.pos.regularCustomer}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t.pos.regularCustomerHelp}
                  </span>
                </span>
              </label>
            ) : knownCustomer ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <UserCheck className="size-3.5 shrink-0" />
                {t.pos.alreadyRegular.replace('{name}', knownCustomer.name)}
              </p>
            ) : null}

            <Separator />

            {/* Lines */}
            {cart.length === 0 ? (
              <div className="py-6 text-center">
                <ShoppingCart className="mx-auto size-8 text-muted-foreground/50" aria-hidden />
                <p className="mt-2 text-sm font-medium">{t.pos.emptyCart}</p>
                <p className="mx-auto mt-1 max-w-56 text-xs text-muted-foreground">
                  {t.pos.emptyHelp}
                </p>
              </div>
            ) : (
              <ul className="max-h-[38vh] space-y-2 overflow-y-auto pe-1">
                {cart.map((line) => (
                  <li key={line.key} className="rounded-lg border border-border p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 text-sm font-medium">{line.name}</span>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        className="shrink-0 text-muted-foreground transition-colors hover:text-danger"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {/* Fingers, not a mouse pointer: full size on a phone,
                            compact once there is a pointing device. */}
                        <Button
                          variant="outline"
                          size="icon-sm"
                          className="size-11 sm:size-8"
                          onClick={() => setQty(line.key, line.qty - 1)}
                          aria-label="-"
                        >
                          <Minus className="size-4 sm:size-3.5" />
                        </Button>
                        <Input
                          ref={(el) => {
                            qtyRefs.current[line.key] = el;
                          }}
                          type="number"
                          inputMode="decimal"
                          value={line.qty}
                          onChange={(e) => setQty(line.key, Number(e.target.value) || 0)}
                          onFocus={(e) => e.currentTarget.select()}
                          onKeyDown={(e) => {
                            // Quantity typed, hands stay on the keyboard: Enter
                            // goes straight back to searching for the next item.
                            if (e.key === 'Enter' || e.key === 'Escape') {
                              e.preventDefault();
                              searchRef.current?.focus();
                            }
                          }}
                          className="h-11 w-16 text-center text-base tabular sm:h-9 sm:text-sm"
                          aria-label={t.common.quantity}
                        />
                        <Button
                          variant="outline"
                          size="icon-sm"
                          className="size-11 sm:size-8"
                          onClick={() => setQty(line.key, line.qty + 1)}
                          aria-label="+"
                        >
                          <Plus className="size-4 sm:size-3.5" />
                        </Button>
                        <span className="ms-1 text-xs text-muted-foreground">{line.unit}</span>
                      </div>
                      <span className="text-sm font-semibold tabular">
                        {money(round2(line.qty * line.unitPrice))}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <Separator />

            {/* Totals */}
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t.common.subtotal}</dt>
                <dd className="tabular">{money(subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">{t.common.discount}</dt>
                <dd>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={discount || ''}
                    onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                    className="h-8 w-24 text-end text-sm tabular"
                    placeholder="0"
                    aria-label={t.common.discount}
                  />
                </dd>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                <dt>{t.common.total}</dt>
                <dd className="tabular">{money(total)}</dd>
              </div>
            </dl>

            {/* Payment */}
            <p className="pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t.pos.stepPay}
            </p>

            <div className="space-y-2">
              <Label>{t.pos.paymentMethod}</Label>
              <div className="grid grid-cols-3 gap-1.5">
                {PAYMENT_METHODS.map((m) => (
                  <Button
                    key={m}
                    type="button"
                    variant={method === m ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setMethod(m)}
                    className="h-11 text-xs sm:h-8"
                  >
                    {t.pos[m]}
                  </Button>
                ))}
              </div>
            </div>

            {/* The two things a shopkeeper actually does, as full-width labelled
                buttons rather than an "Exact" button and a bare card icon.
                Typing an amount is still there for a part payment, but it is no
                longer the only obvious path. */}
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={due === 0 && total > 0 ? 'default' : 'outline'}
                className="h-11"
                onClick={() => setPaidInput(String(total))}
              >
                {t.pos.payFull}
              </Button>
              <Button
                type="button"
                variant={paidInput === '0' ? 'default' : 'outline'}
                className="h-11"
                disabled={!settings.bakiEnabled || !customerId}
                title={!customerId ? t.pos.onBakiNeedsCustomer : undefined}
                onClick={() => setPaidInput('0')}
              >
                {t.pos.payNothing}
              </Button>
            </div>

            <Field label={t.pos.payingNow} htmlFor="paid">
              <Input
                ref={paidRef}
                id="paid"
                type="number"
                inputMode="decimal"
                min={0}
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    searchRef.current?.focus();
                  }
                }}
                placeholder={String(total)}
                className="h-11 text-end text-base tabular"
                dir="ltr"
              />
            </Field>

            {!customerId && settings.bakiEnabled ? (
              <p className="text-xs text-muted-foreground">{t.pos.onBakiNeedsCustomer}</p>
            ) : null}

            {change > 0 ? (
              <div className="flex justify-between rounded-lg bg-ok-soft px-3 py-2 text-sm font-medium text-ok-fg">
                <span>{t.pos.giveBack}</span>
                <span className="tabular">{money(change)}</span>
              </div>
            ) : null}

            {due > 0 ? (
              <div className="flex justify-between rounded-lg bg-warn-soft px-3 py-2 text-sm font-medium text-warn-fg">
                <span>{t.pos.willOwe}</span>
                <span className="tabular">{money(due)}</span>
              </div>
            ) : null}

            {creditBlocked ? (
              <InlineNotice tone="warn" icon={AlertTriangle}>
                {t.errors.creditBlocked === '' ? null : t.pos.registeredCustomer}
              </InlineNotice>
            ) : null}
            {creditDisabled ? (
              <InlineNotice tone="danger">{t.pos.creditBlocked}</InlineNotice>
            ) : null}
            {overLimit ? (
              <InlineNotice tone="danger">{t.pos.creditLimitWarning}</InlineNotice>
            ) : null}

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="h-12 flex-1 lg:h-10 lg:flex-none"
                onClick={resetSale}
                disabled={cart.length === 0 || submitting}
              >
                {t.pos.clearCart}
              </Button>
              {/* On a phone the thumb bar already carries this, and two
                  Complete buttons a thumb apart is a question, not a help. */}
              <Button
                size="lg"
                className="hidden flex-1 lg:flex"
                onClick={completeSale}
                loading={submitting}
                disabled={cart.length === 0 || Boolean(creditDisabled) || Boolean(overLimit)}
              >
                {!submitting ? <Check className="size-4" /> : null}
                {submitting ? t.pos.completing : t.pos.completeSale}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/*
        The thumb bar.

        On a phone the running total and the single next action are always
        visible, whichever pane is open, so a cashier never hunts for the
        button that takes the money. z-30 keeps it under Radix's dialog
        overlay, and it is hidden when printing a receipt.
      */}
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-3 py-2.5',
          'backdrop-blur print:hidden lg:hidden',
          !showThumbBar && 'hidden',
        )}
      >
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 shrink-0">
            <p className="text-[11px] leading-none text-muted-foreground">{t.common.total}</p>
            <p className="truncate text-lg font-semibold leading-tight tabular">{money(total)}</p>
          </div>

          {mobilePane === 'products' ? (
            <Button className="h-12 flex-1" onClick={() => setMobilePane('cart')}>
              <ShoppingCart className="size-4" />
              {t.pos.paneCart}
              {/* A count badge rather than "1 items": six languages pluralise
                  differently and none of them do it the way English does. */}
              <span className="rounded-full bg-primary-foreground/20 px-1.5 py-0.5 text-xs tabular">
                {n(cart.length)}
              </span>
            </Button>
          ) : (
            <Button
              className="h-12 flex-1"
              onClick={completeSale}
              loading={submitting}
              disabled={cart.length === 0 || Boolean(creditDisabled) || Boolean(overLimit)}
            >
              {!submitting ? <Check className="size-4" /> : null}
              {submitting ? t.pos.completing : t.pos.completeSale}
            </Button>
          )}
        </div>
      </div>

      {/* ------------------- The name of a regular ------------------- */}
      {/*
        Opens only once the receipt is out of the way. The sale is already
        recorded by then, so this asks for nothing the shop needs to complete
        it — and two dialogs stacked over a counter is one too many.

        Closing it without a name is a perfectly good answer: the sale stands,
        the receipt went, and the number simply is not kept.
      */}
      <Dialog
        open={!receipt && Boolean(nameOwedFor)}
        onOpenChange={(open) => {
          if (open) return;
          setNameOwedFor(null);
          setRegularName('');
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{t.pos.regularNameTitle}</DialogTitle>
            <DialogDescription>
              {t.pos.regularNameHelp.replace('{phone}', nameOwedFor ?? '')}
            </DialogDescription>
          </DialogHeader>

          <Field label={t.customers.customerName}>
            <Input
              autoFocus
              value={regularName}
              onChange={(e) => setRegularName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void saveRegular();
                }
              }}
            />
          </Field>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setNameOwedFor(null);
                setRegularName('');
              }}
            >
              {t.common.skip}
            </Button>
            <Button
              onClick={() => void saveRegular()}
              disabled={savingRegular || regularName.trim().length < 2}
            >
              <Check className="size-4" />
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------- Customer picker ------------------- */}
      <Dialog open={customerPickerOpen} onOpenChange={setCustomerPickerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.pos.selectCustomer}</DialogTitle>
            <DialogDescription>{t.customers.title}</DialogDescription>
          </DialogHeader>

          <Input
            value={customerQuery}
            onChange={(e) => setCustomerQuery(e.target.value)}
            placeholder={t.common.search}
            autoFocus
          />

          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {filteredCustomers.length === 0 ? (
              <li className="py-6 text-center text-sm text-muted-foreground">
                {t.customers.noCustomers}
              </li>
            ) : (
              filteredCustomers.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerId(c.id);
                      setCustomerPickerOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-transparent px-3 py-2 text-start transition-colors hover:border-border hover:bg-accent"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {locale === 'bn' && c.name_bn ? c.name_bn : c.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {c.phone ?? '—'}
                      </span>
                    </span>
                    {Number(c.baki_balance) > 0 ? (
                      <Badge variant="warn" size="sm">
                        {money(Number(c.baki_balance))}
                      </Badge>
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setCustomerId(null);
                setCustomerPickerOpen(false);
              }}
            >
              {t.pos.guestMode}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------- Receipt ------------------- */}
      <Dialog open={receipt !== null} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {heldOnDevice ? (
                <>
                  <CloudOff className="size-5 text-warn" />
                  {t.offline.savedOnDevice}
                </>
              ) : (
                <>
                  <Check className="size-5 text-ok" />
                  {t.pos.saleComplete}
                </>
              )}
            </DialogTitle>
          </DialogHeader>

          {heldOnDevice ? (
            <InlineNotice tone="warn">{t.offline.sellingWorks}</InlineNotice>
          ) : null}

          {receipt ? (
            <Receipt
              data={receipt}
              shop={shop}
              width={settings.receiptWidth}
              footer={locale === 'bn' ? settings.receiptFooterBn : settings.receiptFooterEn}
              receiptLink={receipt.invoice_no ? receiptUrl(window.location.origin, receipt.id) : null}
              heldOnDevice={heldOnDevice}
            />
          ) : null}

          {/*
            The customer's own copy, with nobody pressing send.

            A held sale has no link — its row does not exist on the server yet,
            so the page would 404 in the customer's hand. The printed receipt
            carries every line in that case, which is why it is the fallback.
          */}
          {receipt && receipt.invoice_no ? (
            <div className="flex justify-center border-t pt-4 print:hidden">
              <ReceiptQr url={receiptUrl(window.location.origin, receipt.id)} />
            </div>
          ) : null}

          {/*
            The browser refused to open WhatsApp on its own. Say so plainly:
            the shopkeeper's next move is the button below, and a receipt they
            believe was sent is worse than one they know was not.
          */}
          {whatsappBlocked && toWhatsappNumber(receiptPhone) ? (
            <InlineNotice tone="warn" title={t.pos.whatsappDidNotOpen}>
              {t.pos.whatsappDidNotOpenHelp}
            </InlineNotice>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setReceipt(null)}>
              {t.pos.newSale}
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" />
              {t.pos.printReceipt}
            </Button>
            {/*
              The primary action, when there is a number to send to. Printing
              is still there for the shops that want paper, but it is no longer
              the thing the cashier's thumb lands on.
            */}
            {receipt && toWhatsappNumber(receiptPhone) ? (
              <WhatsappAction
                number={toWhatsappNumber(receiptPhone)!}
                message={whatsappMessageFor(receipt)}
                className="w-full sm:w-auto"
              />
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
