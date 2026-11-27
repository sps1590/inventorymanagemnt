/**
 * The JSON shape the vision model must return for a scanned vendor invoice.
 *
 * Every field except `raw_name` is nullable on purpose: a handwritten invoice
 * routinely omits the expiry date, the batch number or the selling price. The
 * model is instructed to return null rather than invent a value, and each null
 * becomes an amber "you fill this in" cell in the review grid. A hallucinated
 * expiry date on a medicine is far worse than a blank one.
 */
export const INVOICE_SCHEMA = {
  type: 'object',
  properties: {
    vendor: {
      type: 'object',
      properties: {
        name: { type: ['string', 'null'], description: 'Supplier / company name' },
        phone: { type: ['string', 'null'] },
        order_no: {
          type: ['string', 'null'],
          description:
            'Any order / challan / PO reference printed on the invoice, used to match ' +
            'the physical MR/SR order number already logged in the system.',
        },
      },
      required: ['name', 'phone', 'order_no'],
      additionalProperties: false,
    },
    invoice: {
      type: 'object',
      properties: {
        no: { type: ['string', 'null'], description: 'Invoice number' },
        date: {
          type: ['string', 'null'],
          description: 'Invoice date as YYYY-MM-DD. Null if unreadable.',
        },
        subtotal: { type: ['number', 'null'] },
        discount: { type: ['number', 'null'] },
        tax: { type: ['number', 'null'] },
        total: { type: ['number', 'null'] },
      },
      required: ['no', 'date', 'subtotal', 'discount', 'tax', 'total'],
      additionalProperties: false,
    },
    items: {
      type: 'array',
      description: 'One entry per product line on the invoice.',
      items: {
        type: 'object',
        properties: {
          raw_name: {
            type: 'string',
            description: 'The product text exactly as printed, without corrections.',
          },
          pack_size: {
            type: ['string', 'null'],
            description: 'e.g. "10x10", "500 gm", "1 litre"',
          },
          qty: { type: ['number', 'null'] },
          free_qty: { type: ['number', 'null'], description: 'Bonus / free units' },
          unit_cost: { type: ['number', 'null'], description: 'Trade price per unit' },
          mrp: { type: ['number', 'null'] },
          batch_no: { type: ['string', 'null'] },
          mfg_date: {
            type: ['string', 'null'],
            description: 'YYYY-MM-DD. Expand MM/YY to the first day of that month.',
          },
          exp_date: {
            type: ['string', 'null'],
            description: 'YYYY-MM-DD. Expand MM/YY to the LAST day of that month.',
          },
          line_total: { type: ['number', 'null'] },
          confidence: {
            type: 'number',
            description: 'Your confidence in this line, 0 to 1.',
          },
        },
        required: [
          'raw_name',
          'pack_size',
          'qty',
          'free_qty',
          'unit_cost',
          'mrp',
          'batch_no',
          'mfg_date',
          'exp_date',
          'line_total',
          'confidence',
        ],
        additionalProperties: false,
      },
    },
    overall_confidence: { type: 'number', description: '0 to 1' },
    notes: {
      type: ['string', 'null'],
      description: 'Anything that made the invoice hard to read.',
    },
  },
  required: ['vendor', 'invoice', 'items', 'overall_confidence', 'notes'],
  additionalProperties: false,
} as const;

export const EXTRACTION_PROMPT = `You are reading a supplier invoice for a small shop in Bangladesh (a grocery, pharmacy or restaurant). The invoice may be printed or handwritten, photographed at an angle, and may mix English and Bangla.

Extract every product line into the required JSON structure.

Rules that matter more than completeness:
1. NEVER invent a value. If a field is missing, smudged, cut off or genuinely ambiguous, return null for it. A null becomes a field the shopkeeper fills in by hand; a wrong value silently corrupts their stock and, for medicine, their expiry safety checks.
2. Copy "raw_name" exactly as printed, including abbreviations and misspellings. Do not expand, translate or correct it.
3. Dates: return YYYY-MM-DD. Invoices usually print MM/YY or MM-YYYY. For a manufacture date use the FIRST day of that month; for an expiry date use the LAST day of that month. If the order of day/month is ambiguous, prefer DD/MM (the local convention).
4. Numbers: strip currency symbols, thousands separators and units. "Tk 1,250.00" becomes 1250. Bangla-Indic digits (০১২৩৪৫৬৭৮৯) are digits too.
5. Quantity vs free quantity: a notation like "10+2" means qty 10 and free_qty 2.
6. Set "confidence" per line honestly. Use below 0.6 for anything you partly guessed.
7. Ignore non-product rows: headers, totals, tax lines, signatures, terms and conditions.

Return only the structured data.`;

/**
 * Which fields of a parsed line the user still has to supply.
 *
 * `sell_price` and `location_id` are ALWAYS listed: an invoice states what the
 * shop paid, never what it will charge or which shelf the stock goes on. Those
 * two are the gap-filling flow's whole reason for existing.
 *
 * Lives here rather than in index.ts so the mock parser can use it without a
 * circular import.
 */
export function computeMissingFields(line: {
  qty?: number | null;
  unit_cost?: number | null;
  batch_no?: string | null;
  exp_date?: string | null;
  sell_price?: number | null;
}): string[] {
  const missing: string[] = [];

  if (line.qty === null || line.qty === undefined || line.qty <= 0) missing.push('qty');
  if (line.unit_cost === null || line.unit_cost === undefined) missing.push('unit_cost');
  if (!line.batch_no) missing.push('batch_no');
  if (!line.exp_date) missing.push('exp_date');
  if (line.sell_price === null || line.sell_price === undefined) missing.push('sell_price');

  missing.push('location_id');

  return missing;
}
