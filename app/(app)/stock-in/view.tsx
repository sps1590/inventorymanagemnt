'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  PackagePlus,
  ScanLine,
  Upload,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState, InlineNotice, PageHeader } from '@/components/app/common';
import { ReviewGrid } from '@/components/stock-in/review-grid';
import type { ScanProgress } from '@/lib/ocr/client';
import { ManualEntry } from '@/components/stock-in/manual-entry';
import { cn } from '@/lib/utils';
import type {
  LocationRow,
  Product,
  PurchaseInvoice,
  Vendor,
} from '@/lib/types/database';
import { numberLocale } from '@/lib/i18n/locales';

interface ScanResult {
  invoiceId: string;
  provider: string;
  isMock: boolean;
  confidence: number;
  lineCount: number;
  unmatchedCount: number;
  gapCount: number;
  warnings: string[];
  matchedOrderId: string | null;
}

export function StockInView({
  provider,
  drafts,
  vendors,
  locations,
  products,
}: {
  provider: string;
  drafts: PurchaseInvoice[];
  vendors: Vendor[];
  locations: LocationRow[];
  products: Product[];
}) {
  const { t, locale, n } = useI18n();
  const router = useRouter();
  const toast = useToast();

  const [scanning, setScanning] = React.useState(false);
  const [progress, setProgress] = React.useState<ScanProgress | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [result, setResult] = React.useState<ScanResult | null>(null);
  const [reviewInvoiceId, setReviewInvoiceId] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const cameraRef = React.useRef<HTMLInputElement>(null);

  /** Machine warning code -> a sentence a shopkeeper can act on. */
  function warningText(code: string): string {
    switch (code) {
      case 'rows_missing':
        return t.stockIn.warnRowsMissing;
      case 'low_confidence':
        return t.stockIn.lowConfidence;
      case 'no_items':
        return t.stockIn.warnNoItems;
      case 'no_invoice_no':
        return t.stockIn.warnNoInvoiceNo;
      case 'no_text':
        return t.stockIn.warnNoText;
      default:
        // The offline demo fixture emits a full sentence rather than a code.
        return code;
    }
  }

  async function upload(file: File) {
    setScanning(true);
    setResult(null);
    setProgress({ value: null, stage: 'loading' });

    const body = new FormData();
    body.append('file', file);

    // Recognition happens here, on the device, before anything is sent. The
    // first scan downloads ~2 MB of language data and caches it; later scans
    // start immediately. If it fails we still upload, so the original is
    // stored and the shopkeeper can fill the grid in by hand rather than
    // losing the photograph.
    if (provider === 'tesseract') {
      try {
        const { readInvoiceText } = await import('@/lib/ocr/client');
        const text = await readInvoiceText(file, setProgress);
        body.append('rawText', text);
      } catch {
        toast.error(t.stockIn.scanFailed, t.stockIn.scanFailedHelp);
      }
    }

    setProgress(null);

    const res = await fetch('/api/ocr/scan', { method: 'POST', body });
    const data = await res.json().catch(() => ({}));

    setScanning(false);

    if (!res.ok) {
      toast.error(t.stockIn.scanFailed, data.error ?? t.stockIn.scanFailedHelp);
      return;
    }

    setResult(data as ScanResult);
    setReviewInvoiceId(data.invoiceId);
    toast.success(t.stockIn.reviewTitle, `${data.lineCount} ${t.common.qty}`);
    router.refresh();
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void upload(file);
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t.stockIn.title} description={t.stockIn.subtitle} />

      {provider === 'mock' ? (
        <InlineNotice tone="info" icon={Info} title={t.stockIn.mockNotice} />
      ) : null}

      <Tabs defaultValue="scan">
        <TabsList>
          <TabsTrigger value="scan">
            <ScanLine className="size-4" />
            {t.stockIn.scanTab}
          </TabsTrigger>
          <TabsTrigger value="manual">
            <PackagePlus className="size-4" />
            {t.stockIn.manualTab}
          </TabsTrigger>
        </TabsList>

        {/* ------------------ Scan ------------------ */}
        <TabsContent value="scan" className="space-y-4">
          {!reviewInvoiceId ? (
            <Card>
              <CardContent className="p-5">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={cn(
                    'flex flex-col items-center justify-center gap-3 rounded-xl border-2',
                    'border-dashed px-6 py-12 text-center transition-colors',
                    dragging
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-muted/20',
                  )}
                >
                  {scanning ? (
                    <>
                      <Loader2 className="size-10 animate-spin text-primary" aria-hidden />
                      <p className="font-medium">{t.stockIn.scanning}</p>
                      <p className="text-sm text-muted-foreground">
                        {t.stockIn.scanningHelp}
                      </p>

                      {/* Reading happens on the device and takes seconds. A bar
                          that moves is the difference between "working" and
                          "frozen" on a slow phone. The very first scan also
                          downloads the language data, which is the longest
                          wait this feature ever imposes. */}
                      {progress ? (
                        <div className="w-full max-w-xs space-y-1">
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary transition-[width] duration-300"
                              style={{
                                width:
                                  progress.value === null
                                    ? '15%'
                                    : `${Math.round(progress.value * 100)}%`,
                              }}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {progress.stage === 'reading'
                              ? t.stockIn.scanningOnDevice
                              : t.stockIn.scanningPreparing}
                          </p>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <ScanLine className="size-7" aria-hidden />
                      </span>
                      <div>
                        <p className="font-medium">{t.stockIn.uploadTitle}</p>
                        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                          {t.stockIn.uploadHelp}
                        </p>
                      </div>

                      <div className="mt-2 flex flex-wrap justify-center gap-2">
                        <Button onClick={() => fileRef.current?.click()}>
                          <Upload className="size-4" />
                          {t.stockIn.chooseFile}
                        </Button>
                        <Button variant="outline" onClick={() => cameraRef.current?.click()}>
                          <Camera className="size-4" />
                          {t.stockIn.takePhoto}
                        </Button>
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {t.stockIn.supportedFormats}
                      </p>
                    </>
                  )}

                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={cameraRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f);
                      e.target.value = '';
                    }}
                  />
                </div>
              </CardContent>
            </Card>
          ) : null}

          {result && reviewInvoiceId ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="ok" size="lg">
                  <CheckCircle2 className="size-4" />
                  {n(result.lineCount)} {t.common.qty}
                </Badge>
                {result.gapCount > 0 ? (
                  <Badge variant="warn" size="lg">
                    <AlertTriangle className="size-4" />
                    {n(result.gapCount)} {t.stockIn.gapFillingNotice}
                  </Badge>
                ) : null}
                {result.unmatchedCount > 0 ? (
                  <Badge variant="danger" size="lg">
                    {n(result.unmatchedCount)} {t.stockIn.unmatchedRow}
                  </Badge>
                ) : null}
                {result.matchedOrderId ? (
                  <Badge variant="info" size="lg">
                    {t.stockIn.orderMatched}
                  </Badge>
                ) : null}
                <Badge variant="muted" size="lg">
                  {t.stockIn.confidence}: {Math.round(result.confidence * 100)}%
                </Badge>
              </div>

              {/* The parser reports machine codes; these were being printed
                  straight to the shopkeeper as "rows_missing no_invoice_no".
                  Anything unrecognised falls through as-is, because the demo
                  fixture emits whole sentences. */}
              {result.warnings.length > 0 ? (
                <InlineNotice
                  tone={result.warnings.includes('rows_missing') ? 'warn' : 'info'}
                  icon={Info}
                >
                  {result.warnings
                    .map((w) => warningText(w))
                    .filter(Boolean)
                    .join(' ')}
                </InlineNotice>
              ) : null}

              <ReviewGrid
                invoiceId={reviewInvoiceId}
                products={products}
                locations={locations}
                onCommitted={() => {
                  setReviewInvoiceId(null);
                  setResult(null);
                  router.refresh();
                }}
                onCancel={() => {
                  setReviewInvoiceId(null);
                  setResult(null);
                }}
              />
            </>
          ) : null}

          {/* ------------------ Pending drafts ------------------ */}
          {!reviewInvoiceId && drafts.length > 0 ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{t.stockIn.reviewTitle}</CardTitle>
                <p className="text-sm text-muted-foreground">{t.stockIn.reviewSubtitle}</p>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.stockIn.invoiceNoLabel}</TableHead>
                      <TableHead>{t.stockIn.invoiceDateLabel}</TableHead>
                      <TableHead className="hidden sm:table-cell">
                        {t.vendors.title}
                      </TableHead>
                      <TableHead className="text-end">{t.common.total}</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {drafts.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-mono text-xs">{d.invoice_no}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs tabular">
                          {d.invoice_date}
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                          {vendors.find((v) => v.id === d.vendor_id)?.company_name ?? '—'}
                        </TableCell>
                        <TableCell className="text-end tabular">
                          ৳
                          {new Intl.NumberFormat(numberLocale(locale)).format(
                            Number(d.total),
                          )}
                        </TableCell>
                        <TableCell className="text-end">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setReviewInvoiceId(d.id)}
                          >
                            {t.stockIn.reviewTitle}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}

          {!reviewInvoiceId && drafts.length === 0 && !scanning ? (
            <EmptyState title={t.common.noData} icon={FileText} />
          ) : null}
        </TabsContent>

        {/* ------------------ Manual ------------------ */}
        <TabsContent value="manual">
          <ManualEntry
            vendors={vendors}
            products={products}
            locations={locations}
            onSaved={() => router.refresh()}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
