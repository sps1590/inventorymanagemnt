import type { OcrLine, OcrParseResult } from '@/lib/types/database';
import { computeMissingFields } from './schema';

/**
 * Offline invoice parser used when no vision API key is configured.
 *
 * It returns a realistic Bangladeshi supplier invoice with a deliberate spread
 * of quality: two clean lines, one missing its batch and expiry, and one the
 * "scanner" could barely read. That exercises the amber gap-filling grid, the
 * product-matching step and the commit path end to end with no API key, which
 * is what makes the whole stock-in flow demonstrable out of the box.
 *
 * It is NOT a heuristic text parser pretending to be OCR — it is a fixture,
 * and the UI says so plainly wherever it is used.
 */
export function mockParse(fileName: string): OcrParseResult {
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const addDays = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return iso(d);
  };
  const addMonths = (months: number) => {
    const d = new Date(today);
    d.setMonth(d.getMonth() + months);
    // Last day of that month, matching how MM/YY expiries are read.
    return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  };

  const raw: Array<Omit<OcrLine, 'missing_fields'>> = [
    {
      raw_name: 'NAPA 500MG TAB',
      pack_size: '10x10',
      qty: 50,
      free_qty: 5,
      unit_cost: 8.0,
      mrp: 12.0,
      sell_price: null,
      batch_no: 'NP2605',
      mfg_date: addMonths(-4),
      exp_date: addMonths(26),
      line_total: 400,
      confidence: 0.96,
    },
    {
      raw_name: 'SERGEL 20MG CAP',
      pack_size: '10x14',
      qty: 20,
      free_qty: 0,
      unit_cost: 56.0,
      mrp: 70.0,
      sell_price: null,
      batch_no: 'SG2604',
      mfg_date: addMonths(-2),
      exp_date: addMonths(22),
      line_total: 1120,
      confidence: 0.93,
    },
    {
      // Batch and expiry smudged on the page.
      raw_name: 'ALATROL 10MG',
      pack_size: '10x10',
      qty: 30,
      free_qty: 0,
      unit_cost: 18.0,
      mrp: 25.0,
      sell_price: null,
      batch_no: null,
      mfg_date: null,
      exp_date: null,
      line_total: 540,
      confidence: 0.54,
    },
    {
      // Handwritten line: quantity and price legible, nothing else.
      raw_name: 'ORSALINE-N (SMC)',
      pack_size: null,
      qty: 100,
      free_qty: 0,
      unit_cost: 5.0,
      mrp: 7.0,
      sell_price: null,
      batch_no: null,
      mfg_date: null,
      exp_date: addDays(640),
      line_total: 500,
      confidence: 0.62,
    },
  ];

  const items: OcrLine[] = raw.map((line) => ({
    ...line,
    missing_fields: computeMissingFields(line),
  }));

  const subtotal = items.reduce((s, i) => s + (i.line_total ?? 0), 0);

  return {
    vendor: {
      name: 'Square Pharmaceuticals Ltd.',
      phone: '+880255000001',
      order_no: 'SQ-ORD-88412',
    },
    invoice: {
      no: `DEMO-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}-0147`,
      date: iso(today),
      subtotal,
      discount: 0,
      tax: 0,
      total: subtotal,
    },
    items,
    provider: 'mock',
    model: 'offline-fixture',
    confidence: 0.76,
    raw_text: `[offline demo fixture for ${fileName}]`,
    warnings: [
      'Offline demo mode: this is a sample invoice, not a reading of your file. ' +
        'Set OCR_PROVIDER=anthropic and ANTHROPIC_API_KEY to scan real invoices.',
    ],
  };
}
