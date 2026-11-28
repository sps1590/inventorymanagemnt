'use client';

/**
 * On-device invoice reading.
 *
 * Recognition happens in the shopkeeper's browser, not on the server. That is
 * what makes it free: no API key, no per-scan charge, and no serverless
 * function fetching 10 MB of language data on a cold start inside a 60-second
 * limit. It also means the photograph never leaves the phone to be read.
 *
 * Everything is served from /tesseract/ on our own origin. tesseract.js
 * defaults to pulling its worker, core and language data from third-party CDNs
 * at scan time; for a PWA used in shops on unreliable connections, that is a
 * failure in the middle of the one action the feature exists for.
 */

const TESSERACT_BASE = '/tesseract';

export interface ScanProgress {
  /** 0–1, or null while the stage has no measurable progress. */
  value: number | null;
  stage: 'loading' | 'rendering' | 'reading' | 'done';
}

/** First page only: a vendor invoice that spills onto page two is rare, and
 *  reading every page would multiply an already slow step on a cheap phone. */
async function pdfFirstPageToImage(file: File): Promise<Blob> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `${TESSERACT_BASE}/pdf.worker.min.mjs`;

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const page = await doc.getPage(1);

  // 2x scale: Tesseract's accuracy falls off sharply below roughly 300 DPI,
  // and a PDF's default 72 DPI render is unreadable to it.
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare the page for reading');

  await page.render({ canvas, canvasContext: context, viewport }).promise;

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  if (!blob) throw new Error('Could not prepare the page for reading');
  return blob;
}

/**
 * Reads an invoice image or PDF and returns its raw text.
 *
 * Throws on genuine failure rather than returning empty text, so the caller can
 * tell "nothing readable on the page" apart from "the reader broke".
 */
export async function readInvoiceText(
  file: File,
  onProgress?: (p: ScanProgress) => void,
): Promise<string> {
  const report = (value: number | null, stage: ScanProgress['stage']) =>
    onProgress?.({ value, stage });

  report(null, 'loading');

  let source: File | Blob = file;
  if (file.type === 'application/pdf') {
    report(null, 'rendering');
    source = await pdfFirstPageToImage(file);
  }

  const { createWorker } = await import('tesseract.js');

  const worker = await createWorker('eng', 1, {
    workerPath: `${TESSERACT_BASE}/worker.min.js`,
    corePath: TESSERACT_BASE,
    langPath: TESSERACT_BASE,
    // The committed language file is gzipped; without this tesseract.js looks
    // for an uncompressed eng.traineddata and 404s.
    gzip: true,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') report(m.progress, 'reading');
      else report(null, 'loading');
    },
  });

  try {
    const { data } = await worker.recognize(source);
    report(1, 'done');
    return data.text ?? '';
  } finally {
    // Frees the WASM heap. Without this a shopkeeper scanning a dozen invoices
    // in a row accumulates workers until the tab is killed.
    await worker.terminate();
  }
}
