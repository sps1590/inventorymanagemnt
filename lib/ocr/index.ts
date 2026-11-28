import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { computeMissingFields, EXTRACTION_PROMPT, INVOICE_SCHEMA } from './schema';
import { mockParse } from './mock';
import { parseInvoiceText } from './text-parse';
import type { OcrLine, OcrParseResult } from '@/lib/types/database';

export type OcrProvider = 'tesseract' | 'anthropic' | 'mock';

export { computeMissingFields };

const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

/**
 * Which reader handles a scan.
 *
 *   tesseract  (default) — runs in the shopkeeper's browser. Free, no key,
 *                          English only, and cannot read handwriting.
 *   anthropic            — opt-in upgrade. Reads messy and handwritten
 *                          invoices, and costs money per scan, so it is only
 *                          reachable by deliberately setting BOTH the provider
 *                          and an API key.
 *   mock                 — the offline fixture, for demos and tests.
 */
function resolveProvider(): OcrProvider {
  const configured = (process.env.OCR_PROVIDER ?? 'tesseract').toLowerCase();
  if (configured === 'anthropic' && process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (configured === 'mock') return 'mock';
  return 'tesseract';
}

export function activeOcrProvider(): OcrProvider {
  return resolveProvider();
}

/**
 * Turns a scanned vendor invoice into structured line items.
 *
 * With the default provider the recognition has ALREADY happened, in the
 * browser, and `rawText` carries the result — the server's job is only to find
 * structure in it. The paid provider instead sends the image itself to a vision
 * model. Both return the same shape, so everything downstream is unaware of
 * which one ran.
 */
export async function parseInvoice(input: {
  base64: string;
  mimeType: string;
  fileName?: string;
  /** Text recognised on the device, required by the `tesseract` provider. */
  rawText?: string | null;
}): Promise<OcrParseResult> {
  const provider = resolveProvider();

  if (provider === 'mock') {
    return mockParse(input.fileName ?? 'invoice');
  }

  if (provider === 'tesseract') {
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

  const started = Date.now();
  const client = new Anthropic();
  const model = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

  const isPdf = input.mimeType === 'application/pdf';
  const mediaType = SUPPORTED_IMAGE_TYPES.includes(
    input.mimeType as (typeof SUPPORTED_IMAGE_TYPES)[number],
  )
    ? input.mimeType
    : 'image/jpeg';

  // The document/image block goes BEFORE the instruction text: the model reads
  // the page first, then the rules for how to transcribe it.
  const documentBlock = isPdf
    ? ({
        type: 'document' as const,
        source: {
          type: 'base64' as const,
          media_type: 'application/pdf' as const,
          data: input.base64,
        },
      })
    : ({
        type: 'image' as const,
        source: {
          type: 'base64' as const,
          media_type: mediaType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
          data: input.base64,
        },
      });

  try {
    const response = await client.messages.parse({
      model,
      max_tokens: 16000,
      messages: [
        {
          role: 'user',
          content: [documentBlock, { type: 'text', text: EXTRACTION_PROMPT }],
        },
      ],
      output_config: { format: jsonSchemaOutputFormat(INVOICE_SCHEMA) },
    });

    // A safety decline returns HTTP 200 — check before reading content.
    if (response.stop_reason === 'refusal') {
      return {
        vendor: {},
        invoice: {},
        items: [],
        provider: 'anthropic',
        model,
        confidence: 0,
        warnings: ['The model declined to process this image.'],
      };
    }

    const parsed = response.parsed_output;
    if (!parsed) {
      return {
        vendor: {},
        invoice: {},
        items: [],
        provider: 'anthropic',
        model,
        confidence: 0,
        warnings: ['The invoice could not be read into a usable structure.'],
      };
    }

    const items: OcrLine[] = parsed.items.map((item) => {
      const line: OcrLine = {
        raw_name: item.raw_name,
        pack_size: item.pack_size ?? null,
        qty: item.qty ?? null,
        free_qty: item.free_qty ?? null,
        unit_cost: item.unit_cost ?? null,
        mrp: item.mrp ?? null,
        sell_price: null,
        batch_no: item.batch_no ?? null,
        mfg_date: item.mfg_date ?? null,
        exp_date: item.exp_date ?? null,
        line_total:
          item.line_total ??
          (item.qty != null && item.unit_cost != null
            ? Math.round(item.qty * item.unit_cost * 100) / 100
            : null),
        confidence: item.confidence ?? null,
        missing_fields: [],
      };
      line.missing_fields = computeMissingFields(line);
      return line;
    });

    return {
      vendor: {
        name: parsed.vendor.name ?? null,
        phone: parsed.vendor.phone ?? null,
        order_no: parsed.vendor.order_no ?? null,
      },
      invoice: {
        no: parsed.invoice.no ?? null,
        date: parsed.invoice.date ?? null,
        subtotal: parsed.invoice.subtotal ?? null,
        discount: parsed.invoice.discount ?? null,
        tax: parsed.invoice.tax ?? null,
        total: parsed.invoice.total ?? null,
      },
      items,
      provider: 'anthropic',
      model,
      confidence: parsed.overall_confidence ?? 0.5,
      warnings: parsed.notes ? [parsed.notes] : [],
      raw_text: null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...({ processing_ms: Date.now() - started } as any),
    };
  } catch (error) {
    // Typed SDK errors, most specific first — a rate limit is worth retrying,
    // a bad request is not, and the UI should be able to tell the difference.
    let message = 'The invoice could not be read.';

    if (error instanceof Anthropic.AuthenticationError) {
      message = 'The AI provider rejected the API key.';
    } else if (error instanceof Anthropic.RateLimitError) {
      message = 'The AI provider is rate limiting. Try again shortly.';
    } else if (error instanceof Anthropic.BadRequestError) {
      message = `The image could not be processed: ${error.message}`;
    } else if (error instanceof Anthropic.APIConnectionError) {
      message = 'Could not reach the AI provider.';
    } else if (error instanceof Anthropic.APIError) {
      message = `AI provider error ${error.status}: ${error.message}`;
    }

    return {
      vendor: {},
      invoice: {},
      items: [],
      provider: 'anthropic',
      model,
      confidence: 0,
      warnings: [message],
    };
  }
}
