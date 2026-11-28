'use client';

import { useI18n } from '@/lib/i18n/provider';
import type { BakiTransaction, Customer } from '@/lib/types/database';
import { dateLocale } from '@/lib/i18n/locales';

/** Printable / shareable Baki statement for one customer. */
export function BakiStatement({
  customer,
  transactions,
  shop,
}: {
  customer: Customer;
  transactions: BakiTransaction[];
  shop: { name: string; phone: string | null; address: string | null };
}) {
  const { t, locale, money } = useI18n();
  const fmt = (d: string) =>
    new Date(d).toLocaleDateString(dateLocale(locale), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  // Oldest first reads like a passbook.
  const rows = [...transactions].sort(
    (a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime(),
  );

  const name = locale === 'bn' && customer.name_bn ? customer.name_bn : customer.name;

  return (
    <div className="print-area max-h-[60vh] overflow-y-auto rounded-lg border border-border bg-white p-5 text-slate-900">
      <header className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
        <div>
          <h2 className="text-lg font-bold leading-tight">{shop.name}</h2>
          {shop.address ? <p className="text-xs text-slate-600">{shop.address}</p> : null}
          {shop.phone ? <p className="text-xs text-slate-600">{shop.phone}</p> : null}
        </div>
        <div className="text-end">
          <p className="text-sm font-semibold">{t.baki.statement}</p>
          <p className="text-xs text-slate-600">
            {fmt(new Date().toISOString())}
          </p>
        </div>
      </header>

      <section className="my-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">
            {t.customers.customerName}
          </p>
          <p className="font-semibold">{name}</p>
          {customer.phone ? <p className="text-xs text-slate-600">{customer.phone}</p> : null}
          {customer.address ? <p className="text-xs text-slate-600">{customer.address}</p> : null}
        </div>
        <div className="text-end">
          <p className="text-xs uppercase tracking-wide text-slate-500">{t.baki.totalDue}</p>
          <p className="text-xl font-bold tabular">{money(Number(customer.baki_balance))}</p>
        </div>
      </section>

      <table className="w-full text-xs">
        <thead>
          <tr className="border-y border-slate-300 text-start">
            <th className="py-1.5 font-semibold">{t.common.date}</th>
            <th className="py-1.5 font-semibold">{t.common.status}</th>
            <th className="py-1.5 font-semibold">{t.common.note}</th>
            <th className="py-1.5 text-end font-semibold">{t.baki.bakiLabel}</th>
            <th className="py-1.5 text-end font-semibold">{t.baki.joma}</th>
            <th className="py-1.5 text-end font-semibold">{t.baki.runningBalance}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-6 text-center text-slate-500">
                {t.baki.ledgerEmpty}
              </td>
            </tr>
          ) : (
            rows.map((txn) => {
              const amt = Number(txn.amount);
              return (
                <tr key={txn.id} className="border-b border-slate-200">
                  <td className="py-1.5 whitespace-nowrap">{fmt(txn.occurred_at)}</td>
                  <td className="py-1.5">{t.baki.txnType[txn.txn_type]}</td>
                  <td className="py-1.5 text-slate-600">
                    {[txn.reference, txn.note].filter(Boolean).join(' · ')}
                  </td>
                  <td className="py-1.5 text-end tabular">
                    {amt > 0 ? money(amt) : '—'}
                  </td>
                  <td className="py-1.5 text-end tabular">{amt < 0 ? money(-amt) : '—'}</td>
                  <td className="py-1.5 text-end font-medium tabular">
                    {money(Number(txn.balance_after))}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-400 font-bold">
            <td colSpan={5} className="py-2">
              {t.baki.totalDue}
            </td>
            <td className="py-2 text-end tabular">{money(Number(customer.baki_balance))}</td>
          </tr>
        </tfoot>
      </table>

      <p className="mt-4 text-center text-[10px] text-slate-400">
        {t.common.appName} · {t.common.tagline}
      </p>
    </div>
  );
}
