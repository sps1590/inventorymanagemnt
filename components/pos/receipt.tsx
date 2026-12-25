'use client';

import { useI18n } from '@/lib/i18n/provider';
import { cn } from '@/lib/utils';
import { dateLocale } from '@/lib/i18n/locales';
import { ReceiptQr } from '@/components/app/receipt-qr';

export interface ReceiptData {
  id: string;
  invoice_no: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid_amount: number;
  due_amount: number;
  sale_type: string;
  payment_method: string;
  sold_at: string;
  items: Array<{
    product_name: string;
    batch_no: string | null;
    exp_date: string | null;
    location: string | null;
    unit_code: string;
    qty: number;
    unit_price: number;
    discount: number;
    line_total: number;
  }>;
}

/**
 * Printable sale receipt. Sized for 58mm / 80mm thermal paper or A4; the
 * `print-area` class in globals.css strips everything else off the page.
 */

export function Receipt({
  data,
  shop,
  width = '80mm',
  footer,
  receiptLink = null,
  heldOnDevice = false,
}: {
  data: ReceiptData;
  shop: { name: string; phone: string | null; address: string | null };
  width?: string;
  footer?: string;
  /** The public receipt page, when the sale has one. Rendered as a QR code. */
  receiptLink?: string | null;
  /**
   * The sale was made with no connection and is still on the till. It has no
   * invoice number yet, because only the shop's books issue those — printing a
   * made-up one would hand the customer a number that never appears in the
   * shop's records.
   */
  heldOnDevice?: boolean;
}) {
  const { t, locale, n, money } = useI18n();

  const when = new Date(data.sold_at).toLocaleString(dateLocale(locale), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className={cn(
        'print-area mx-auto w-full rounded-lg border border-border bg-white p-4 text-slate-900',
        width === '58mm' && 'receipt-58 max-w-[260px]',
        width === '80mm' && 'receipt-80 max-w-[340px]',
        width === 'a4' && 'max-w-full',
      )}
    >
      <header className="text-center">
        <h2 className="text-base font-bold leading-tight">{shop.name}</h2>
        {shop.address ? <p className="text-[11px] leading-snug">{shop.address}</p> : null}
        {shop.phone ? <p className="text-[11px]">{shop.phone}</p> : null}
      </header>

      <div className="my-2 border-t border-dashed border-slate-400" />

      {heldOnDevice ? (
        <p className="mb-2 border border-dashed border-slate-500 p-1.5 text-center text-[10px] font-semibold uppercase leading-snug">
          {t.offline.savedOnDevice}
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-2 text-[11px]">
        <dt className="text-slate-600">{t.pos.invoiceNo}</dt>
        <dd className="text-end font-medium tabular">
          {heldOnDevice ? '—' : data.invoice_no}
        </dd>
        <dt className="text-slate-600">{t.common.date}</dt>
        <dd className="text-end tabular">{when}</dd>
        <dt className="text-slate-600">{t.pos.paymentMethod}</dt>
        <dd className="text-end capitalize">{data.payment_method}</dd>
      </dl>

      <div className="my-2 border-t border-dashed border-slate-400" />

      <table className="w-full text-[11px]">
        <thead>
          <tr className="border-b border-slate-300 text-start">
            <th className="pb-1 font-semibold">{t.common.name}</th>
            <th className="pb-1 text-end font-semibold">{t.common.qty}</th>
            <th className="pb-1 text-end font-semibold">{t.common.price}</th>
            <th className="pb-1 text-end font-semibold">{t.common.total}</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((item, i) => (
            <tr key={i} className="align-top">
              <td className="py-1 pe-1">
                {item.product_name}
                {item.batch_no ? (
                  <span className="block text-[10px] text-slate-500">
                    {t.pos.batch}: {item.batch_no}
                    {item.exp_date ? ` · ${t.pos.expires} ${item.exp_date}` : ''}
                  </span>
                ) : null}
              </td>
              <td className="py-1 text-end tabular">
                {n(Number(item.qty))} {item.unit_code}
              </td>
              <td className="py-1 text-end tabular">{n(Number(item.unit_price))}</td>
              <td className="py-1 text-end tabular">{n(Number(item.line_total))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="my-2 border-t border-dashed border-slate-400" />

      <dl className="space-y-0.5 text-[11px]">
        <div className="flex justify-between">
          <dt>{t.common.subtotal}</dt>
          <dd className="tabular">{money(Number(data.subtotal))}</dd>
        </div>
        {Number(data.discount) > 0 ? (
          <div className="flex justify-between">
            <dt>{t.common.discount}</dt>
            <dd className="tabular">-{money(Number(data.discount))}</dd>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold">
          <dt>{t.common.total}</dt>
          <dd className="tabular">{money(Number(data.total))}</dd>
        </div>
        <div className="flex justify-between">
          <dt>{t.baki.joma}</dt>
          <dd className="tabular">{money(Number(data.paid_amount))}</dd>
        </div>
        {Number(data.due_amount) > 0 ? (
          <div className="flex justify-between font-semibold">
            <dt>{t.baki.bakiLabel}</dt>
            <dd className="tabular">{money(Number(data.due_amount))}</dd>
          </div>
        ) : null}
      </dl>

      {/*
        On paper too, not just on the screen. A customer who took the printed
        slip and wants it on their phone later can scan it off the paper; a
        held sale has no server row yet, so it gets no code.
      */}
      {receiptLink ? (
        <>
          <div className="my-2 border-t border-dashed border-slate-400" />
          <div className="flex justify-center">
            <ReceiptQr url={receiptLink} size={96} showCaption={false} />
          </div>
          <p className="mt-1 text-center text-[9px] leading-snug text-slate-500">
            {t.pos.qrCaptionPrint}
          </p>
        </>
      ) : null}

      {footer ? (
        <>
          <div className="my-2 border-t border-dashed border-slate-400" />
          <p className="text-center text-[10px] leading-snug">{footer}</p>
        </>
      ) : null}

      <p className="mt-2 text-center text-[9px] text-slate-400">
        {t.common.appName} · {t.common.tagline}
      </p>
    </div>
  );
}
