'use client';

/**
 * The two things a customer can do with a receipt they opened from a link.
 *
 * Split out because the page itself is server-rendered — this needs `onClick`
 * and the dictionary, and nothing else on that page does.
 */

import Link from 'next/link';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/provider';

export function PublicReceiptActions() {
  const { t } = useI18n();

  return (
    <div className="no-print space-y-3 text-center">
      <Button variant="outline" onClick={() => window.print()}>
        <Printer className="size-4" />
        {t.pos.printReceipt}
      </Button>

      {/*
        One quiet line, not a signup pitch. Whoever is reading this came here
        for a receipt; the shop that sent it is the customer here, not them.
      */}
      <p className="text-xs text-muted-foreground">
        <Link href="/" className="underline underline-offset-2">
          {t.common.appName}
        </Link>{' '}
        · {t.common.tagline}
      </p>
    </div>
  );
}
