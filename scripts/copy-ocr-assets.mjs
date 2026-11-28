/**
 * Copies the Tesseract runtime out of node_modules into public/tesseract/.
 *
 * WHY NOT A CDN: tesseract.js defaults to fetching its worker, core and
 * language data from unpkg and tessdata.projectnaptha.com at scan time. This
 * app is a PWA used in shops on unreliable connections, and a third-party
 * fetch in the middle of "photograph the invoice" is a failure waiting to
 * happen. It would also be a dependency nobody here controls.
 *
 * WHY NOT COMMIT THEM: the worker and core must match the installed
 * tesseract.js version exactly. Copying them on every build means `npm update`
 * cannot leave a stale 4 MB worker in the repo silently disagreeing with the
 * library calling it.
 *
 * `eng.traineddata.gz` IS committed, because it does not live in node_modules
 * and downloading it at build time would reintroduce exactly the build-time
 * network dependency this avoids — the same class of problem that already cost
 * this project a failed deploy via next/font.
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'tesseract');

// SIMD builds only. Every browser that can run this app has supported WASM SIMD
// since 2021, and shipping the non-SIMD fallbacks too would roughly double
// 8 MB of static assets for devices that cannot reach the site anyway.
/**
 * Only the LSTM cores: the worker is created with OEM 1 (LSTM_ONLY), which is
 * what the modern `fast` language data is trained for, so the legacy engine
 * builds would never be requested.
 *
 * Both SIMD flavours are needed. tesseract.js feature-detects at runtime and
 * asks for `relaxedsimd` where the browser supports it, falling back to plain
 * `simd` elsewhere — shipping only one produced a bare
 * "failed to execute importScripts" in the worker, with the scan simply never
 * finishing.
 */
const assets = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  [
    'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
    'tesseract-core-relaxedsimd-lstm.wasm.js',
  ],
  // pdf.js renders a PDF invoice to a canvas before Tesseract reads it; its
  // worker is self-hosted for the same reason as Tesseract's.
  ['pdfjs-dist/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'],
];

mkdirSync(out, { recursive: true });

let copied = 0;
for (const [from, to] of assets) {
  const src = join(root, 'node_modules', from);
  if (!existsSync(src)) {
    console.error(`[ocr-assets] missing ${from} — is tesseract.js installed?`);
    process.exit(1);
  }
  copyFileSync(src, join(out, to));
  copied += statSync(src).size;
}

const lang = join(out, 'eng.traineddata.gz');
if (!existsSync(lang)) {
  console.error(
    '[ocr-assets] public/tesseract/eng.traineddata.gz is missing.\n' +
      '  It is committed to the repo on purpose. Restore it with:\n' +
      '  curl -L -o public/tesseract/eng.traineddata.gz \\\n' +
      '    https://tessdata.projectnaptha.com/4.0.0_fast/eng.traineddata.gz',
  );
  process.exit(1);
}

console.log(
  `[ocr-assets] ${assets.length} runtime files (${(copied / 1e6).toFixed(1)} MB) ` +
    `+ committed eng.traineddata.gz (${(statSync(lang).size / 1e6).toFixed(1)} MB)`,
);
