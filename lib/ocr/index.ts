import { computeMissingFields } from './schema';
import { mockParse } from './mock';
import { parseInvoiceText } from './text-parse';
import type { OcrParseResult } from '@/lib/types/database';

export type OcrProvider = 'tesseract' | 'mock';

export { computeMissingFields };

/**
 * Which reader handles a scan.
 *
 *   tesseract  (default) — runs in the shopkeeper's browser. Free, no key,
 *                          no account, English printed invoices only.
 *   mock                 — the offline fixture, for demos and tests.
 *
 * There is deliberately no cloud-vision provider here. InvoSmart is given to
 * the shops free, so nothing in it may be metered: a per-scan charge would
 * have to be passed on, and these shops will not pay it. A paid reader was
 * removed on purpose rather than left switched off, because "off by default"
 * is one stray environment variable away from a bill.
 *
 * If a metered reader is ever wanted again, it belongs behind an explicit
 * per-tenant setting that the shop itself funds — not an env var on the
 * platform's own deployment.
 */
function resolveProvider(): OcrProvider {
  return (process.env.OCR_PROVIDER ?? 'tesseract').toLowerCase() === 'mock'
    ? 'mock'
    : 'tesseract';
}

export function activeOcrProvider(): OcrProvider {
  return resolveProvider();
}

/**
 * Turns a scanned vendor invoice into structured line items.
 *
 * Recognition has ALREADY happened, in the browser, and `rawText` carries the
 * result — the server's job is only to find structure in it. Nothing in this
 * path leaves the deployment, so a scan costs nothing however many are run.
 */
export async function parseInvoice(input: {
  base64: string;
  mimeType: string;
  fileName?: string;
  /** Text recognised on the device, required by the `tesseract` provider. */
  rawText?: string | null;
}): Promise<OcrParseResult> {
  if (resolveProvider() === 'mock') {
    return mockParse(input.fileName ?? 'invoice');
  }

  const text = (input.rawText ?? '').trim();
  if (!text) {
    // The device read nothing. Saying so is more useful than returning an
    // empty invoice that looks like a successful scan of a blank page.
    return {
      vendor: { name: null, phone: null, order_no: null },
      invoice: { no: null, date: null, subtotal: null, discount: null, tax: null, total: null },
      items: [],
      provider: 'tesseract',
      confidence: 0,
      raw_text: null,
      warnings: ['no_text'],
    };
  }
  return parseInvoiceText(text);
}
