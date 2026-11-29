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

/**
 * A real wholesale order: 24 lines, a page break with a repeated header, a
 * carried-forward subtotal in the middle, and product names that contain the
 * words the totals detector looks for ("Total Care", "Vatsala").
 *
 * This is the case the parser was getting wrong — it stopped at the first
 * line that looked like a total and reported four or five items out of 24.
 */
const BIG = `
NATIONAL WHOLESALE DEPOT
Invoice No: NWD/2026/11/0912      Date: 27-11-2026

Sl  Description                 Pack     Qty    Rate     Amount
1   Napa 500mg Tablet           10x10     20    12.50    250.00
2   Seclo 20mg Capsule          3x10      15    45.00    675.00
3   Histacin Syrup 100ml        1x1       10    38.00    380.00
4   Total Care Shampoo 200ml    1x1        6    145.00   870.00
5   Fresh Sugar 1kg             1kg       25    118.00  2950.00
6   Lux Soap 100gm              55pcs     24     55.00  1320.00
7   Musur Dal 1kg               1kg       18    128.00  2304.00
8   Rupchanda Oil 5L            5L         8    850.00  6800.00
9   Surf Excel 500gm            40pcs     12    140.00  1680.00
10  Minikel Rice 50kg           50kg       4     78.00   312.00

Carried Forward                                        17541.00

Sl  Description                 Pack     Qty    Rate     Amount
11  Vatsala Hair Oil 100ml      1x1       14     62.00   868.00
12  Horlicks 500gm              1x1        9    420.00  3780.00
13  Nestle Milk Powder 1kg      1kg        6    720.00  4320.00
14  Tea Leaf Premium 500gm      500gm     11    210.00  2310.00
15  Coffee Jar 100gm            100gm      7    330.00  2310.00
16  Biscuit Energy Plus         126pcs    30     30.00   900.00
17  Salt Pure 1kg               1kg       40     40.00  1600.00
18  Turmeric Powder 200gm       200gm     22     55.00  1210.00
19  Chilli Powder 200gm         200gm     19     65.00  1235.00
20  Coriander Powder 200gm      200gm     16     50.00   800.00
21  Mustard Oil 1L              1L        13    260.00  3380.00
22  Atta 2kg                    2kg       21    125.00  2625.00
23  Semai 200gm                 200gm     28     35.00   980.00
24  Ghee 400gm                  400gm      5    680.00  3400.00

Sub Total                                              46259.00
Discount                                                2312.95
Grand Total                                            43946.05
`;

/**
 * The failure this parser must never hide: rows silently lost.
 *
 * Three rows read, but the invoice says it is worth 46,259. The completeness
 * check compares the two and must refuse to report a reassuring confidence.
 */
const TRUNCATED = `
NATIONAL WHOLESALE DEPOT
Invoice No: NWD/2026/11/0912      Date: 27-11-2026

Sl  Description                 Pack     Qty    Rate     Amount
1   Napa 500mg Tablet           10x10     20    12.50    250.00
2   Seclo 20mg Capsule          3x10      15    45.00    675.00
3   Histacin Syrup 100ml        1x1       10    38.00    380.00

Sub Total                                              46259.00
Grand Total                                            43946.05
`;

function show(label: string, text: string, expectItems?: number) {
  const r = parseInvoiceText(text);
  const ok = expectItems === undefined || r.items.length === expectItems;
  console.log('\n=== ' + label + ' ===');
  console.log('vendor   :', r.vendor.name, '| order', r.vendor.order_no);
  console.log('invoice  :', r.invoice.no, '| date', r.invoice.date);
  console.log('totals   : sub', r.invoice.subtotal, 'disc', r.invoice.discount,
              'total', r.invoice.total);
  console.log(
    'items    :', r.items.length,
    expectItems === undefined ? '' : `(expected ${expectItems}) ${ok ? 'OK' : '<-- WRONG'}`,
  );
  console.log('confidence:', r.confidence.toFixed(2), '| warnings:', r.warnings?.join(',') || '-');
  for (const i of r.items) {
    console.log(
      `  - ${i.raw_name.slice(0, 30).padEnd(30)} qty=${String(i.qty).padEnd(5)} ` +
      `cost=${String(i.unit_cost).padEnd(8)} tot=${String(i.line_total).padEnd(9)}`,
    );
  }
  return ok;
}

const results = [
  show('printed pharma invoice', PHARMA, 3),
  show('grocery invoice', GROCERY, 3),
  show('messy / partial', MESSY, 2),
  show('BIG 24-line invoice', BIG, 24),
];

// Completeness: rows lost must be reported, never passed off as a clean read.
const truncated = parseInvoiceText(TRUNCATED);
const flagged = truncated.warnings?.includes('rows_missing') ?? false;
const humble = truncated.confidence < 0.5;
console.log('\n=== truncated invoice (3 of 24 rows read) ===');
console.log('  warnings  :', truncated.warnings?.join(',') || '-');
console.log('  confidence:', truncated.confidence.toFixed(2));
console.log(
  '  flagged as incomplete:', flagged, '| confidence held low:', humble,
  flagged && humble ? 'OK' : '<-- WRONG',
);
results.push(flagged && humble);

console.log('\n=== date normalisation ===');
for (const d of ['12/05/2026', '2026-05-12', '3-11-26', '12 May 2026', '25/13/2026']) {
  console.log(' ', d.padEnd(12), '->', normaliseDate(d));
}

const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} fixtures correct`);
if (failed > 0) process.exitCode = 1;
