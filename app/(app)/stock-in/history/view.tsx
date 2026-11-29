'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, FileText, History, RotateCcw, XCircle } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { dateLocale } from '@/lib/i18n/locales';
import type {
  LocationRow,
  OcrDocument,
  Product,
  PurchaseInvoice,
  Vendor,
} from '@/lib/types/database';

/** What the parser reported, without re-running it. */
function itemCount(parsed: unknown): number {
  if (!parsed || typeof parsed !== 'object') return 0;
  const items = (parsed as { items?: unknown }).items;
  return Array.isArray(items) ? items.length : 0;
}

export function ScanHistoryView({
  documents,
  invoices,
  vendors,
  locations,
  products,
}: {
  documents: OcrDocument[];
  invoices: PurchaseInvoice[];
  vendors: Vendor[];
  locations: LocationRow[];
  products: Product[];
}) {
  const { t, locale, n } = useI18n();
  const router = useRouter();

  const [reviewing, setReviewing] = React.useState<string | null>(null);

  const invoiceByDoc = React.useMemo(() => {
    const map = new Map<string, PurchaseInvoice>();
    for (const inv of invoices) {
      if (inv.ocr_document_id) map.set(inv.ocr_document_id, inv);
    }
    return map;
  }, [invoices]);

  const vendorById = React.useMemo(
    () => new Map(vendors.map((v) => [v.id, v])),
    [vendors],
  );

  if (reviewing) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t.scans.review}
          description={t.scans.subtitle}
          actions={
            <Button variant="outline" onClick={() => setReviewing(null)}>
              {t.common.back}
            </Button>
          }
        />
        <InlineNotice tone="info">{t.scans.committedHelp}</InlineNotice>
        <ReviewGrid
          invoiceId={reviewing}
          products={products}
          locations={locations}
          onCommitted={() => {
            setReviewing(null);
            router.refresh();
          }}
          onCancel={() => setReviewing(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.scans.title} description={t.scans.subtitle} />

      <Card>
        <CardContent className="pt-6">
          {documents.length === 0 ? (
            <EmptyState icon={History} title={t.scans.noScans} />
          ) : (
            <Table stacked>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.scans.scannedAt}</TableHead>
                  <TableHead>{t.stockIn.vendorLabel}</TableHead>
                  <TableHead className="text-end">{t.scans.itemsFound}</TableHead>
                  <TableHead>{t.common.status}</TableHead>
                  <TableHead className="text-end">{t.common.actions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.map((doc) => {
                  const invoice = invoiceByDoc.get(doc.id) ?? null;
                  const vendor = invoice?.vendor_id
                    ? vendorById.get(invoice.vendor_id)
                    : null;
                  const posted = invoice?.status === 'posted';
                  const voided = invoice?.status === 'void';
                  const failed = doc.status === 'failed';

                  return (
                    <TableRow key={doc.id}>
                      <TableCell className="whitespace-nowrap">
                        <div>
                          {new Date(doc.created_at).toLocaleDateString(dateLocale(locale), {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                        <div className="text-xs text-muted-foreground" dir="ltr">
                          {doc.file_name ?? doc.storage_path.split('/').pop()}
                        </div>
                      </TableCell>

                      <TableCell data-label={t.stockIn.vendorLabel}>
                        <div>{vendor?.company_name ?? '—'}</div>
                        {invoice?.invoice_no ? (
                          <div className="text-xs text-muted-foreground" dir="ltr">
                            {invoice.invoice_no}
                          </div>
                        ) : null}
                      </TableCell>

                      <TableCell className="text-end tabular" data-label={t.scans.itemsFound}>
                        {n(itemCount(doc.parsed))}
                      </TableCell>

                      <TableCell data-label={t.common.status}>
                        {failed ? (
                          <Badge variant="danger" className="gap-1">
                            <XCircle className="size-3" aria-hidden />
                            {t.stockIn.scanFailed}
                          </Badge>
                        ) : posted ? (
                          <Badge variant="secondary" className="gap-1">
                            <CheckCircle2 className="size-3" aria-hidden />
                            {t.scans.alreadyCommitted}
                          </Badge>
                        ) : voided ? (
                          <Badge variant="outline">{t.vendors.docStatus.void}</Badge>
                        ) : (
                          <Badge variant="default" className="gap-1">
                            <FileText className="size-3" aria-hidden />
                            {t.scans.notCommitted}
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className="text-end">
                        {invoice && !voided ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setReviewing(invoice.id)}
                          >
                            <RotateCcw className="size-4" />
                            {t.scans.review}
                          </Button>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
