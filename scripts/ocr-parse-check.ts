import { parseInvoiceText, normaliseDate } from '../lib/ocr/text-parse';

/** Roughly what Tesseract returns from a clean printed wholesale invoice. */
const PHARMA = `
ACME PHARMA DISTRIBUTORS LTD
123 Mitford Road, Dhaka-1100
Phone: 01712345678

TAX INVOICE
Invoice No: INV-2026-0455        Date: 12/05/2026
Order No: MR-8821

Sl  Description              Pack      Qty   Rate    Amount
1.  Napa 500mg Tablet        10x10      20   12.50   250.00
2.  Seclo 20mg Capsule       3x10       15   45.00   675.00
3.  Histacin Syrup 100ml     1x1        10   38.00   380.00

Sub Total                                          1305.00
Discount                                             65.25
VAT                                                   0.00
Grand Total                                        1239.75

Thank you for your business
`;

const GROCERY = `
CITY DISTRIBUTION CO
Bill No 7741  Dated 03-11-2026

Item                 Qty   Price   Total
Fresh Sugar 1kg       12    118     1416
Lux Soap 100gm        24     55     1320
Musur Dal loose        5    128      640

Total                              3376
`;

const MESSY = `
RAHIM TRADERS
some smudged header ~~~~
Paracetamol 500 mg  b.no A1234 exp 09/2027
Omeprazole 20mg   lot B99  10  22  220
`;

function show(label: string, text: string) {
  const r = parseInvoiceText(text);
  console.log('\n=== ' + label + ' ===');
  console.log('vendor   :', r.vendor.name, '| phone', r.vendor.phone, '| order', r.vendor.order_no);
  console.log('invoice  :', r.invoice.no, '| date', r.invoice.date);
  console.log('totals   : sub', r.invoice.subtotal, 'disc', r.invoice.discount,
              'tax', r.invoice.tax, 'total', r.invoice.total);
  console.log('confidence:', r.confidence.toFixed(2), '| warnings:', r.warnings?.join(',') || '-');
  for (const i of r.items) {
    console.log(
      `  - ${i.raw_name.padEnd(28)} pack=${String(i.pack_size).padEnd(6)} ` +
      `qty=${String(i.qty).padEnd(5)} cost=${String(i.unit_cost).padEnd(7)} ` +
      `tot=${String(i.line_total).padEnd(8)} batch=${String(i.batch_no).padEnd(7)} ` +
      `exp=${i.exp_date} missing=[${i.missing_fields.join(' ')}]`,
    );
  }
}

show('printed pharma invoice', PHARMA);
show('grocery invoice', GROCERY);
show('messy / partial', MESSY);

console.log('\n=== date normalisation ===');
for (const d of ['12/05/2026', '2026-05-12', '3-11-26', '12 May 2026', '25/13/2026', '05/26']) {
  console.log(' ', d.padEnd(12), '->', normaliseDate(d));
}
