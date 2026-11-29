import { computeMissingFields } from './schema';
import type { OcrLine, OcrParseResult } from '@/lib/types/database';

/**
 * Turns the raw text Tesseract produced into invoice structure.
 *
 * This is the free path. A vision model is handed a picture and returns
 * structure; Tesseract hands back a wall of text and the structure has to be
 * inferred. That inference is guesswork, and this file is honest about it:
 * every field it cannot establish stays `null`, which `computeMissingFields`
 * turns into an amber "you fill this in" cell in the review grid.
 *
 * The rule throughout: NEVER invent a plausible value. A wrong expiry date on
 * a medicine is far more dangerous than a blank one, and a wrong unit cost
 * quietly corrupts every margin the shop reports afterwards. When a pattern is
 * ambiguous, this parser declines.
 */

/** Numbers that are obviously not quantities or money on a shop invoice. */
const MAX_QTY = 100_000;
const MAX_MONEY = 10_000_000;

const NUMBER_RE = /\d[\d,]*(?:\.\d+)?/g;

/** A whole token that is only a number: "250.00" yes, "500mg" and "10x10" no. */
const PURE_NUMBER_RE = /^\d[\d,]*(?:\.\d+)?$/;

const TABLE_HEADER_WORDS = [
  'description', 'particular', 'item', 'product', 'name', 'qty', 'quantity',
  'rate', 'price', 'amount', 'value', 'total', 'mrp', 'batch', 'pack', 'unit',
];

/**
 * A totals LABEL, matched against a whole line's text — not searched inside it.
 *
 * The distinction is the whole point. An earlier version searched for these
 * words anywhere in the line and treated the first hit as the start of the
 * totals block, discarding everything after. A 24-line invoice containing
 * "Total Care Shampoo" at row 4 therefore returned three items and reported
 * full confidence while dropping twenty-one rows.
 *
 * "Carried forward" and "brought forward" are here because a long invoice
 * breaks across pages and repeats a running subtotal mid-list.
 */
const TOTALS_LABEL_RE =
  /^(?:grand\s*total|sub\s*total|subtotal|net\s*(?:amount|payable|total)|total\s*(?:amount|payable)?|discount|less\s*discount|vat|tax|cgst|sgst|igst|round\s*off|carried\s*forward|brought\s*forward|c\s*\/\s*f|b\s*\/\s*f|balance)\s*[:.\-]?$/i;

const NOISE_LINE_RE =
  /^(?:[-=_*.\s|]+|page\s*\d+.*|thank you.*|e\.?\s*&\s*o\.?e.*|signature.*)$/i;

/**
 * Header metadata, not a product row.
 *
 * "Invoice No: NWD/2026/11/0912  Date: 27-11-2026" contains digits and letters
 * and no totals label, so it slipped through as a nameless item once the body
 * slice was removed. These lines are identified by their own labels.
 */
const HEADER_FIELD_RE =
  /^\s*(?:invoice|inv|bill|memo|challan|order|p\.?\s*o|date|dated|dt|phone|mobile|mob|tel|gstin|tin|bin|vat\s*reg|address|to|from|customer|party)\b\s*(?:no\.?|number|#)?\s*[:.\-]/i;

/** Fragments that belong to batch/expiry metadata, not to the product name. */
const META_FRAGMENT_RE =
  /\b(?:b\.?\s*no|batch|lot|exp(?:iry)?|e\.?\s*d|mfg|mfd|m\.?\s*d)\s*[:.\-]?\s*[A-Za-z0-9/\-.]*/gi;

function toNumber(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/**
 * Splits a row into its leading text and its TRAILING run of bare numbers.
 *
 * This has to be token-aware. An earlier version simply collected every number
 * in the line, which meant "Napa 500mg Tablet 10x10 20 12.50 250.00" offered up
 * 500, 10, 10, 20, 12.5 and 250 as candidates — so the quantity came out as the
 * strength of the medicine and the name was shredded into "Napa mg Tablet x".
 * Only a token that is ENTIRELY numeric can be a figure in the amount columns;
 * "500mg" and "10x10" are part of what the product is called.
 */
function splitNumericTail(line: string): { head: string; tail: number[] } {
  const tokens = line.split(/\s+/).filter(Boolean);
  const tail: number[] = [];

  let i = tokens.length - 1;
  while (i >= 0 && PURE_NUMBER_RE.test(tokens[i])) {
    const n = toNumber(tokens[i]);
    if (n === null) break;
    tail.unshift(n);
    i -= 1;
  }

  return { head: tokens.slice(0, i + 1).join(' '), tail };
}

/**
 * Dates on these invoices appear as 12/05/2026, 12-05-26, 2026-05-12 and
 * "12 May 2026". Day-first is assumed for the slash forms, which is the
 * convention across every market this product serves.
 *
 * Returns ISO, or null when the result would be a guess.
 */
export function normaliseDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = raw.trim();

  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return buildDate(+iso[1], +iso[2], +iso[3]);

  const named = text.match(
    /\b(\d{1,2})[\s\-/]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-/,]*(\d{2,4})\b/i,
  );
  if (named) {
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun',
                    'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const month = months.indexOf(named[2].toLowerCase()) + 1;
    return buildDate(expandYear(+named[3]), month, +named[1]);
  }

  const numeric = text.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  if (numeric) {
    const a = +numeric[1];
    const b = +numeric[2];
    // Day-first unless the first field cannot be a day.
    const day = a > 12 && b <= 12 ? a : a <= 12 && b > 12 ? b : a;
    const month = day === a ? b : a;
    return buildDate(expandYear(+numeric[3]), month, day);
  }

  // Expiry is often just month/year: 05/26 means end of that month, but which
  // day is a decision for the shopkeeper, not for a regex.
  return null;
}

/**
 * Expiry as printed on medicine packaging, which is usually month and year
 * only: "09/2027", "09-27", "SEP 2027".
 *
 * A month-only expiry means the stock is good to the END of that month — that
 * is the pharmaceutical convention, not a guess, so resolving it to the last
 * day is correct rather than invented. Anything that is already a full date
 * falls through to normaliseDate.
 */
export function normaliseExpiry(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const full = normaliseDate(raw);
  if (full) return full;

  const text = raw.trim();

  const numeric = text.match(/^(\d{1,2})[/\-.](\d{2,4})$/);
  if (numeric) {
    const month = +numeric[1];
    const year = expandYear(+numeric[2]);
    return endOfMonth(year, month);
  }

  const named = text.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-/.]*(\d{2,4})$/i);
  if (named) {
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun',
                    'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    return endOfMonth(expandYear(+named[2]), months.indexOf(named[1].toLowerCase()) + 1);
  }

  return null;
}

function endOfMonth(year: number, month: number): string | null {
  if (month < 1 || month > 12 || year < 1990 || year > 2100) return null;
  // Day 0 of the next month is the last day of this one.
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return buildDate(year, month, day);
}

function expandYear(year: number): number {
  if (year >= 1000) return year;
  return year < 70 ? 2000 + year : 1900 + year;
}

function buildDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (year < 1990 || year > 2100) return null;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? null : iso;
}

function firstMatch(text: string, re: RegExp): string | null {
  const m = text.match(re);
  return m?.[1]?.trim() || null;
}

/** Horizontal whitespace only — never let a match run onto the next line. */
const H = '[^\\S\\n]*';
const VALUE = '([A-Za-z0-9][A-Za-z0-9/\\-]{1,24})';

/** `Invoice No: INV-2026-0455` — the "no"/"#" token is required. */
function LABEL_WITH_NO(label: RegExp): RegExp {
  return new RegExp(
    `\\b(?:${label.source})${H}(?:no\\.?|number|#)${H}[:.\\-]?${H}${VALUE}`,
    'i',
  );
}

/** `Invoice: INV-2026-0455` — no "no" token, but a colon or dash is required. */
function LABEL_WITH_COLON(label: RegExp): RegExp {
  return new RegExp(`\\b(?:${label.source})${H}[:\\-]${H}${VALUE}`, 'i');
}

/** Amount on a labelled total line: the last number wins ("Total 3 items 450"). */
function labelledAmount(lines: string[], label: RegExp): number | null {
  for (const line of lines) {
    if (!label.test(line)) continue;
    const all = (line.match(NUMBER_RE) ?? [])
      .map(toNumber)
      .filter((n): n is number => n !== null && n <= MAX_MONEY);
    const last = all.at(-1);
    if (last !== undefined) return last;
  }
  return null;
}

/**
 * True when this line is a totals row rather than a product row.
 *
 * Decided on the text BEFORE the numeric tail, so a product whose NAME contains
 * "total", "tax" or "balance" is still read as an item:
 *
 *   "Sub Total                     46259.00"  head "Sub Total"      -> total
 *   "Total Care Shampoo 1x1 6 145.00 870.00"  head "Total Care ..." -> item
 */
function looksLikeTotalsLine(line: string): boolean {
  const { head } = splitNumericTail(line.replace(/\s{2,}/g, ' ').trim());
  return TOTALS_LABEL_RE.test(head.replace(/[|:;,.\-\s]+$/, '').trim());
}

function looksLikeTableHeader(line: string): boolean {
  const lower = line.toLowerCase();
  return TABLE_HEADER_WORDS.filter((w) => lower.includes(w)).length >= 2;
}

/**
 * Splits a product line into a name and its numeric tail.
 *
 * Invoice rows almost always read `<description> <numbers...>`, so the tail is
 * where the figures live. Which figure is which depends on how many there are,
 * and the only reliable check available is arithmetic: if qty x rate equals the
 * last number, the reading is right. When it does not, the parser keeps the
 * name and abandons the numbers rather than guessing wrong.
 */
function parseItemLine(line: string): OcrLine | null {
  const cleaned = line.replace(/\s{2,}/g, ' ').trim();
  if (!cleaned || NOISE_LINE_RE.test(cleaned)) return null;
  if (looksLikeTotalsLine(cleaned)) return null;
  if (looksLikeTableHeader(cleaned)) return null;

  const letters = (cleaned.match(/[A-Za-z]/g) ?? []).length;
  if (letters < 3) return null;
  if (HEADER_FIELD_RE.test(cleaned)) return null;

  /*
   * Serial numbers.
   *
   * "1. Napa" was already handled; "1   Napa" was not, so the row arrived as
   * "1 Napa 500mg Tablet" and the serial could be read as the quantity. Strip a
   * leading small integer when the next token starts with a letter — on an
   * invoice row that is a line number, never a figure.
   */
  const withoutSerial = cleaned
    .replace(/^\s*\d{1,3}\s*[.)]\s*/, '')
    .replace(/^\s*\d{1,3}\s+(?=[A-Za-z])/, '');

  // Batch and expiry are read from the raw row, then stripped so they do not
  // end up inside the product's name.
  const batchNo = firstMatch(
    withoutSerial,
    /\b(?:b\.?\s*no|batch|lot)\s*[:.\-]?\s*([A-Za-z0-9\-]{2,})/i,
  );
  const expDate = normaliseExpiry(
    firstMatch(withoutSerial, /\b(?:exp|expiry|e\.?\s*d)\s*[:.\-]?\s*([0-9A-Za-z/\-.]{4,12})/i),
  );
  const mfgDate = normaliseExpiry(
    firstMatch(withoutSerial, /\b(?:mfg|mfd|m\.?\s*d)\s*[:.\-]?\s*([0-9A-Za-z/\-.]{4,12})/i),
  );
  const freeQty = toNumber(firstMatch(withoutSerial, /\b(\d+)\s*(?:\+\s*)?free\b/i));

  const { head, tail } = splitNumericTail(withoutSerial.replace(META_FRAGMENT_RE, ' '));

  /*
   * A product row has to carry a figure: a quantity/price column, or at least a
   * batch or expiry. Without either this is the shop's letterhead, an address
   * or a slogan — "NATIONAL WHOLESALE DEPOT" is not a line item.
   *
   * Checked on the numeric TAIL rather than "contains a digit anywhere", because
   * a letterhead with a phone number or a street number contains plenty of
   * digits without being a product.
   */
  if (tail.length === 0 && !batchNo && !expDate) return null;

  const name = head
    .replace(/\s{2,}/g, ' ')
    .replace(/[|:;,\-\s]+$/, '')
    .trim();

  if (name.length < 2) return null;

  let qty: number | null = null;
  let unitCost: number | null = null;
  let lineTotal: number | null = null;

  const usable = tail.filter((v) => v <= MAX_MONEY);

  if (usable.length >= 3) {
    // Try each window of three from the right. The arithmetic is the proof:
    // when qty x rate equals the amount, the columns were read correctly.
    for (let offset = usable.length - 3; offset >= 0; offset -= 1) {
      const [q, r, a] = usable.slice(offset, offset + 3);
      if (q > 0 && q <= MAX_QTY && r >= 0 && a >= 0 && arithmeticHolds(q, r, a)) {
        qty = q;
        unitCost = r;
        lineTotal = a;
        break;
      }
    }
    if (qty === null) {
      // Nothing reconciled, so the column order is unknown. Claiming a rate
      // here would corrupt every margin this shop reports, so only the
      // quantity is taken, and only when it is unambiguous.
      const whole = usable.filter((v) => Number.isInteger(v) && v > 0 && v <= 1000);
      qty = whole.length === 1 ? whole[0] : null;
    }
  } else if (usable.length === 2) {
    const [a, b] = usable;
    if (Number.isInteger(a) && a > 0 && a <= MAX_QTY && b >= 0) {
      qty = a;
      unitCost = b;
    }
  } else if (usable.length === 1 && Number.isInteger(usable[0]) && usable[0] <= 1000) {
    qty = usable[0];
  }

  // Pack size is read from the NAME, where "10x10" and "500gm" live.
  const packSize =
    firstMatch(name, /\b(\d+\s*(?:x|\*)\s*\d+)\b/i) ??
    firstMatch(
      name,
      /\b(\d+(?:\.\d+)?\s*(?:gm|gms|g|kg|ml|l|ltr|litre|pcs|pc|tab|cap|strip|box|pkt|packet|dozen)\b)/i,
    );

  const line_: OcrLine = {
    raw_name: name,
    product_name: null,
    pack_size: packSize,
    qty,
    free_qty: freeQty,
    unit_cost: unitCost,
    mrp: null,
    // Never inferred: the trade price is on the invoice, the retail price is
    // the shopkeeper's decision and is not.
    sell_price: null,
    batch_no: batchNo,
    lot_no: null,
    mfg_date: mfgDate,
    exp_date: expDate,
    line_total: lineTotal,
    confidence: null,
    missing_fields: [],
  };

  line_.missing_fields = computeMissingFields(line_);
  return line_;
}

/** qty x rate = amount, within rounding and a little OCR slop. */
function arithmeticHolds(qty: number, rate: number, amount: number): boolean {
  if (amount === 0) return qty * rate === 0;
  const expected = qty * rate;
  return Math.abs(expected - amount) / Math.max(amount, 1) <= 0.02;
}

/**
 * Best-effort supplier name: the first substantial line that is not a title,
 * a date or a number. Invoices put the company at the top; "INVOICE" and
 * "TAX INVOICE" are not company names.
 */
function guessVendorName(lines: string[]): string | null {
  for (const line of lines.slice(0, 8)) {
    const cleaned = line.trim();
    if (cleaned.length < 3 || cleaned.length > 60) continue;
    if (/\b(invoice|bill|challan|receipt|memo|cash|credit)\b/i.test(cleaned)) continue;
    if (NOISE_LINE_RE.test(cleaned)) continue;
    const letters = (cleaned.match(/[A-Za-z]/g) ?? []).length;
    const digits = (cleaned.match(/\d/g) ?? []).length;
    if (letters >= 3 && letters > digits) return cleaned.replace(/[|,:;\-\s]+$/, '');
  }
  return null;
}

export function parseInvoiceText(rawText: string): OcrParseResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean);

  const joined = lines.join('\n');

  // The label must be followed by "no"/"#" or a colon, and the value must sit
  // on the SAME line. Allowing neither let a "TAX INVOICE" heading match and
  // then capture the first word of the next line, so every pharma invoice
  // reported its number as the word "Invoice".
  const invoiceNo =
    firstMatch(joined, LABEL_WITH_NO(/invoice|inv|bill|memo/)) ??
    firstMatch(joined, LABEL_WITH_COLON(/invoice|inv|bill|memo/));

  const orderNo =
    firstMatch(joined, LABEL_WITH_NO(/order|challan|p\.?\s*o/)) ??
    firstMatch(joined, LABEL_WITH_COLON(/order|challan|p\.?\s*o/));
  const dateText = firstMatch(
    joined,
    /\b(?:date|dated|dt)\s*[:.\-]?\s*([0-9A-Za-z/\-.\s]{6,20})/i,
  );
  const phone = firstMatch(
    joined,
    /\b(?:phone|mobile|mob|cell|tel)\s*[:.\-]?\s*((?:\+?\d[\d\s\-]{7,16}))/i,
  );

  // EVERY line is a candidate, and each is judged on its own.
  //
  // This used to slice out a "body" between the table header and the first
  // totals line, which meant one product named "Total Care Shampoo" at row 4
  // truncated a 24-row invoice to three items. A long invoice also breaks
  // across pages with a running subtotal in the middle, so there is no single
  // point where the items stop. parseItemLine rejects headers, noise and real
  // totals rows individually, which survives both.
  const items = lines
    .map(parseItemLine)
    .filter((l): l is OcrLine => l !== null);

  const subtotal = labelledAmount(lines, /\b(sub\s*total|subtotal)\b/i);
  const discount = labelledAmount(lines, /\bdiscount\b/i);
  const tax = labelledAmount(lines, /\b(vat|tax)\b/i);
  const total =
    labelledAmount(lines, /\b(grand\s*total|net\s*(?:amount|payable))\b/i) ??
    labelledAmount(lines, /\btotal\b/i);

  // Per-row confidence: the share of rows whose qty x rate reconciled against
  // their own amount. It says the rows we READ were understood.
  const reconciled = items.filter(
    (i) => i.qty !== null && i.unit_cost !== null && i.line_total !== null,
  ).length;
  let confidence = items.length === 0 ? 0 : reconciled / items.length;

  const warnings: string[] = [];

  /*
   * COMPLETENESS — does the invoice's own arithmetic agree that we found every
   * row?
   *
   * Per-row confidence cannot answer this. A parser that read three rows out of
   * twenty-four perfectly scored 1.00 while silently discarding the rest, which
   * is exactly how this bug reached a shopkeeper. The invoice states its own
   * subtotal, so comparing it against the sum of what we extracted is an
   * independent check on how much we MISSED, and it needs no second opinion.
   */
  const extractedSum = items.reduce((sum, i) => sum + (Number(i.line_total) || 0), 0);
  const stated = subtotal ?? (total !== null && discount !== null ? total + discount : total);

  if (stated !== null && stated > 0 && extractedSum > 0) {
    const shortfall = (stated - extractedSum) / stated;
    if (shortfall > 0.02) {
      warnings.push('rows_missing');
      // Scale confidence by how much of the invoice's value we actually
      // accounted for, so the review screen cannot show a reassuring number
      // over an incomplete table.
      confidence = Math.min(confidence, Math.max(0, 1 - shortfall));
    }
  }

  if (items.length === 0) {
    warnings.push('no_items');
  } else if (confidence < 0.5 && !warnings.includes('rows_missing')) {
    warnings.push('low_confidence');
  }
  if (!invoiceNo) warnings.push('no_invoice_no');

  return {
    vendor: { name: guessVendorName(lines), phone, order_no: orderNo },
    invoice: {
      no: invoiceNo,
      date: normaliseDate(dateText),
      subtotal,
      discount,
      tax,
      total,
    },
    items,
    provider: 'tesseract',
    model: 'eng.traineddata (fast)',
    confidence,
    raw_text: rawText,
    warnings,
  };
}
