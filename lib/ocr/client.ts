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

/**
 * Tesseract's accuracy falls off sharply below roughly 300 DPI. A phone photo
 * of an A4 invoice is usually around 1000px wide, which is well under that for
 * the small print in a product table, so small images are scaled up before
 * recognition rather than after it fails.
 */
const TARGET_WIDTH = 2000;
const MAX_WIDTH = 3500;

export interface ScanProgress {
  /** 0–1, or null while the stage has no measurable progress. */
  value: number | null;
  stage: 'loading' | 'rendering' | 'preparing' | 'reading' | 'done';
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not prepare the image for reading');
  return { canvas, context };
}

/**
 * Grayscale, upscale, then threshold to black and white.
 *
 * This is the single biggest accuracy gain available on a phone photograph.
 * Tesseract binarises internally, but its global threshold copes badly with the
 * uneven lighting of a picture taken over a counter — one side of the page in
 * shade turns to mush. A local (adaptive) threshold judges each pixel against
 * its own neighbourhood, so a shadow across half the invoice stops mattering.
 */
async function preprocess(source: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(source);

  const scale = Math.min(
    Math.max(TARGET_WIDTH / bitmap.width, 1),
    MAX_WIDTH / bitmap.width,
  );
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;

  const { canvas, context } = canvasOf(width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const w = canvas.width;
  const h = canvas.height;

  // Luminance, kept in its own array so the threshold pass reads clean values
  // rather than pixels it has already modified.
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    gray[p] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
  }

  // Integral image, so each pixel's local mean costs four lookups instead of
  // scanning its whole window — the difference between instant and unusable on
  // a 2000px scan on a cheap phone.
  const sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < w; x += 1) {
      rowSum += gray[y * w + x];
      sums[(y + 1) * (w + 1) + (x + 1)] = sums[y * (w + 1) + (x + 1)] + rowSum;
    }
  }

  const radius = Math.max(8, Math.floor(w / 100));
  // Text is darker than its surroundings; the margin stops flat paper turning
  // into noise where there is nothing to read.
  const bias = 0.92;

  for (let y = 0; y < h; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      const count = (y1 - y0 + 1) * (x1 - x0 + 1);
      const area =
        sums[(y1 + 1) * (w + 1) + (x1 + 1)] -
        sums[y0 * (w + 1) + (x1 + 1)] -
        sums[(y1 + 1) * (w + 1) + x0] +
        sums[y0 * (w + 1) + x0];

      const mean = area / count;
      const value = gray[y * w + x] < mean * bias ? 0 : 255;
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = value;
      data[i + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  if (!blob) throw new Error('Could not prepare the image for reading');
  return blob;
}

/**
 * Renders every page of a PDF, not just the first.
 *
 * A wholesale invoice routinely runs to two or three pages, and reading only
 * page one is indistinguishable from a parser that lost the rows.
 */
async function pdfPagesToImages(
  file: File,
  onPage?: (index: number, total: number) => void,
): Promise<Blob[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `${TESSERACT_BASE}/pdf.worker.min.mjs`;

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;

  // Ten pages is already an unusual invoice; the cap stops a mis-picked file
  // locking the tab for minutes.
  const pageCount = Math.min(doc.numPages, 10);
  const pages: Blob[] = [];

  for (let n = 1; n <= pageCount; n += 1) {
    onPage?.(n, pageCount);
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: 2 });
    const { canvas, context } = canvasOf(viewport.width, viewport.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (blob) pages.push(blob);
  }

  return pages;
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

  let sources: Blob[];
  if (file.type === 'application/pdf') {
    report(null, 'rendering');
    sources = await pdfPagesToImages(file);
  } else {
    sources = [file];
  }

  report(null, 'preparing');
  const prepared: Blob[] = [];
  for (const source of sources) {
    try {
      prepared.push(await preprocess(source));
    } catch {
      // Preprocessing is an optimisation, not a requirement. If the canvas
      // refuses the image, read the original rather than failing the scan.
      prepared.push(source);
    }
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
    await worker.setParameters({
      /*
       * PSM 4 — "a single column of text of variable sizes".
       *
       * The default (3, fully automatic) tries to detect blocks and regularly
       * splits an invoice table into fragments, interleaving columns so a row
       * arrives as "Napa 20" / "12.50 250.00" on separate lines. Mode 4 keeps
       * each printed line intact, which is what the parser reads.
       */
      tessedit_pageseg_mode: '4' as never,
      /*
       * Column spacing is DATA here: splitNumericTail() separates the product
       * name from its figures by the run of whitespace between them. Tesseract
       * collapses runs of spaces by default, which would merge the columns.
       */
      preserve_interword_spaces: '1',
    });

    const pages: string[] = [];
    for (const image of prepared) {
      const { data } = await worker.recognize(image);
      if (data.text) pages.push(data.text);
    }

    report(1, 'done');
    return pages.join('\n');
  } finally {
    // Frees the WASM heap. Without this a shopkeeper scanning a dozen invoices
    // in a row accumulates workers until the tab is killed.
    await worker.terminate();
  }
}
