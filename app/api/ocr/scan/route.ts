import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSession } from '@/lib/auth/session';
import { activeOcrProvider, parseInvoice } from '@/lib/ocr';
import type { OcrParseResult } from '@/lib/types/database';

export const maxDuration = 60;

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'application/pdf',
];

/**
 * Uploads a vendor invoice, reads it with the AI/OCR engine, and turns the
 * result into a DRAFT purchase invoice the user then reviews.
 *
 * Nothing touches stock here. Parsing produces a draft whose lines carry their
 * `missing_fields`; only `commit_purchase_invoice` (migration 0010), called
 * after the user fills the amber gaps, creates stock batches.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.tenant) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  // With the default provider the device has already read the page and sends
  // the text along; the server only has to find structure in it.
  const rawTextField = form?.get('rawText');
  const rawText = typeof rawTextField === 'string' ? rawTextField : null;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file was uploaded' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: 'That file is larger than 10 MB' },
      { status: 400 },
    );
  }
  if (!ALLOWED.includes(file.type)) {
    return NextResponse.json(
      { error: `Unsupported file type: ${file.type || 'unknown'}` },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const bytes = Buffer.from(await file.arrayBuffer());
  const base64 = bytes.toString('base64');

  // Storage path is "<tenant_id>/<uuid>.<ext>" — the first segment is what the
  // storage RLS policy keys isolation on.
  const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase().slice(0, 5);
  const storagePath = `${session.tenant.id}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('invoices')
    .upload(storagePath, bytes, { contentType: file.type, upsert: false });

  // A storage failure must not block the scan: the parse is the valuable part,
  // the stored original is an audit convenience.
  const storedOk = !uploadError;

  const { data: doc, error: docError } = await supabase
    .from('ocr_documents')
    .insert({
      tenant_id: session.tenant.id,
      storage_path: storedOk ? storagePath : '',
      file_name: file.name,
      mime_type: file.type,
      file_size: file.size,
      status: 'processing',
    } as never)
    .select('id')
    .single();

  if (docError || !doc) {
    return NextResponse.json(
      { error: docError?.message ?? 'Could not record the upload' },
      { status: 400 },
    );
  }

  const startedAt = Date.now();
  let parsed: OcrParseResult;

  try {
    parsed = await parseInvoice({
      base64,
      mimeType: file.type,
      fileName: file.name,
      rawText,
    });
  } catch (error) {
    await supabase
      .from('ocr_documents')
      .update({
        status: 'failed',
        error: error instanceof Error ? error.message : 'Unknown failure',
      } as never)
      .eq('id', doc.id);

    return NextResponse.json({ error: 'The invoice could not be read' }, { status: 502 });
  }

  const failed = parsed.items.length === 0;

  await supabase
    .from('ocr_documents')
    .update({
      status: failed ? 'failed' : 'parsed',
      provider: parsed.provider,
      model: parsed.model ?? null,
      confidence: parsed.confidence,
      raw_text: parsed.raw_text ?? null,
      parsed: parsed as never,
      vendor_order_no_guess: parsed.vendor.order_no ?? null,
      processing_ms: Date.now() - startedAt,
      error: failed ? (parsed.warnings?.[0] ?? 'No line items were found') : null,
    } as never)
    .eq('id', doc.id);

  if (failed) {
    return NextResponse.json(
      {
        error: parsed.warnings?.[0] ?? 'No line items could be read from that invoice',
        documentId: doc.id,
        provider: parsed.provider,
      },
      { status: 422 },
    );
  }

  /* ---------------- Match the vendor ---------------- */
  let vendorId: string | null = null;

  if (parsed.vendor.name) {
    const { data: vendorMatch } = await supabase
      .from('vendors')
      .select('id')
      .ilike('company_name', `%${parsed.vendor.name.slice(0, 20)}%`)
      .limit(1)
      .maybeSingle();
    vendorId = vendorMatch?.id ?? null;
  }

  if (!vendorId) {
    const { data: created } = await supabase
      .from('vendors')
      .insert({
        tenant_id: session.tenant.id,
        company_name: parsed.vendor.name ?? 'Unknown supplier (from scan)',
        phone: parsed.vendor.phone ?? null,
        notes: 'Created automatically from a scanned invoice',
      } as never)
      .select('id')
      .single();
    vendorId = created?.id ?? null;
  }

  if (!vendorId) {
    return NextResponse.json({ error: 'Could not resolve a supplier' }, { status: 400 });
  }

  /* ------- Match the physical MR/SR order number, if one was read ------- */
  let orderId: string | null = null;
  if (parsed.vendor.order_no) {
    const { data: order } = await supabase
      .from('vendor_orders')
      .select('id')
      .eq('order_no', parsed.vendor.order_no)
      .in('status', ['open', 'partially_received'])
      .limit(1)
      .maybeSingle();
    orderId = order?.id ?? null;

    if (orderId) {
      await supabase
        .from('ocr_documents')
        .update({ matched_order_id: orderId } as never)
        .eq('id', doc.id);
    }
  }

  /* ---------------- Create the draft invoice ---------------- */
  const subtotal =
    parsed.invoice.subtotal ??
    parsed.items.reduce((s, i) => s + Number(i.line_total ?? 0), 0);

  const { data: invoice, error: invError } = await supabase
    .from('purchase_invoices')
    .insert({
      tenant_id: session.tenant.id,
      vendor_id: vendorId,
      vendor_order_id: orderId,
      ocr_document_id: doc.id,
      invoice_no: parsed.invoice.no ?? `SCAN-${Date.now().toString().slice(-8)}`,
      invoice_date: parsed.invoice.date ?? new Date().toISOString().slice(0, 10),
      subtotal,
      discount: parsed.invoice.discount ?? 0,
      tax: parsed.invoice.tax ?? 0,
      total: parsed.invoice.total ?? subtotal,
      source: 'ocr',
      status: 'draft',
      note: parsed.warnings?.join(' | ') ?? null,
    } as never)
    .select('id')
    .single();

  if (invError || !invoice) {
    return NextResponse.json(
      { error: invError?.message ?? 'Could not create the draft invoice' },
      { status: 400 },
    );
  }

  /* ---------------- Match each line to a catalogue product ---------------- */
  const { data: products } = await supabase
    .from('products')
    .select('id, name, generic_name, brand, sku')
    .eq('is_active', true)
    .limit(2000);

  const catalogue = products ?? [];

  function matchProduct(rawName: string): string | null {
    const needle = rawName.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
    if (!needle) return null;

    let best: { id: string; score: number } | null = null;

    for (const p of catalogue) {
      const candidates = [p.name, p.generic_name, p.brand, p.sku].filter(Boolean) as string[];
      for (const candidate of candidates) {
        const hay = candidate.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
        if (!hay) continue;

        let score = 0;
        if (hay === needle) score = 100;
        else if (needle.startsWith(hay) || hay.startsWith(needle)) score = 80;
        else if (needle.includes(hay) || hay.includes(needle)) score = 60;
        else {
          // Token overlap, so "NAPA 500MG TAB" still finds "Napa 500mg".
          const needleTokens = new Set(needle.split(/\s+/).filter((x) => x.length > 2));
          const hayTokens = hay.split(/\s+/).filter((x) => x.length > 2);
          const hits = hayTokens.filter((x) => needleTokens.has(x)).length;
          if (hits > 0) score = (hits / Math.max(hayTokens.length, 1)) * 50;
        }

        if (score > 0 && (!best || score > best.score)) best = { id: p.id, score };
      }
    }

    // Below this the "match" is noise, and a wrong product is worse than none.
    return best && best.score >= 45 ? best.id : null;
  }

  const lineRows = parsed.items.map((item) => {
    const productId = matchProduct(item.raw_name);
    const missing = [...item.missing_fields];
    if (!productId && !missing.includes('product_id')) missing.unshift('product_id');

    return {
      tenant_id: session.tenant!.id,
      invoice_id: invoice.id,
      product_id: productId,
      raw_name: item.raw_name,
      pack_size: item.pack_size,
      qty: item.qty ?? 0,
      free_qty: item.free_qty ?? 0,
      unit_cost: item.unit_cost ?? 0,
      mrp: item.mrp,
      sell_price: item.sell_price,
      line_total: item.line_total ?? 0,
      batch_no: item.batch_no,
      mfg_date: item.mfg_date,
      exp_date: item.exp_date,
      missing_fields: missing,
      ocr_confidence: item.confidence,
    };
  });

  const { error: itemsError } = await supabase
    .from('purchase_invoice_items')
    .insert(lineRows as never);

  if (itemsError) {
    return NextResponse.json({ error: itemsError.message }, { status: 400 });
  }

  return NextResponse.json({
    documentId: doc.id,
    invoiceId: invoice.id,
    provider: parsed.provider,
    isMock: parsed.provider === 'mock',
    confidence: parsed.confidence,
    matchedOrderId: orderId,
    lineCount: lineRows.length,
    unmatchedCount: lineRows.filter((l) => !l.product_id).length,
    gapCount: lineRows.filter((l) => l.missing_fields.length > 0).length,
    warnings: parsed.warnings ?? [],
    storedOriginal: storedOk,
  });
}

export async function GET() {
  return NextResponse.json({ provider: activeOcrProvider() });
}
